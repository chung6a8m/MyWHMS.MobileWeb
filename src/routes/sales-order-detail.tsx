import { useParams } from '@tanstack/react-router'
import { useMobile, useSession } from '../app/gateway-context'
import { SalesDraftEditor } from '../features/sales/SalesDraftEditor'
import { SalesOrderView } from '../features/sales/SalesOrderView'
import { OrderReadState, useOrder } from '../features/sales/use-order'
import { GatewayError } from '../shared/api/errors'
import { useMessages } from '../shared/i18n/messages'
import { ReadState } from '../shared/ui/ReadState'

export function SalesOrderDetailRoute() {
  const { orderId } = useParams({ from: '/sales/orders/$orderId' })
  const { gateway } = useMobile()
  const live = gateway.mode === 'live'
  const { context } = useSession()
  const result = useOrder(orderId)
  const t = useMessages()
  const hidesDocument = result.error instanceof GatewayError && [
    'NotFound', 'WarehouseScopeDenied', 'AccessRevoked', 'NotLoggedIn',
    'AccountChanged', 'AccountInactive', 'ContractMismatch',
  ].includes(result.error.code)
  if (!result.data || hidesDocument) return <OrderReadState result={result} />
  const editable = !live || (context?.Capabilities.CanUpdateSalesDraft
    && context.Permissions.includes('MasterData:Read') && !result.data.unsupported.length)
  return <>
    {result.isRefetchError && <div className="state-card">
      <p>{editable ? t.staleOrder : t.staleOrderReadOnly}</p>
      <ReadState pending={result.isFetching} error={result.error} retry={() => void result.refetch()} />
    </div>}
    {editable ? <SalesDraftEditor key={orderId} initial={result.data} readFailed={result.isRefetchError} />
      : <SalesOrderView order={result.data} />}
  </>
}
