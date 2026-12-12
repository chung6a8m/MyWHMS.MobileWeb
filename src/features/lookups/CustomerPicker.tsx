import { useMobile } from '../../app/gateway-context'
import type { CustomerOption } from '../../shared/api/contracts'
import { LookupPicker } from './LookupPicker'

export function CustomerPicker({ warehouseId, onSelect }: {
  warehouseId: number | null; onSelect: (customer: CustomerOption) => void
}) {
  const { gateway } = useMobile()
  return <LookupPicker kind="customer" warehouseId={warehouseId} search={gateway.searchCustomers} onSelect={onSelect} />
}
