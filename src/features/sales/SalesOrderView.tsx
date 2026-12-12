import { Link } from '@tanstack/react-router'
import type { OrderDetails } from '../../shared/api/contracts'
import { useMessages } from '../../shared/i18n/messages'
import { LineFacts } from './LineFacts'
import { StatusChip } from './SalesOrderList'

export function SalesOrderView({ order }: { order: OrderDetails }) {
  const t = useMessages()
  const { summary, lines, unsupported, totals } = order
  const restrictions = { tax: t.taxUnsupported, unit: t.unitUnsupported, state: t.stateUnsupported,
    product: t.productUnsupported, metadata: t.metadataUnsupported }
  return (
    <section aria-labelledby="order-heading">
      <Link className="back-link" to="/sales/orders"><span aria-hidden="true">‹</span> {t.back}</Link>
      <div className="page-heading">
        <h1 id="order-heading">{t.order} {summary.Number}</h1>
        <StatusChip state={summary.State} />
      </div>
      <div className="read-only" role="status">
        <strong>{t.readOnly}</strong>
        {unsupported.map(reason => <span key={reason}>{restrictions[reason]}</span>)}
      </div>
      <div className="draft-form">
        <section className="surface">
          <h2>{t.details}</h2>
          <dl className="header-fields order-facts">
            <div className="field"><dt>{t.warehouse}</dt><dd>{summary.WarehouseName}</dd></div>
            <div className="field"><dt>{t.customer}</dt><dd>{summary.CustomerName}</dd></div>
            <div className="field"><dt>{t.date}</dt><dd><time dateTime={summary.OrderDate}>{summary.OrderDate}</time></dd></div>
          </dl>
        </section>
        <section className="surface line-section">
          <div className="section-heading"><h2>{t.products} <span className="item-count">{lines.length}</span></h2></div>
          {lines.length ? <ul className="line-list">{lines.map(line => (
            <li key={line.LineId} className="line-tile"><LineFacts line={line} /></li>
          ))}</ul> : <p className="empty-lines">{t.emptyLines}</p>}
        </section>
        <div className="draft-footer">
          <div className="total"><span>{t.total}</span><strong>{totals.Total ?? t.pending}</strong></div>
        </div>
      </div>
    </section>
  )
}
