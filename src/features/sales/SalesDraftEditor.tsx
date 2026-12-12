import { useEffect, useId, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { Button, Dialog, Toast } from 'antd-mobile'
import { Link, useBlocker, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { useMobile, useQueryScope, useSession } from '../../app/gateway-context'
import { calendarDate } from '../../shared/api/contracts'
import type { OrderDetails, OrderLineView, ProductOption, SaveAck } from '../../shared/api/contracts'
import { nextLineId } from '../../shared/api/decimal-input'
import { useMessages } from '../../shared/i18n/messages'
import { Panel } from '../../shared/ui/Panel'
import { ReadState } from '../../shared/ui/ReadState'
import { CustomerPicker } from '../lookups/CustomerPicker'
import { ProductPicker } from '../lookups/ProductPicker'
import { blankDraft, createPayload } from './draft-form'
import type { DraftForm } from './draft-form'
import type { DraftSnapshot } from './draft-state'
import { SalesLineEditor } from './SalesLineEditor'
import { StatusChip } from './SalesOrderList'
import { useOrder } from './use-order'
import { useSaveDraft } from './use-save-draft'

type DraftPanel = { kind: 'warehouse' | 'customer' | 'product' | 'compare' } | { kind: 'line'; lineId: string }

function LineFacts({ line }: { line: OrderLineView }) {
  const t = useMessages()
  return <>
    <strong>{line.ProductName}</strong>
    <small>{line.UnitName}</small>
    <dl className="line-values">
      <div><dt>{t.quantity}</dt><dd>{line.Quantity}</dd></div>
      <div><dt>{t.price}</dt><dd>{line.UnitPrice}</dd></div>
    </dl>
  </>
}

function CompareOrder({ id }: { id: string }) {
  const result = useOrder(id, { compare: true })
  if (!result.data) return <ReadState pending={result.isPending} error={result.error} retry={() => void result.refetch()} />
  return (
    <div>
      <strong>{result.data.summary.Number} · {result.data.summary.CustomerName}</strong>
      <p>{result.data.summary.WarehouseName} · {result.data.summary.OrderDate}</p>
      <ul className="line-list">{result.data.lines.map(line => (
        <li key={line.LineId} className="line-tile"><LineFacts line={line} /></li>
      ))}</ul>
    </div>
  )
}

export function SalesDraftEditor({ initial }: { initial: OrderDetails | null }) {
  const t = useMessages()
  const { context } = useSession()
  const { memory } = useMobile()
  const userId = context?.UserId ?? ''
  const draftId = initial?.summary.Id ?? 'new'
  const canEdit = Boolean(context?.Capabilities[initial ? 'CanUpdateSalesDraft' : 'CanCreateSalesDraft'])
    && !initial?.unsupported.length
  const [remembered] = useState(() => canEdit ? memory.read(userId, draftId) : undefined)
  const permittedWarehouse = !remembered?.form.warehouseId ||
    context?.Warehouses.some(warehouse => warehouse.Id === remembered.form.warehouseId)
  return (
    <section aria-labelledby="draft-heading">
      <Link className="back-link" to="/sales/orders"><span aria-hidden="true">‹</span> {t.back}</Link>
      <div className="page-heading">
        <h1 id="draft-heading">{initial ? t.order + ' ' + initial.summary.Number : t.newDraft}</h1>
        <StatusChip state={initial?.summary.State ?? 1} />
      </div>
      {!permittedWarehouse ? <p role="alert">{t.scope}</p> : (
        <DraftFormBody initial={initial} canEdit={canEdit} userId={userId} draftId={draftId} remembered={remembered} />
      )}
    </section>
  )
}

function DraftFormBody({ initial, canEdit, userId, draftId, remembered }: {
  initial: OrderDetails | null; canEdit: boolean; userId: string; draftId: string
  remembered?: DraftSnapshot
}) {
  const t = useMessages()
  const ids = useId()
  const { memory } = useMobile()
  const { context } = useSession()
  const queryClient = useQueryClient()
  const detailKey = [...useQueryScope(), 'order', draftId]
  const navigate = useNavigate()
  const router = useRouter()
  const location = useRouterState({ select: value => value.location })
  const [panel, setPanel] = useState<DraftPanel | null>(null)
  const panelVisible = Boolean(panel && location.hash === 'panel')
  const focusTarget = useRef<HTMLElement | null>(null)
  const wasPanelVisible = useRef(false)
  const panelPushed = useRef(false)
  const closingPanel = useRef(false)
  const allowLeave = useRef(false)
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(remembered?.revision ?? initial?.summary.Revision)
  const [dirty, setDirty] = useState(Boolean(remembered))
  const highest = useRef<string | null>(remembered?.highestLineId ?? null)
  const { control, subscribe, getValues, reset, setValue } = useForm<DraftForm>({
    defaultValues: remembered?.form ?? blankDraft(initial),
  })
  const [warehouseId, customer, orderDate, lines] = useWatch({
    control, name: ['warehouseId', 'customer', 'orderDate', 'lines'],
  })

  function saved(ack: SaveAck) {
    const values = getValues()
    const savedPayload = createPayload(values, initial && revision ? { Id: initial.summary.Id, Revision: revision } : undefined)
    const normalizedLines = values.lines.map((line, index) => ({
      ...line,
      Quantity: savedPayload?.Lines[index].Quantity ?? line.Quantity,
      UnitPrice: savedPayload?.Lines[index].UnitPrice ?? line.UnitPrice,
    }))
    reset({ ...values, lines: normalizedLines })
    const warehouse = context?.Warehouses.find(item => item.Id === values.warehouseId)
    if (initial && warehouse && values.customer) {
      // A slow Retrieve must not reopen the editor with the pre-ACK revision.
      void queryClient.cancelQueries({ queryKey: detailKey, exact: true })
      queryClient.setQueryData<OrderDetails>(detailKey, {
        ...initial,
        summary: {
          ...initial.summary,
          Revision: ack.Revision,
          WarehouseId: warehouse.Id,
          WarehouseName: warehouse.Name,
          CustomerId: values.customer.Id,
          CustomerName: values.customer.Name,
          OrderDate: values.orderDate,
        },
        lines: normalizedLines,
      })
    }
    setRevision(ack.Revision)
    setDirty(false)
    memory.discard(userId, draftId)
    void queryClient.invalidateQueries({ queryKey: ['mobile'] })
    Toast.show({ content: t.saved, duration: 2400, position: 'bottom' })
    if (!initial) {
      allowLeave.current = true
      void navigate({ to: '/sales/orders/$orderId', params: { orderId: ack.Id }, replace: true })
    }
  }

  const { save, state } = useSaveDraft(userId, draftId, saved)
  const saving = state.status === 'saving'
  const unknown = state.status === 'outcomeUnknown'
  const conflict = state.status === 'rejected' && state.code === 'SalesOrderRevisionConflict'
  const frozen = !canEdit || saving || unknown

  useEffect(() => subscribe({
    formState: { values: true },
    callback: ({ values }) => {
      memory.write(userId, draftId, { form: values, revision, highestLineId: highest.current })
      setDirty(true)
    },
  }), [subscribe, memory, userId, draftId, revision])

  useEffect(() => {
    closingPanel.current = false
    if (!panelVisible && wasPanelVisible.current) focusTarget.current?.focus()
    wasPanelVisible.current = panelVisible
  }, [panelVisible])

  useBlocker({
    enableBeforeUnload: () => dirty || saving || unknown,
    shouldBlockFn: async ({ current, next }) => {
      if (current.pathname === next.pathname || allowLeave.current) return false
      if (saving) return true
      if (!dirty && !unknown) return false
      const leave = await Dialog.confirm({
        title: t.discard, content: t.discardHelp, confirmText: t.leave, cancelText: t.stay,
      })
      if (leave) memory.discard(userId, draftId)
      return !leave
    },
  })

  function openPanel(event: MouseEvent<HTMLElement>, next: DraftPanel) {
    focusTarget.current = event.currentTarget
    setPanel(next)
    panelPushed.current = location.hash !== 'panel'
    if (panelPushed.current) router.history.push(location.pathname + location.searchStr + '#panel')
  }

  function closePanel() {
    if (!panelVisible || closingPanel.current) return
    closingPanel.current = true
    if (panelPushed.current) router.history.back()
    else router.history.replace(location.pathname + location.searchStr)
  }

  function addProduct(product: ProductOption) {
    const existing = getValues('lines')
    let lineId: string
    try {
      lineId = nextLineId([...existing.map(line => line.LineId), ...(highest.current ? [highest.current] : [])])
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      setNotice(t.noLineId)
      closePanel()
      return
    }
    highest.current = lineId
    setValue('lines', [...existing, {
      LineId: lineId, ProductId: product.Id, ProductName: product.Name,
      UnitMeasureId: product.BaseUnitMeasureId, UnitName: product.BaseUnitMeasureName,
      Quantity: '1', UnitPrice: product.UnitPriceText,
      productFacts: { Physical: product.Physical, BaseUnitMeasureId: product.BaseUnitMeasureId },
    }])
    closePanel()
  }

  async function submit() {
    setNotice('')
    const form = getValues()
    if (!form.warehouseId || !form.customer || !calendarDate.safeParse(form.orderDate).success) {
      setNotice(t.invalidHeader)
      return
    }
    const payload = createPayload(form, initial && revision ? { Id: initial.summary.Id, Revision: revision } : undefined)
    if (!payload) {
      setNotice(t.invalidLines)
      return
    }
    memory.write(userId, draftId, { form, revision, highestLineId: highest.current })
    await save(payload)
  }

  let saveError: string | undefined
  if (state.status === 'rejected') {
    const reasons: Record<string, string> = {
      Offline: t.offline, SalesOrderRevisionConflict: t.conflict, AntiforgeryRejected: t.csrf,
      WarehouseScopeDenied: t.scope, AccessRevoked: t.forbidden, AccountChanged: t.changed,
    }
    saveError = reasons[state.code] ?? t.invalidSave
  }
  const restrictions = { tax: t.taxUnsupported, unit: t.unitUnsupported, state: t.stateUnsupported,
    product: t.productUnsupported, metadata: t.metadataUnsupported }
  const line = panel?.kind === 'line' ? lines.find(item => item.LineId === panel.lineId) : undefined
  const title = { warehouse: t.chooseWarehouse, line: t.editLine, customer: t.chooseCustomer, product: t.chooseProduct, compare: t.reviewCurrent }
  let panelBody: ReactNode = null
  if (panelVisible && panel?.kind === 'warehouse') {
    panelBody = <ul className="lookup-results">{context?.Warehouses.map(warehouse => (
      <li key={warehouse.Id}><Button block onClick={() => { setValue('warehouseId', warehouse.Id); closePanel() }}>
        {warehouse.Name}
      </Button></li>
    ))}</ul>
  }
  if (panelVisible && panel?.kind === 'customer') {
    panelBody = <CustomerPicker warehouseId={warehouseId} onSelect={selected => { setValue('customer', selected); closePanel() }} />
  }
  if (panelVisible && panel?.kind === 'product') {
    panelBody = <ProductPicker warehouseId={warehouseId} onSelect={addProduct} />
  }
  if (panelVisible && panel?.kind === 'compare' && initial) {
    panelBody = <CompareOrder id={initial.summary.Id} />
  }
  if (panelVisible && line) {
    panelBody = <SalesLineEditor line={line} disabled={frozen}
      onChange={(field, raw) => setValue('lines', getValues('lines').map(item => item.LineId === line.LineId ? { ...item, [field]: raw } : item))}
      onRemove={() => {
        setValue('lines', getValues('lines').filter(item => item.LineId !== line.LineId))
        focusTarget.current = document.getElementById(ids + '-add')
        closePanel()
      }} />
  }

  return (
    <>
      {!canEdit && <div className="read-only" role="status"><strong>{t.readOnly}</strong>
        {initial?.unsupported.map(reason => <span key={reason}>{restrictions[reason]}</span>)}
      </div>}
      <form className="draft-form" onSubmit={event => { event.preventDefault(); void submit() }}
        inert={panelVisible || undefined}>
        <fieldset className="surface" disabled={frozen}>
          <legend className="sr-only">{t.details}</legend>
          <h2>{t.details}</h2>
          <div className="header-fields">
            <div className="field">
              <span>{t.warehouse}</span>
              <Button className="selector" onClick={event => openPanel(event, { kind: 'warehouse' })}>
                {context?.Warehouses.find(warehouse => warehouse.Id === warehouseId)?.Name ?? t.chooseWarehouse}
                <span aria-hidden="true">›</span>
              </Button>
            </div>
            <div className="field">
              <span>{t.customer}</span>
              <Button className="selector" onClick={event => openPanel(event, { kind: 'customer' })}>
                {customer?.Name ?? t.chooseCustomer}<span aria-hidden="true">›</span>
              </Button>
            </div>
            <div className="field">
              <label htmlFor={ids + '-date'}>{t.date}</label>
              <input id={ids + '-date'} type="date" value={orderDate} onChange={event => setValue('orderDate', event.target.value)} />
            </div>
          </div>
        </fieldset>
        <fieldset className="surface line-section" disabled={frozen}>
          <legend className="sr-only">{t.products}</legend>
          <div className="section-heading"><h2>{t.products} <span className="item-count">{lines.length}</span></h2>
            {canEdit && <Button id={ids + '-add'} fill="outline" color="primary"
              onClick={event => openPanel(event, { kind: 'product' })}>{t.addProduct}</Button>}
          </div>
          {lines.length ? <ul className="line-list">
            {lines.map(item => <li key={item.LineId}>
              {canEdit ? <button className="line-tile" type="button" onClick={event => openPanel(event, { kind: 'line', lineId: item.LineId })}
                aria-label={t.edit + ' ' + item.ProductName}><LineFacts line={item} /><span className="line-arrow" aria-hidden="true">›</span></button>
                : <div className="line-tile"><LineFacts line={item} /></div>}
            </li>)}
          </ul> : <p className="empty-lines">{t.emptyLines}</p>}
        </fieldset>
        <div className="draft-footer">
          <div className="total"><span>{t.total}</span><strong>{initial?.totals.Total ?? t.pending}</strong></div>
          {(notice || saveError) && <p className="field-error" role="alert">{notice || saveError}</p>}
          {unknown && <div className="outcome" role="alert"><strong>{t.unknown}</strong><p>{t.reconcile}</p></div>}
          {initial && conflict && <Button onClick={event => openPanel(event, { kind: 'compare' })}>{t.reviewCurrent}</Button>}
          {canEdit && <Button type="submit" color="primary" block disabled={saving || unknown || conflict}>
            {saving ? t.saving : t.save}
          </Button>}
          {canEdit && <small>{t.discardHelp}</small>}
        </div>
      </form>
      <Panel title={panel ? title[panel.kind] : ''} visible={panelVisible} onClose={closePanel}>{panelBody}</Panel>
    </>
  )
}
