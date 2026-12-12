import { Input } from 'antd-mobile'
import { normalizeDecimalInput } from '../api/decimal-input'
import { useMessages } from '../i18n/messages'

export function DecimalInput({ id, value, onChange, quantity, disabled }: {
  id: string; value: string; onChange: (raw: string) => void; quantity?: boolean; disabled?: boolean
}) {
  const t = useMessages()
  const canonical = normalizeDecimalInput(value)
  const invalid = canonical === null || (quantity && !/[1-9]/.test(canonical))
  return (
    <div className="field">
      <label htmlFor={id}>{quantity ? t.quantity : t.price}</label>
      <Input id={id} type="text" inputMode="decimal" value={value} onChange={onChange} disabled={disabled}
        aria-invalid={Boolean(invalid)} aria-describedby={invalid ? id + '-error' : undefined} />
      {invalid && <small className="field-error" id={id + '-error'}>{quantity ? t.invalidQuantity : t.invalidPrice}</small>}
    </div>
  )
}
