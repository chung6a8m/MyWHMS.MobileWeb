import { z } from 'zod'
import {
  calendarDate, decimalText, draftLineSchema, entityId, int64Schema,
  mobileBootstrapSchema, unsupportedFields,
} from './contracts'
import type { MobileBootstrapV1, OrderSummary, Search } from './contracts'
import { GatewayError } from './errors'
import type { ErrorCode } from './errors'
import type { MobileGateway } from './gateway'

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
  ['AuthenticationError', 'LoginRejected'],
  ['InactivatedAccount', 'LoginRejected'],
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

async function json(path: string, signal?: AbortSignal, expectedAccount?: string, body?: object) {
  const headers = new Headers({ Accept: 'application/json' })
  if (expectedAccount) headers.set('X-MyWHMS-Account', expectedAccount)
  if (body) {
    headers.set('Content-Type', 'application/json')
    headers.set('X-CSRF-TOKEN', csrfToken())
  }
  let response: Response
  try {
    response = await fetch(path, {
      method: body ? 'POST' : 'GET', headers, signal,
      credentials: 'same-origin', cache: 'no-store', redirect: 'manual',
      body: body && JSON.stringify(body),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new GatewayError('ReadUnavailable')
  }

  const login = path === '/Account/Login'
  if (response.status === 429) throw new GatewayError('RateLimited')
  if (response.status >= 500) throw new GatewayError('ReadUnavailable')
  const contentType = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/json') {
    throw new GatewayError(login && response.status === 400 ? 'AntiforgeryRejected' : 'ContractMismatch')
  }
  let payload: unknown
  try {
    payload = await response.json()
  } catch (error) {
    if (signal?.aborted) throw error
    throw new GatewayError('ContractMismatch')
  }
  const { Error: serviceError } = decode(errorEnvelope, payload)
  if (response.status === 401 && response.headers.get('X-MyWHMS-Session-Error') === 'AccountInactive') {
    throw new GatewayError('AccountInactive')
  }
  if (serviceError) throw new GatewayError(wireErrors.get(serviceError.Code) ?? (login ? 'LoginRejected' : 'ValidationError'))
  if (!response.ok) throw new GatewayError('ContractMismatch')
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
    const lines = Lines.map(line => ({ ...line, productFacts: null }))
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
  async saveDraft() {
    throw new GatewayError('WriteDisabled')
  },
}
