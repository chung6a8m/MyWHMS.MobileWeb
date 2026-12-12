import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { Button, Dialog, Toast } from 'antd-mobile'
import { Link, useBlocker, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { useMobile, useQueryScope, useSession } from '../../app/gateway-context'
import { calendarDate } from '../../shared/api/contracts'
import type { OrderDetails, ProductOption, SaveAck } from '../../shared/api/contracts'
import { nextLineId } from '../../shared/api/decimal-input'
import { useMessages } from '../../shared/i18n/messages'
import { Panel } from '../../shared/ui/Panel'
import { ReadState } from '../../shared/ui/ReadState'
import { CustomerPicker } from '../lookups/CustomerPicker'
import { ProductPicker } from '../lookups/ProductPicker'
import { useDraftStorageStatus } from './DraftStorageGate'
import { blankDraft, canStartDraft, canUpdateDraft, createPayload } from './draft-form'
import type { DraftForm } from './draft-form'
import type { DraftSnapshot, DraftSubmission } from './draft-state'
import { LineFacts } from './LineFacts'
import { SalesLineEditor } from './SalesLineEditor'
import { StatusChip } from './SalesOrderList'
import { useOrder } from './use-order'
import { useSaveDraft } from './use-save-draft'

type DraftPanel = { kind: 'warehouse' | 'customer' | 'product' | 'compare' } | { kind: 'line'; lineId: string }

function CompareOrder({ id, onReplace, afterRevision }: {
  id: string; onReplace?: (order: OrderDetails) => void; afterRevision?: string
}) {
  const t = useMessages()
  const result = useOrder(id, { compare: true })
  if (result.isFetching || !result.isSuccess) {
    return <ReadState pending={result.isPending || result.isFetching} error={result.error} retry={() => void result.refetch()} />
  }
  return (
    <div>
      <strong>{result.data.summary.Number} · {result.data.summary.CustomerName}</strong>
      <p>{result.data.summary.WarehouseName} · {result.data.summary.OrderDate}</p>
      <p>{t.revision} {result.data.summary.Revision}</p>
      <ul className="line-list">{result.data.lines.map(line => (
        <li key={line.LineId} className="line-tile"><LineFacts line={line} /></li>
      ))}</ul>
      {onReplace && (!afterRevision || BigInt(result.data.summary.Revision) > BigInt(afterRevision)) &&
        <Button color="danger" fill="outline" onClick={() => onReplace(result.data)}>
        {t.loadCurrent}
      </Button>}
    </div>
  )
}

export function SalesDraftEditor({ initial, readFailed = false, actionLocked = false }: {
  initial: OrderDetails | null; readFailed?: boolean; actionLocked?: boolean
}) {
  const t = useMessages()
  const { context } = useSession()
  const { gateway, memory } = useMobile()
  const live = gateway.mode === 'live'
  const userId = context?.UserId ?? ''
  const draftId = initial?.summary.Id ?? 'new'
  const canEdit = initial
    ? canUpdateDraft(context, live) && !initial.unsupported.length
    : canStartDraft(context, live)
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
      {live && !initial && !canEdit ? <p role="alert">{t.forbidden}</p> : !permittedWarehouse ? <p role="alert">{t.scope}</p> : (
        <DraftFormBody initial={initial} canEdit={canEdit} readFailed={readFailed} actionLocked={actionLocked}
          userId={userId} draftId={draftId} remembered={remembered} live={live} />
      )}
    </section>
  )
}

function DraftFormBody({ initial, canEdit, readFailed, actionLocked, userId, draftId, remembered, live }: {
  initial: OrderDetails | null; canEdit: boolean; readFailed: boolean; userId: string; draftId: string
  remembered?: DraftSnapshot; live: boolean; actionLocked: boolean
}) {
  const t = useMessages()
  const ids = useId()
  const { memory, session } = useMobile()
  const { context, generation } = useSession()
  const queryClient = useQueryClient()
  const detailKey = [...useQueryScope(), 'order', draftId]
  const navigate = useNavigate()
  const router = useRouter()
  const location = useRouterState({ select: value => value.location })
  const [panel, setPanel] = useState<DraftPanel | null>(null)
  const activePanel = useRef<DraftPanel | null>(null)
  const editable = useRef(false)
  const focusTarget = useRef<HTMLElement | null>(null)
  const wasPanelVisible = useRef(false)
  const panelPushed = useRef(false)
  const closingPanel = useRef(false)
  const allowLeave = useRef(false)
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(remembered?.revision ?? initial?.summary.Revision)
  const [waitingRevision, setWaitingRevision] = useState<string>()
  const [dirty, setDirty] = useState(Boolean(remembered))
  const [discarding, setDiscarding] = useState(false)
  const resetting = useRef(false)
  const highest = useRef<string | null>(remembered?.highestLineId ?? null)
  const { control, subscribe, getValues, reset, setValue } = useForm<DraftForm>({
    defaultValues: remembered?.form ?? blankDraft(initial),
  })
  const [warehouseId, customer, orderDate, lines] = useWatch({
    control, name: ['warehouseId', 'customer', 'orderDate', 'lines'],
  })

  function saved(ack: SaveAck, { input, snapshot }: DraftSubmission) {
    const { form } = snapshot
    const normalizedLines = form.lines.map((line, index) => ({ ...line, ...input.Lines[index] }))
    if (!live) reset({ ...form, lines: normalizedLines })
    const warehouse = context?.Warehouses.find(item => item.Id === input.WarehouseId)
    if (initial) void queryClient.cancelQueries({ queryKey: detailKey, exact: true })
    if (!live && initial && warehouse && form.customer) {
      // A slow Retrieve must not reopen the editor with the pre-ACK revision.
      queryClient.setQueryData<OrderDetails>(detailKey, {
        ...initial,
        summary: {
          ...initial.summary,
          Revision: ack.Revision,
          WarehouseId: warehouse.Id,
          WarehouseName: warehouse.Name,
          CustomerId: input.CustomerId,
          CustomerName: form.customer.Name,
          OrderDate: input.OrderDate,
        },
        lines: normalizedLines,
      })
    }
    if (live && initial) setWaitingRevision(ack.Revision)
    else setRevision(ack.Revision)
    setDirty(false)
    memory.discard(userId, draftId)
    void queryClient.invalidateQueries({ queryKey: ['mobile'] })
    Toast.show({ content: live ? t.savedLive : t.saved, duration: 2400, position: 'bottom' })
    if (!initial) {
      allowLeave.current = true
      void navigate({ to: '/sales/orders/$orderId', params: { orderId: ack.Id }, replace: true })
    }
  }

  const { save, state, resetSave } = useSaveDraft(userId, draftId, saved)
  const storageStatus = useDraftStorageStatus(userId, draftId)
  const storageUnsafe = storageStatus === 'unavailable' || storageStatus === 'otherTab'
  const retryLocalInput = canEdit && !readFailed && memory.canRetryInput(userId, draftId)
  const saving = state.status === 'saving'
  const unknown = state.status === 'outcomeUnknown'
  const conflict = (state.status === 'rejected' && state.code === 'SalesOrderRevisionConflict') ||
    Boolean(memory.durable && dirty && initial && revision !== initial.summary.Revision && !unknown)
  const frozen = !canEdit || readFailed || actionLocked || saving || unknown || discarding ||
    storageStatus === 'otherTab' || Boolean(waitingRevision)
  const panelVisible = Boolean(panel && location.hash === 'panel' && (!frozen || panel.kind === 'compare'))

  useLayoutEffect(() => {
    editable.current = !frozen
    return () => { editable.current = false }
  }, [frozen])

  useLayoutEffect(() => {
    activePanel.current = panelVisible ? panel : null
    return () => { activePanel.current = null }
  }, [panel, panelVisible])

  function canChangeDraft() {
    return editable.current && session.isCurrentGeneration(generation) && !memory.hasUnconfirmedSave(userId, draftId) &&
      !memory.orderAction(userId, draftId)
  }

  function editPanel(change: () => void) {
    if (activePanel.current === panel && canChangeDraft()) change()
  }

  useEffect(() => subscribe({
    formState: { values: true },
    callback: ({ values }) => {
      if (resetting.current) return
      memory.write(userId, draftId, { form: values, revision, highestLineId: highest.current })
      setDirty(true)
    },
  }), [subscribe, memory, userId, draftId, revision])

  useLayoutEffect(() => {
    if (!live || !initial || dirty) return
    const current = initial.summary.Revision
    if (waitingRevision && BigInt(current) < BigInt(waitingRevision)) return
    if (!waitingRevision && revision === current) return
    highest.current = null
    resetting.current = true
    reset(blankDraft(initial))
    resetting.current = false
    setRevision(current)
    setWaitingRevision(undefined)
    setDirty(false)
    memory.discard(userId, draftId)
  }, [live, initial, dirty, waitingRevision, revision, reset, memory, userId, draftId])

  useEffect(() => {
    closingPanel.current = false
    if (!panelVisible && wasPanelVisible.current) focusTarget.current?.focus()
    wasPanelVisible.current = panelVisible
  }, [panelVisible])

  useBlocker({
    enableBeforeUnload: () => memory.durable
      ? storageStatus === 'writing' || (dirty && storageUnsafe)
      : dirty || saving || unknown,
    shouldBlockFn: async ({ current, next }) => {
      if (current.pathname === next.pathname || allowLeave.current) return false
      if (saving || discarding) return true
      if ((!dirty && !unknown) || storageStatus === 'stored' || (memory.durable && unknown && !storageUnsafe)) return false
      const leave = await Dialog.confirm({
        title: t.discard, content: t.discardHelp, confirmText: t.leave, cancelText: t.stay,
      })
      if (leave && !memory.durable) memory.discard(userId, draftId)
      return !leave
    },
  })

  function openPanel(event: MouseEvent<HTMLElement>, next: DraftPanel) {
    if (next.kind !== 'compare' && !canChangeDraft()) return
    focusTarget.current = event.currentTarget
    setPanel(next)
    panelPushed.current = location.hash !== 'panel'
    if (panelPushed.current) router.history.push(location.pathname + location.searchStr + '#panel')
  }

  function closePanel() {
    if (!panelVisible || closingPanel.current) return
    activePanel.current = null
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
    if (!canChangeDraft() || activePanel.current || conflict || storageUnsafe) return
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
    // Back can leave the picker in Forward history. Its callbacks expire when a save starts.
    activePanel.current = null
    setPanel(null)
    await save({ input: payload, snapshot: { form, revision, highestLineId: highest.current } })
  }

  function resetInput(order: OrderDetails | null) {
    closePanel()
    highest.current = null
    resetting.current = true
    reset(blankDraft(order))
    resetting.current = false
    setRevision(order?.summary.Revision)
    setDirty(false)
    setNotice('')
    if (!memory.hasUnconfirmedSave(userId, draftId)) resetSave()
  }

  async function discardInput(order: OrderDetails | null, replacing = false) {
    if (discarding || !session.isCurrentGeneration(generation)) return
    setDiscarding(true)
    try {
      if (memory.durable) {
        const confirmed = await Dialog.confirm({
          title: t.discardRecoveryTitle,
          content: unknown && !replacing ? t.discardStoredUnknown : t.discardStoredHelp,
          confirmText: t.discardRecovery, cancelText: t.keepRecovery,
        })
        if (!confirmed || !session.isCurrentGeneration(generation)) return
        if (!await memory.discardRecoveryInput(userId, draftId, replacing ? order?.summary.Revision : undefined) ||
            !session.isCurrentGeneration(generation)) return
      } else {
        memory.discard(userId, draftId)
      }
      if (replacing && order) {
        void queryClient.cancelQueries({ queryKey: detailKey, exact: true })
        queryClient.setQueryData(detailKey, order)
      }
      resetInput(order)
    } finally {
      setDiscarding(false)
    }
  }

  let saveError = conflict ? t.conflict : undefined
  if (state.status === 'rejected') {
    const reasons: Record<string, string> = {
      Offline: t.offline, SalesOrderRevisionConflict: t.conflict, AntiforgeryRejected: t.csrf,
      WarehouseScopeDenied: t.scope, AccessRevoked: t.forbidden, AccountChanged: t.changed, NotFound: t.notFound,
      SalesOrderActionBlocked: t.actionLocked,
      DraftStorageUnavailable: t.draftStorageError,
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
      <li key={warehouse.Id}><Button block onClick={() => editPanel(() => { setValue('warehouseId', warehouse.Id); closePanel() })}>
        {warehouse.Name}
      </Button></li>
    ))}</ul>
  }
  if (panelVisible && panel?.kind === 'customer') {
    panelBody = <CustomerPicker warehouseId={warehouseId}
      onSelect={({ Id, Name }) => editPanel(() => { setValue('customer', { Id, Name }); closePanel() })} />
  }
  if (panelVisible && panel?.kind === 'product') {
    panelBody = <ProductPicker warehouseId={warehouseId} onSelect={product => editPanel(() => addProduct(product))} />
  }
  if (panelVisible && panel?.kind === 'compare' && initial) {
    const sentRevision = unknown && memory.durable ? memory.unconfirmedRevision(userId, draftId) : undefined
    panelBody = <CompareOrder id={initial.summary.Id} onReplace={!storageUnsafe && (conflict || (unknown && memory.durable))
      ? order => void discardInput(order, true) : undefined} afterRevision={sentRevision} />
  }
  if (panelVisible && line) {
    panelBody = <SalesLineEditor line={line} disabled={frozen}
      onChange={(field, raw) => editPanel(() => {
        setValue('lines', getValues('lines').map(item => item.LineId === line.LineId ? { ...item, [field]: raw } : item))
      })}
      onRemove={() => editPanel(() => {
        setValue('lines', getValues('lines').filter(item => item.LineId !== line.LineId))
        focusTarget.current = document.getElementById(ids + '-add')
        closePanel()
      })} />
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
              <input id={ids + '-date'} type="date" value={orderDate} onChange={event => {
                if (canChangeDraft()) setValue('orderDate', event.target.value)
              }} />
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
          {(unknown || memory.hasUnconfirmedSave(userId, draftId) && !saving) && <div className="outcome" role="alert"><strong>{t.unknown}</strong>
            <p>{initial ? t.reconcileUpdate : t.reconcile}</p></div>}
          {initial && (conflict || unknown) && <Button onClick={event => openPanel(event, { kind: 'compare' })}>{t.reviewCurrent}</Button>}
          {waitingRevision && !readFailed && <p role="status">{t.loading}</p>}
          {canEdit && <Button type="submit" color="primary" block disabled={frozen || conflict || storageUnsafe}>
            {saving ? t.saving : t.save}
          </Button>}
          {canEdit && storageStatus === 'off' && <small>{t.discardHelp}</small>}
          {storageStatus === 'writing' && <small role="status">{t.draftStoring}</small>}
          {storageStatus === 'stored' && <small role="status">{t.draftStored}</small>}
          {storageUnsafe && <p role="alert">{storageStatus === 'otherTab' ? t.draftOtherTab : t.draftStorageError}</p>}
          {retryLocalInput && <Button fill="outline" onClick={() => {
            if (session.isCurrentGeneration(generation)) void memory.retryInput(userId, draftId)
          }}>{t.retryDraftInput}</Button>}
          {memory.durable && dirty && !saving && !storageUnsafe && <Button fill="outline" disabled={discarding}
            onClick={() => void discardInput(initial)}>{t.discardRecovery}</Button>}
        </div>
      </form>
      <Panel title={panel ? title[panel.kind] : ''} visible={panelVisible} onClose={closePanel}>{panelBody}</Panel>
    </>
  )
}
