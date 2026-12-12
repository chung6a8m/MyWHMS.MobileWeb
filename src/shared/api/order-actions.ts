import { z } from 'zod'
import { int64Schema } from './contracts'
import type { OrderSummary } from './contracts'

type OrderState = OrderSummary['State']
export type OrderAction = 'Confirm' | 'Cancel' | 'Close'

export const orderActionRules: Record<OrderAction, {
  permission: string; from: readonly OrderState[]; to: OrderState
}> = {
  Confirm: { permission: 'Warehouse:Confirm', from: [1], to: 2 },
  Cancel: { permission: 'Warehouse:Cancel', from: [1, 2], to: 4 },
  Close: { permission: 'Warehouse:Close', from: [2], to: 3 },
}

export const orderActionRequest = z.strictObject({ Id: int64Schema, Revision: int64Schema })
export const orderActionAck = orderActionRequest.extend({ State: z.union([z.literal(2), z.literal(3), z.literal(4)]) })
export type OrderActionRequest = z.infer<typeof orderActionRequest>
export type OrderActionAck = z.infer<typeof orderActionAck>
