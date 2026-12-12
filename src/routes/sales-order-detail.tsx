import { useParams } from '@tanstack/react-router'
import { SalesDraftEditor } from '../features/sales/SalesDraftEditor'
import { OrderReadState, useOrder } from '../features/sales/use-order'
import { GatewayError } from '../shared/api/errors'
import { useMessages } from '../shared/i18n/messages'
import { ReadState } from '../shared/ui/ReadState'

export function SalesOrderDetailRoute() {
  const { orderId } = useParams({ from: '/sales/orders/$orderId' })
  const result = useOrder(orderId)
  const t = useMessages()
  const hidesDocument = result.error instanceof GatewayError && [
    'NotFound', 'WarehouseScopeDenied', 'AccessRevoked', 'NotLoggedIn',
    'AccountChanged', 'AccountInactive', 'ContractMismatch',
  ].includes(result.error.code)
  if (!result.data || hidesDocument) return <OrderReadState result={result} />
  return <>
    {result.isRefetchError && <div className="state-card">
      <p>{t.staleOrder}</p>
      <ReadState pending={result.isFetching} error={result.error} retry={() => void result.refetch()} />
    </div>}
    <SalesDraftEditor key={orderId} initial={result.data} readFailed={result.isRefetchError} />
  </>
}
