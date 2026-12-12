import { useParams } from '@tanstack/react-router'
import { SalesDraftEditor } from '../features/sales/SalesDraftEditor'
import { OrderReadState, useOrder } from '../features/sales/use-order'

export function SalesOrderDetailRoute() {
  const { orderId } = useParams({ from: '/sales/orders/$orderId' })
  const result = useOrder(orderId)
  if (!result.data) return <OrderReadState result={result} />
  return <SalesDraftEditor key={orderId} initial={result.data} />
}
