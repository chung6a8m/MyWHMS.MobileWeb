import { useParams } from '@tanstack/react-router'
import { useMobile } from '../app/gateway-context'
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
  const result = useOrder(orderId)
  const t = useMessages()
  const hidesDocument = result.error instanceof GatewayError && [
    'NotFound', 'WarehouseScopeDenied', 'AccessRevoked', 'NotLoggedIn',
    'AccountChanged', 'AccountInactive', 'ContractMismatch',
  ].includes(result.error.code)
  if (!result.data || hidesDocument) return <OrderReadState result={result} />
  return <>
    {result.isRefetchError && <div className="state-card">
      <p>{live ? t.staleOrderReadOnly : t.staleOrder}</p>
      <ReadState pending={result.isFetching} error={result.error} retry={() => void result.refetch()} />
    </div>}
    {live ? <SalesOrderView order={result.data} />
      : <SalesDraftEditor key={orderId} initial={result.data} readFailed={result.isRefetchError} />}
  </>
}
