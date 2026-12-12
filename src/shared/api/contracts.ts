import { z } from 'zod'
import { decimalPattern, isInt64 } from './decimal-input'

export const int64Schema = z.string().refine(isInt64)
export const entityId = z.int32().positive()
export const calendarDate = z.iso.date().refine(value => !value.startsWith('0000'))
export const decimalText = z.string().regex(decimalPattern)

export const draftLineSchema = z.strictObject({
  LineId: int64Schema,
  ProductId: entityId,
  UnitMeasureId: entityId,
  Quantity: decimalText.refine(value => /[1-9]/.test(value)),
  UnitPrice: decimalText,
})

export const draftSaveSchema = z.strictObject({
  Id: int64Schema.optional(),
  Revision: int64Schema.optional(),
  WarehouseId: entityId,
  CustomerId: entityId,
  OrderDate: calendarDate,
  TaxId: z.null(),
  Lines: z.array(draftLineSchema).min(1),
}).refine(value => (value.Id === undefined) === (value.Revision === undefined))
  .refine(({ Lines }) => new Set(Lines.map(line => line.LineId)).size === Lines.length)

export const saveAckSchema = z.strictObject({
  Id: int64Schema,
  Revision: int64Schema,
  State: z.literal(1),
})

export const mobileBootstrapSchema = z.object({
  SchemaVersion: z.literal(1),
  ApiContractVersion: z.literal('mobile-v1'),
  UserId: z.string().min(1),
  Username: z.string(),
  DisplayName: z.string(),
  Permissions: z.array(z.string()),
  Capabilities: z.object({
    CanReadSalesDrafts: z.boolean(),
    CanCreateSalesDraft: z.boolean(),
    CanUpdateSalesDraft: z.boolean(),
  }),
  Warehouses: z.array(z.object({ Id: entityId, Name: z.string().min(1) })),
  IssuedUtc: z.iso.datetime({ offset: true }).nullable(),
  ExpiresUtc: z.iso.datetime({ offset: true }).nullable(),
})

export type MobileBootstrapV1 = z.infer<typeof mobileBootstrapSchema>
export type DraftLineInput = z.infer<typeof draftLineSchema>
export type DraftSaveInput = z.infer<typeof draftSaveSchema>
export type SaveAck = z.infer<typeof saveAckSchema>

export type OrderSummary = {
  Id: string; Revision: string; Number: string; State: 1 | 2 | 3 | 4
  WarehouseId: number; WarehouseName: string; CustomerId: number; CustomerName: string
  OrderDate: string
}

export type OrderLineView = DraftLineInput & {
  ProductName: string; UnitName: string
  productFacts: { Physical: boolean; BaseUnitMeasureId: number } | null
}

export type OrderDetails = {
  summary: OrderSummary
  lines: OrderLineView[]
  taxId: number | null
  hasOpenDeliveries?: boolean
  totals: { Subtotal: string | null; TaxAmount: string | null; Total: string | null }
  unsupported: ('tax' | 'unit' | 'state' | 'product' | 'metadata')[]
}

export function unsupportedFields(
  summary: OrderSummary, lines: OrderLineView[], taxId: number | null,
): OrderDetails['unsupported'] {
  const fields: OrderDetails['unsupported'] = []
  if (taxId !== null) fields.push('tax')
  if (lines.some(line => line.productFacts && line.productFacts.BaseUnitMeasureId !== line.UnitMeasureId)) fields.push('unit')
  if (summary.State !== 1) fields.push('state')
  if (lines.some(line => line.productFacts?.Physical === false)) fields.push('product')
  if (lines.some(line => !line.productFacts)) fields.push('metadata')
  return fields
}

export type Page<T> = { items: T[]; total: number; skip: number; take: number }
export type CustomerOption = { Id: number; Name: string }
export type ProductOption = {
  Id: number; Name: string; Physical: boolean
  BaseUnitMeasureId: number; BaseUnitMeasureName: string; UnitPriceText: string
}
export type Search = { text: string; skip: number; take: number }
