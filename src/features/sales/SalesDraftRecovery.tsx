import { useId, useState } from 'react'
import { Button, Dialog } from 'antd-mobile'
import { useBlocker } from '@tanstack/react-router'
import { useMobile, useSession } from '../../app/gateway-context'
import type { OrderSummary } from '../../shared/api/contracts'
import { useMessages } from '../../shared/i18n/messages'
import { canUpdateDraft } from './draft-form'
import { LineFacts } from './LineFacts'

export function SalesDraftRecovery({ order }: { order: OrderSummary }) {
  const { context, generation } = useSession()
  const { memory, session } = useMobile()
  const t = useMessages()
  const heading = useId()
  const [discarded, setDiscarded] = useState(false)
  const canRecover = context && canUpdateDraft(context, true)
    && context.Warehouses.some(warehouse => warehouse.Id === order.WarehouseId)
  const snapshot = canRecover && !discarded ? memory.read(context.UserId, order.Id) : undefined
  const warehouse = context?.Warehouses.find(item => item.Id === snapshot?.form.warehouseId)
  const unknown = Boolean(canRecover && memory.hasUnconfirmedSave(context.UserId, order.Id))
  const sentRevision = canRecover && memory.unconfirmedRevision(context.UserId, order.Id)
  const canReconcile = memory.durable && sentRevision && BigInt(order.Revision) > BigInt(sentRevision)

  useBlocker({
    disabled: memory.durable || !snapshot || !warehouse,
    enableBeforeUnload: !memory.durable && Boolean(snapshot && warehouse),
    shouldBlockFn: () => false,
  })

  if (!context || (!(snapshot && warehouse) && !(memory.durable && unknown))) return null
  const { UserId } = context

  async function discardInput(reconcile = false) {
    const confirmed = await Dialog.confirm({
      title: t.discardRecoveryTitle,
      content: memory.durable ? unknown && !reconcile ? t.discardStoredUnknown : t.discardStoredHelp
        : unknown ? t.discardUnknownHelp : t.discardRecoveryHelp,
      confirmText: t.discardRecovery,
      cancelText: t.keepRecovery,
    })
    if (!confirmed || !session.isCurrentGeneration(generation)) return
    if (await memory.discardRecoveryInput(UserId, order.Id, reconcile ? order.Revision : undefined) &&
        session.isCurrentGeneration(generation)) setDiscarded(true)
  }

  return (
    <section className="surface draft-form draft-recovery" aria-labelledby={heading}>
      <h2 id={heading}>{memory.durable ? t.storedRecovery : t.recovery}</h2>
      {(unknown || snapshot?.conflict) && <div className="outcome" role="status">
        {unknown ? t.unknown : t.conflictStatus}
      </div>}
      {snapshot && warehouse && <>
        <details>
          <summary>{t.showRecovery}</summary>
          <dl className="header-fields order-facts">
            {snapshot.revision && <div className="field"><dt>{t.revision}</dt><dd>{snapshot.revision}</dd></div>}
            <div className="field"><dt>{t.warehouse}</dt><dd>{warehouse.Name}</dd></div>
            {snapshot.form.customer && <div className="field"><dt>{t.customer}</dt><dd>{snapshot.form.customer.Name}</dd></div>}
            <div className="field"><dt>{t.date}</dt><dd>{snapshot.form.orderDate}</dd></div>
          </dl>
          {snapshot.form.lines.length ? <ul className="line-list">{snapshot.form.lines.map(line => (
            <li key={line.LineId} className="line-tile"><LineFacts line={line} /></li>
          ))}</ul> : <p className="empty-lines">{t.emptyLines}</p>}
        </details>
        <Button color="danger" fill="outline" onClick={() => void discardInput()}>{t.discardRecovery}</Button>
      </>}
      {canReconcile && <Button fill="outline" onClick={() => void discardInput(true)}>{t.loadCurrent}</Button>}
    </section>
  )
}
