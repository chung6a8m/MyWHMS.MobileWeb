import { draftSaveSchema } from '../../shared/api/contracts'
import type { CustomerOption, DraftSaveInput, MobileBootstrapV1, OrderDetails, OrderLineView } from '../../shared/api/contracts'
import { normalizeDecimalInput } from '../../shared/api/decimal-input'

export interface DraftForm {
  warehouseId: number | null
  customer: CustomerOption | null
  orderDate: string
  lines: OrderLineView[]
}

export function canStartDraft(context: MobileBootstrapV1 | null, live: boolean) {
  return Boolean(context?.Capabilities.CanCreateSalesDraft
    && (!live || context.Permissions.includes('MasterData:Read')))
}

export function canUpdateDraft(context: MobileBootstrapV1 | null, live: boolean) {
  return Boolean(context?.Capabilities.CanReadSalesDrafts && context.Capabilities.CanUpdateSalesDraft
    && (!live || context.Permissions.includes('MasterData:Read')))
}

function today() {
  const now = new Date()
  const two = (value: number) => String(value).padStart(2, '0')
  return [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-')
}

export function blankDraft(initial?: OrderDetails | null): DraftForm {
  return {
    warehouseId: initial?.summary.WarehouseId ?? null,
    customer: initial ? { Id: initial.summary.CustomerId, Name: initial.summary.CustomerName } : null,
    orderDate: initial?.summary.OrderDate ?? today(),
    lines: structuredClone(initial?.lines ?? []),
  }
}

export function createPayload(form: DraftForm, address?: { Id: string; Revision: string }): DraftSaveInput | null {
  const result = draftSaveSchema.safeParse({
    ...address,
    WarehouseId: form.warehouseId,
    CustomerId: form.customer?.Id,
    OrderDate: form.orderDate,
    TaxId: null,
    Lines: form.lines.map(line => ({
      LineId: line.LineId,
      ProductId: line.ProductId,
      UnitMeasureId: line.UnitMeasureId,
      Quantity: normalizeDecimalInput(line.Quantity),
      UnitPrice: normalizeDecimalInput(line.UnitPrice),
    })),
  })
  return result.success ? result.data : null
}
