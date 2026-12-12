import type { OrderLineView } from '../../shared/api/contracts'
import { useMessages } from '../../shared/i18n/messages'

export function LineFacts({ line }: { line: OrderLineView }) {
  const t = useMessages()
  return <>
    <strong>{line.ProductName}</strong>
    <small>{line.UnitName}</small>
    <dl className="line-values">
      <div><dt>{t.quantity}</dt><dd>{line.Quantity}</dd></div>
      <div><dt>{t.price}</dt><dd>{line.UnitPrice}</dd></div>
    </dl>
  </>
}
