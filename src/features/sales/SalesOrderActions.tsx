import { Button } from 'antd-mobile'
import type { MobileBootstrapV1, OrderDetails } from '../../shared/api/contracts'
import { orderActionRules } from '../../shared/api/order-actions'
import type { OrderAction } from '../../shared/api/order-actions'
import { useMessages } from '../../shared/i18n/messages'
import type { useOrderActions } from './use-order-actions'

const actions: OrderAction[] = ['Confirm', 'Close', 'Cancel']

export function SalesOrderActions({ order, context, state, loading, readFailed }: {
  order: OrderDetails; context: MobileBootstrapV1 | null; state: ReturnType<typeof useOrderActions>
  loading: boolean; readFailed: boolean
}) {
  const t = useMessages()
  const labels = { Confirm: t.confirmOrder, Cancel: t.cancelOrder, Close: t.closeOrder }
  const available = actions.filter(action => orderActionRules[action].from.includes(order.summary.State) &&
    context?.Permissions.includes(orderActionRules[action].permission))
  const { attempt, draftWork, deliveryReviewRequired, locked, notice, perform, review } = state
  if (!available.length && !attempt && !notice) return null
  const deliveryBlocked = (deliveryReviewRequired || order.hasOpenDeliveries !== false) &&
    available.some(action => action !== 'Confirm')
  const messages: Partial<Record<NonNullable<typeof notice>, string>> = {
    Offline: t.actionOffline, InsufficientAvailableStock: t.actionStock,
    ProductNotPhysical: t.actionNonPhysical, SalesAmountOverflow: t.actionAmount, InventoryBusy: t.actionInventoryBusy,
    SalesOrderActionBlocked: t.actionLocked, NotFound: t.notFound, revisionAdvanced: t.actionRevisionAdvanced,
  }
  const error = notice ? messages[notice] ?? t.actionRejected : undefined
  return <section className="surface order-actions" aria-label={t.orderActions}>
    <div className="order-action-buttons">
      {available.map(action => <Button key={action} color={action === 'Cancel' ? 'danger' : 'primary'} fill="outline"
        disabled={locked || draftWork || loading || readFailed || (action !== 'Confirm' && deliveryBlocked)}
        onClick={() => void perform(action)}>{labels[action]}</Button>)}
    </div>
    {draftWork && available.length > 0 && <p>{t.actionDraftWork}</p>}
    {deliveryBlocked && <p role={deliveryReviewRequired ? 'alert' : undefined}>{t.actionDeliveries}</p>}
    {error && <p role={notice === 'revisionAdvanced' ? 'status' : 'alert'}>{error}</p>}
    {locked && (!attempt || attempt.phase === 'pending') && <p role="status">{t.actionRunning}</p>}
    {attempt?.phase === 'unknown' && <div className="outcome" role="alert">
      <strong>{t.actionUnknown}</strong>
      <p>{labels[attempt.action]} · {t.revision} {attempt.revision}</p>
      <p>{t.actionUnknownHelp}</p>
    </div>}
    {attempt?.phase === 'conflict' && <p role="alert">{t.actionConflict}</p>}
    {attempt?.phase === 'acknowledged' && <p role="status">{t.actionRefreshing}</p>}
    {(attempt ? attempt.phase !== 'pending' : deliveryBlocked) &&
      <Button disabled={loading || locked && !attempt} onClick={() => void review()}>
      {t.reviewCurrent}
    </Button>}
  </section>
}
