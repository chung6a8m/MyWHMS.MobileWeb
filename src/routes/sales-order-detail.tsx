import { useParams } from '@tanstack/react-router'
import { useMobile, useSession } from '../app/gateway-context'
import { canUpdateDraft } from '../features/sales/draft-form'
import { SalesDraftEditor } from '../features/sales/SalesDraftEditor'
import { SalesDraftRecovery } from '../features/sales/SalesDraftRecovery'
import { SalesOrderActions } from '../features/sales/SalesOrderActions'
import { SalesOrderView } from '../features/sales/SalesOrderView'
import { OrderReadState, useOrder } from '../features/sales/use-order'
import { useOrderActions } from '../features/sales/use-order-actions'
import { GatewayError } from '../shared/api/errors'
import { useMessages } from '../shared/i18n/messages'
import { ReadState } from '../shared/ui/ReadState'

export function SalesOrderDetailRoute() {
  const { orderId } = useParams({ from: '/sales/orders/$orderId' })
  return <SalesOrderDetail key={orderId} orderId={orderId} />
}

function SalesOrderDetail({ orderId }: { orderId: string }) {
  const { gateway } = useMobile()
  const live = gateway.mode === 'live'
  const { context } = useSession()
  const result = useOrder(orderId)
  const actions = useOrderActions(orderId, result)
  const t = useMessages()
  const hidesDocument = result.error instanceof GatewayError && [
    'NotFound', 'WarehouseScopeDenied', 'AccessRevoked', 'NotLoggedIn',
    'AccountChanged', 'AccountInactive', 'ContractMismatch',
  ].includes(result.error.code)
  if (!result.data || hidesDocument) return <OrderReadState result={result} />
  const editable = !live || (canUpdateDraft(context, true) && !result.data.unsupported.length)
  return <>
    {result.isRefetchError && <div className="state-card">
      <p>{editable ? t.staleOrder : t.staleOrderReadOnly}</p>
      <ReadState pending={result.isFetching} error={result.error}
        retry={() => void (actions.deliveryReviewRequired ? actions.review() : result.refetch())} />
    </div>}
    {editable ? <SalesDraftEditor initial={result.data} readFailed={result.isRefetchError} actionLocked={actions.locked} />
      : <>
        <SalesOrderView order={result.data} />
        <SalesDraftRecovery order={result.data.summary} />
      </>}
    {live && gateway.actOnOrder && <SalesOrderActions order={result.data} context={context} state={actions}
      loading={result.isFetching} readFailed={result.isRefetchError} />}
  </>
}
