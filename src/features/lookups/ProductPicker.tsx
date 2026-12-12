import { useMobile } from '../../app/gateway-context'
import type { ProductOption } from '../../shared/api/contracts'
import { LookupPicker } from './LookupPicker'

export function ProductPicker({ warehouseId, onSelect }: {
  warehouseId: number | null; onSelect: (product: ProductOption) => void
}) {
  const { gateway } = useMobile()
  return <LookupPicker kind="product" warehouseId={warehouseId} search={gateway.searchProducts}
    onSelect={onSelect} describe={item => item.BaseUnitMeasureName + ' · ' + item.UnitPriceText} />
}
