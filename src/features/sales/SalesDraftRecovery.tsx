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

  useBlocker({
    disabled: !snapshot || !warehouse,
    enableBeforeUnload: Boolean(snapshot && warehouse),
    shouldBlockFn: () => false,
  })

  if (!context || !snapshot || !warehouse) return null
  const { UserId } = context
  const { form, revision, conflict } = snapshot
  const unknown = memory.hasUnconfirmedSave(UserId, order.Id)

  async function discardInput() {
    const confirmed = await Dialog.confirm({
      title: t.discardRecoveryTitle,
      content: unknown ? t.discardUnknownHelp : t.discardRecoveryHelp,
      confirmText: t.discardRecovery,
      cancelText: t.keepRecovery,
    })
    if (!confirmed || !session.isCurrentGeneration(generation)) return
    memory.discardRecoveryInput(UserId, order.Id)
    setDiscarded(true)
  }

  return (
    <section className="surface draft-form draft-recovery" aria-labelledby={heading}>
      <h2 id={heading}>{t.recovery}</h2>
      {(unknown || conflict) && <div className="outcome" role="status">
        {unknown ? t.unknown : t.conflictStatus}
      </div>}
      <details>
        <summary>{t.showRecovery}</summary>
        <dl className="header-fields order-facts">
          {revision && <div className="field"><dt>{t.revision}</dt><dd>{revision}</dd></div>}
          <div className="field"><dt>{t.warehouse}</dt><dd>{warehouse.Name}</dd></div>
          {form.customer && <div className="field"><dt>{t.customer}</dt><dd>{form.customer.Name}</dd></div>}
          <div className="field"><dt>{t.date}</dt><dd>{form.orderDate}</dd></div>
        </dl>
        {form.lines.length ? <ul className="line-list">{form.lines.map(line => (
          <li key={line.LineId} className="line-tile"><LineFacts line={line} /></li>
        ))}</ul> : <p className="empty-lines">{t.emptyLines}</p>}
      </details>
      <Button color="danger" fill="outline" onClick={() => void discardInput()}>{t.discardRecovery}</Button>
    </section>
  )
}
