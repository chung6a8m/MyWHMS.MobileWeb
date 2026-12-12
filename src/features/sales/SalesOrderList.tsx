import { useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useMobile, useQueryScope, useSession } from '../../app/gateway-context'
import type { OrderSummary } from '../../shared/api/contracts'
import { useMessages } from '../../shared/i18n/messages'
import { Pagination } from '../../shared/ui/Pagination'
import { ReadState } from '../../shared/ui/ReadState'
import { guardedRead } from '../session/session-store'
import { canStartDraft } from './draft-form'

export function StatusChip({ state }: { state: OrderSummary['State'] }) {
  const t = useMessages()
  return <span className={'status-chip status-' + state}>{[t.draft, t.confirmed, t.closed, t.cancelled][state - 1]}</span>
}

export function SalesOrderList() {
  const t = useMessages()
  const { gateway, session } = useMobile()
  const live = gateway.mode === 'live'
  const { context, generation } = useSession()
  const id = useId()
  const [text, setText] = useState('')
  const [warehouseId, setWarehouseId] = useState<number>()
  const [skip, setSkip] = useState(0)
  const scope = useQueryScope(warehouseId)
  const result = useQuery({
    queryKey: [...scope, 'orders', text, skip],
    queryFn: ({ signal }) => guardedRead(session, generation,
      verified => gateway.listOrders({ text, skip, take: 10, warehouseId }, signal, verified)),
  })
  return (
    <section aria-labelledby="orders-heading">
      <div className="page-heading">
        <h1 id="orders-heading">{t.orders}</h1>
        {canStartDraft(context, live) && <Link className="primary-link" to="/sales/orders/new">
          <span aria-hidden="true">+</span> {live ? t.previewDraft : t.newDraft}
        </Link>}
      </div>
      <div className="filters">
        <label className="sr-only" htmlFor={id}>{t.searchOrders}</label>
        <input className="search" id={id} type="search" placeholder={t.searchOrders} value={text}
          onChange={event => { setText(event.target.value); setSkip(0) }} />
        <select aria-label={t.warehouse} value={warehouseId ?? ''}
          onChange={event => { setWarehouseId(event.target.value ? Number(event.target.value) : undefined); setSkip(0) }}>
          <option value="">{t.allWarehouses}</option>
          {context?.Warehouses.map(warehouse => <option key={warehouse.Id} value={warehouse.Id}>{warehouse.Name}</option>)}
        </select>
      </div>
      {result.isSuccess ? (
        <>
          {result.data.items.length ? <ul className="order-list">
            {result.data.items.map(order => <li key={order.Id}>
              <Link className="order-card" to="/sales/orders/$orderId" params={{ orderId: order.Id }}>
                <div className="order-card-top"><strong>{order.Number}</strong><StatusChip state={order.State} /></div>
                <span className="order-customer">{order.CustomerName}</span>
                <small className="order-meta"><span>{order.WarehouseName}</span><span>{order.OrderDate}</span></small>
                <span className="order-arrow" aria-hidden="true">›</span>
              </Link>
            </li>)}
          </ul> : <p className="state-card" role="status">{t.emptyOrders}</p>}
          <Pagination {...result.data} onPage={setSkip} />
        </>
      ) : <ReadState pending={result.isPending || result.isFetching} error={result.error} retry={() => void result.refetch()} />}
    </section>
  )
}
