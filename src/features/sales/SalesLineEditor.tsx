import { useId } from 'react'
import { Button, Dialog } from 'antd-mobile'
import { useMessages } from '../../shared/i18n/messages'
import { DecimalInput } from '../../shared/ui/DecimalInput'
import type { OrderLineView } from '../../shared/api/contracts'

export function SalesLineEditor({ line, disabled, onChange, onRemove }: {
  line: OrderLineView
  disabled: boolean
  onChange: (field: 'Quantity' | 'UnitPrice', raw: string) => void
  onRemove: () => void
}) {
  const t = useMessages()
  const id = useId()
  return (
    <div className="line-editor">
      <div className="line-editor-product"><strong>{line.ProductName}</strong><small>{t.unit} · {line.UnitName}</small></div>
      <DecimalInput id={id + '-qty'} quantity value={line.Quantity} disabled={disabled} onChange={raw => onChange('Quantity', raw)} />
      <DecimalInput id={id + '-price'} value={line.UnitPrice} disabled={disabled} onChange={raw => onChange('UnitPrice', raw)} />
      <Button color="danger" fill="outline" disabled={disabled} onClick={async () => {
        if (await Dialog.confirm({ title: t.deleteLine, content: line.ProductName, confirmText: t.confirmDelete, cancelText: t.cancel })) onRemove()
      }}>{t.deleteLine}</Button>
    </div>
  )
}
