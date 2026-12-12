import { z } from 'zod'
import {
  calendarDate, decimalText, draftLineSchema, draftSaveSchema, entityId, int64Schema,
  mobileBootstrapSchema, saveAckSchema, unsupportedFields,
} from './contracts'
import type { MobileBootstrapV1, OrderLineView, OrderSummary, Search } from './contracts'
import { GatewayError } from './errors'
import type { ErrorCode } from './errors'
import type { MobileGateway } from './gateway'
import { orderActionAck, orderActionRequest, orderActionRules } from './order-actions'

const bootstrapPath = '/Services/Mobile/V1/Bootstrap'
const salesPath = '/Services/Sales/SalesOrder'
const lookupFields = ['Id', 'Number', 'Name']
const summaryFields = ['Id', 'Revision', 'Number', 'State', 'WarehouseId', 'WarehouseName',
  'CustomerId', 'CustomerName', 'OrderDate']

const errorEnvelope = z.object({ Error: z.object({ Code: z.string() }).nullish() })
const sessionStatusSchema = z.object({ UserId: z.string().nullable(), AccountInactive: z.boolean() })
const wireErrors = new Map<string, ErrorCode>([
  ['NotLoggedIn', 'NotLoggedIn'],
  ['AccountChanged', 'AccountChanged'],
  ['AccountInactive', 'AccountInactive'],
  ['AntiforgeryRejected', 'AntiforgeryRejected'],
  ['AccessDenied', 'AccessRevoked'],
  ['WarehouseScopeDenied', 'WarehouseScopeDenied'],
  ['DocumentUnavailable', 'NotFound'],
  ['SalesOrderNotFound', 'NotFound'],
  ['SalesOrderRevisionConflict', 'SalesOrderRevisionConflict'],
  ['SalesOrderTransitionInvalid', 'SalesOrderRevisionConflict'],
  ['AuthenticationError', 'LoginRejected'],
  ['InactivatedAccount', 'LoginRejected'],
])
const saveValidationCodes = new Set(['InvalidRequest', 'InvalidSalesOrder', 'InventoryBusy'])
// HTTP 400 codes from SalesOrders, ProductUnitSnapshots, and InventoryReservations at a4e97dc.
const orderActionRejections = new Map<string, ErrorCode>([
  ['ProductNotPhysical', 'ProductNotPhysical'],
  ['SalesAmountOverflow', 'SalesAmountOverflow'],
  ['InsufficientAvailableStock', 'InsufficientAvailableStock'],
  ['SalesOrderPendingDeliveries', 'SalesOrderPendingDeliveries'],
  ['InventoryBusy', 'InventoryBusy'],
  ['InvalidRequest', 'ValidationError'],
  ['InvalidSalesOrder', 'ValidationError'],
  ['InvalidInputQuantity', 'ValidationError'],
  ['UnknownProductUnit', 'ValidationError'],
  ['InvalidConversionFactor', 'ValidationError'],
  ['BaseQuantityOverflow', 'ValidationError'],
  ['InexactBaseQuantity', 'ValidationError'],
  ['InvalidReservation', 'ValidationError'],
  ['InventoryBaseUnitMismatch', 'ValidationError'],
  ['InventoryReservationNotFound', 'ValidationError'],
  ['InventoryReservationConflict', 'ValidationError'],
])

const state = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])
const orderDate = z.union([calendarDate, z.iso.datetime({ local: true, offset: true })])
  .transform(value => value.slice(0, 10)).pipe(calendarDate)
const summarySchema = z.object({
  Id: int64Schema, Revision: int64Schema, Number: z.string(), State: state,
  WarehouseId: entityId, WarehouseName: z.string(), CustomerId: entityId, CustomerName: z.string(),
  OrderDate: orderDate,
})
// Serenity may omit null row fields. Financial totals have their own precision.
const amount = z.string().regex(/^\d+(\.\d+)?$/).nullish().transform(value => value ?? null)
const detailSchema = z.object({
  Entity: summarySchema.extend({
    TaxId: entityId.nullish().transform(value => value ?? null),
    Subtotal: amount, TaxAmount: amount, Total: amount,
  }),
  Lines: z.array(z.object({ ...draftLineSchema.shape, ProductName: z.string(), UnitName: z.string() })),
  HasOpenDeliveries: z.boolean(),
})
const customerSchema = z.object({ Id: entityId, Number: z.string(), Name: z.string() })
const productSchema = customerSchema.extend({
  BaseUnitMeasureId: entityId, BaseUnitMeasureName: z.string(), UnitPriceText: decimalText,
})

function decode<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new GatewayError('ContractMismatch')
  return parsed.data
}

function csrfToken() {
  const cookie = document.cookie.split(';').map(item => item.trim())
    .find(item => item.startsWith('CSRF-TOKEN='))
  const token = cookie?.slice('CSRF-TOKEN='.length)
  if (!token) throw new GatewayError('AntiforgeryRejected')
  return token
}

async function json(path: string, signal?: AbortSignal, expectedAccount?: string, body?: object, write?: 'draft' | 'order-action') {
  const headers = new Headers({ Accept: 'application/json' })
  if (expectedAccount) headers.set('X-MyWHMS-Account', expectedAccount)
  if (body) {
    headers.set('Content-Type', 'application/json')
    headers.set('X-CSRF-TOKEN', csrfToken())
  }
  const invalidResponse = write ? 'OutcomeUnknown' : 'ContractMismatch'
  const unavailable = write ? 'OutcomeUnknown' : 'ReadUnavailable'
  let response: Response
  try {
    response = await fetch(path, {
      method: body ? 'POST' : 'GET', headers, signal,
      credentials: 'same-origin', cache: 'no-store', redirect: 'manual',
      body: body && JSON.stringify(body),
    })
  } catch (error) {
    if (!write && signal?.aborted) throw error
    throw new GatewayError(unavailable)
  }

  const login = path === '/Account/Login'
  if (response.status === 429) throw new GatewayError(write ? 'OutcomeUnknown' : 'RateLimited')
  if (response.status >= 500) throw new GatewayError(unavailable)
  const contentType = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/json') {
    throw new GatewayError(login && response.status === 400 ? 'AntiforgeryRejected' : invalidResponse)
  }
  let payload: unknown
  try {
    payload = await response.json()
  } catch (error) {
    if (!write && signal?.aborted) throw error
    throw new GatewayError(invalidResponse)
  }
  const envelope = errorEnvelope.safeParse(payload)
  if (!envelope.success) throw new GatewayError(invalidResponse)
  const { Error: serviceError } = envelope.data
  if (response.status === 401 && response.headers.get('X-MyWHMS-Session-Error') === 'AccountInactive') {
    throw new GatewayError('AccountInactive')
  }
  if (serviceError) {
    const code = serviceError.Code
    const actionRejection = write === 'order-action' && response.status === 400 ? orderActionRejections.get(code) : undefined
    throw new GatewayError(wireErrors.get(code) ?? actionRejection ?? (login ? 'LoginRejected'
      : !write || (write === 'draft' && saveValidationCodes.has(code)) ? 'ValidationError' : 'OutcomeUnknown'))
  }
  if (!response.ok) throw new GatewayError(invalidResponse)
  return payload
}

function boundPost(path: string, body: object, context?: MobileBootstrapV1, signal?: AbortSignal) {
  if (!context) throw new GatewayError('NotLoggedIn')
  return json(path, signal, context.UserId, body)
}

function page<T>(schema: z.ZodType<T>, payload: unknown, { skip, take }: Search) {
  const { Entities, TotalCount } = decode(z.object({
    Entities: z.array(schema), TotalCount: z.int32().nonnegative(),
  }), payload)
  return { items: Entities, total: TotalCount, skip, take }
}

function lookupRequest({ text, skip, take }: Search, includeColumns: string[]) {
  return {
    ContainsText: text.trim(), Sort: ['Name', 'Id'], Skip: skip, Take: take,
    ColumnSelection: 3, IncludeColumns: includeColumns,
  }
}

function checkWarehouse(order: OrderSummary, context?: MobileBootstrapV1) {
  if (!context?.Warehouses.some(item => item.Id === order.WarehouseId)) {
    throw new GatewayError('WarehouseScopeDenied')
  }
}

async function addProductFacts(lines: OrderLineView[], context?: MobileBootstrapV1, signal?: AbortSignal) {
  const ids = [...new Set(lines.map(line => line.ProductId))]
  const products = new Map<number, NonNullable<OrderLineView['productFacts']>>()
  const query = { text: '', skip: 0, take: 50 }
  const schema = z.object({ Id: entityId, Physical: z.boolean(), BaseUnitMeasureId: entityId.nullish() })
  for (let start = 0; start < ids.length; start += query.take) {
    const selected = ids.slice(start, start + query.take)
    const result = page(schema, await boundPost('/Services/MasterData/Product/List', {
      ...lookupRequest(query, ['Id', 'Physical', 'BaseUnitMeasureId']),
      Criteria: [['Id'], 'in', [selected]],
    }, context, signal), query)
    for (const { Id, Physical, BaseUnitMeasureId } of result.items) {
      if (!selected.includes(Id)) throw new GatewayError('ContractMismatch')
      if (BaseUnitMeasureId) products.set(Id, { Physical, BaseUnitMeasureId })
    }
  }
  return lines.map(line => ({ ...line, productFacts: products.get(line.ProductId) ?? null }))
}

export const liveGateway: MobileGateway = {
  mode: 'live',
  async bootstrap(signal, expectedAccount) {
    return decode(mobileBootstrapSchema, await json(bootstrapPath, signal, expectedAccount))
  },
  async reauthenticate(credentials, expectedAccount, signal) {
    decode(sessionStatusSchema, await json('/Account/SessionStatus?refreshToken=true', signal, expectedAccount))
    await json('/Account/Login', signal, expectedAccount, credentials)
  },
  async listOrders(query, signal, context) {
    const { text, skip, take, warehouseId } = query
    const term = text.trim()
    const pattern = '%' + term.replace(/[[%_]/g, character => '[' + character + ']') + '%'
    const result = page(summarySchema, await boundPost(salesPath + '/List', {
      Skip: skip, Take: take, Sort: ['OrderDate DESC', 'Id DESC'],
      ColumnSelection: 3, IncludeColumns: summaryFields,
      EqualityFilter: warehouseId === undefined ? undefined : { WarehouseId: warehouseId },
      Criteria: term ? [[['Number'], 'like', pattern], 'or', [['CustomerName'], 'like', pattern]] : undefined,
    }, context, signal), query)
    result.items.forEach(order => checkWarehouse(order, context))
    return result
  },
  async retrieveOrder(id, signal, context) {
    if (!int64Schema.safeParse(id).success) throw new GatewayError('NotFound')
    const { Entity, Lines, HasOpenDeliveries } = decode(detailSchema,
      await boundPost(salesPath + '/Retrieve', { Id: id }, context, signal))
    if (Entity.Id !== id) throw new GatewayError('ContractMismatch')
    checkWarehouse(Entity, context)
    const { TaxId, Subtotal, TaxAmount, Total, ...summary } = Entity
    let lines: OrderLineView[] = Lines.map(line => ({ ...line, productFacts: null }))
    if (summary.State === 1 && TaxId === null && context?.Capabilities.CanUpdateSalesDraft &&
        context.Permissions.includes('MasterData:Read')) {
      lines = await addProductFacts(lines, context, signal)
    }
    return {
      summary, lines, taxId: TaxId, totals: { Subtotal, TaxAmount, Total }, hasOpenDeliveries: HasOpenDeliveries,
      unsupported: unsupportedFields(summary, lines, TaxId),
    }
  },
  async searchCustomers(query, signal, context) {
    return page(customerSchema, await boundPost('/Services/MasterData/Customer/List',
      lookupRequest(query, lookupFields), context, signal), query)
  },
  async searchProducts(query, signal, context) {
    const result = page(productSchema, await boundPost('/Services/MasterData/Product/List', {
      ...lookupRequest(query, [...lookupFields, 'BaseUnitMeasureId', 'BaseUnitMeasureName', 'UnitPriceText']),
      Criteria: [['Physical'], '=', true],
    }, context, signal), query)
    return { ...result, items: result.items.map(item => ({ ...item, Physical: true })) }
  },
  async saveDraft(input, context) {
    if (!context) throw new GatewayError('NotLoggedIn')
    const parsed = draftSaveSchema.safeParse(input)
    if (!parsed.success) throw new GatewayError('ValidationError')
    const body = parsed.data
    const payload = await json(salesPath + (body.Id ? '/Update' : '/Create'),
      AbortSignal.timeout(30_000), context.UserId, body, 'draft')
    const ack = saveAckSchema.safeParse(payload)
    const revision = body.Revision ? BigInt(body.Revision) + 1n : 1n
    if (!ack.success || (body.Id && body.Id !== ack.data.Id) || BigInt(ack.data.Revision) !== revision) {
      throw new GatewayError('OutcomeUnknown')
    }
    return ack.data
  },
  async actOnOrder(action, input, context) {
    const request = orderActionRequest.safeParse(input)
    if (!request.success) throw new GatewayError('ValidationError')
    const payload = await json(salesPath + '/' + action, AbortSignal.timeout(30_000), context.UserId, request.data, 'order-action')
    const ack = orderActionAck.safeParse(payload)
    if (!ack.success || ack.data.Id !== input.Id || ack.data.State !== orderActionRules[action].to ||
        BigInt(ack.data.Revision) !== BigInt(input.Revision) + 1n) {
      throw new GatewayError('OutcomeUnknown')
    }
    return ack.data
  },
}
