import { draftSaveSchema } from '../shared/api/contracts'
import type { DraftSaveInput, OrderDetails, Page, Search } from '../shared/api/contracts'
import { nextLineId } from '../shared/api/decimal-input'
import { GatewayError } from '../shared/api/errors'
import type { ErrorCode } from '../shared/api/errors'
import type { MobileGateway } from '../shared/api/gateway'
import { accounts, customers, orders, pendingTotals, products, warehouses } from './fixtures'

export type MockContext = 'ready' | 'expired' | 'forbidden' | 'inactive' | 'scopeDenied' | 'mismatch' | 'unavailable'
export type MockRead = 'normal' | 'loading' | 'error'
export type MockSave = 'normal' | 'unknown' | 'conflict' | 'invalid' | 'html' | 'csrf'
export interface MockScenario {
  switchAccount(): void
  setContext(value: MockContext): void
  setRead(value: MockRead): void
  setSave(value: MockSave): void
}

const contextErrors = {
  expired: 'NotLoggedIn', forbidden: 'AccessRevoked', inactive: 'AccountInactive',
  scopeDenied: 'WarehouseScopeDenied', unavailable: 'ReadUnavailable',
} as const satisfies Partial<Record<MockContext, ErrorCode>>

const searchable = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu, '').replaceAll('đ', 'd')

function page<T>(rows: T[], { skip, take }: Search): Page<T> {
  return structuredClone({ items: rows.slice(skip, skip + take), total: rows.length, skip, take })
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason)
  if (!ms) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel)
      resolve()
    }, ms)
    signal?.addEventListener('abort', cancel, { once: true })
  })
}

export function createMockGateway(latency = 140) {
  const documents = new Map(orders.map(order => [order.summary.Id, structuredClone(order)]))
  let account = 0
  let context: MockContext = 'ready'
  let read: MockRead = 'normal'
  let save: MockSave = 'normal'
  let counter = 0
  const scenario: MockScenario = {
    switchAccount() {
      account = 1 - account
      context = 'ready'
      read = 'normal'
      save = 'normal'
    },
    setContext(value) { context = value },
    setRead(value) { read = value },
    setSave(value) { save = value },
  }

  function authorization() {
    if (context !== 'ready' && context !== 'mismatch') throw new GatewayError(contextErrors[context])
    return accounts[account]
  }

  function warehouseById(id: number, scope: typeof warehouses) {
    const warehouse = scope.find(item => item.Id === id)
    if (!warehouse) throw new GatewayError('WarehouseScopeDenied')
    return warehouse
  }

  function documentById(id: string) {
    const order = documents.get(id)
    if (!order) throw new GatewayError('NotFound')
    return order
  }

  async function fetchRead<T>(signal: AbortSignal | undefined, get: () => T) {
    const identity = authorization()
    if (context === 'mismatch') throw new GatewayError('ContractMismatch')
    const result = get()
    const behavior = read
    await wait(behavior === 'loading' ? 4000 : latency, signal)
    if (identity !== authorization()) throw new GatewayError('AccountChanged')
    if (behavior === 'error') throw new GatewayError('ReadUnavailable')
    return result
  }

  function commit(input: DraftSaveInput, scope: typeof warehouses) {
    const warehouse = warehouseById(input.WarehouseId, scope)
    const previous = input.Id ? documentById(input.Id) : null
    if (previous) {
      warehouseById(previous.summary.WarehouseId, scope)
      if (previous.unsupported.length) throw new GatewayError('AccessRevoked')
      if (previous.summary.Revision !== input.Revision) throw new GatewayError('SalesOrderRevisionConflict')
    }
    const customer = customers.find(item => item.Id === input.CustomerId)
    if (!customer) throw new GatewayError('ValidationError')
    const lines = input.Lines.map(line => {
      const product = products.find(item => item.Id === line.ProductId)
      if (!product?.Physical || product.BaseUnitMeasureId !== line.UnitMeasureId) throw new GatewayError('ValidationError')
      return {
        ...line, ProductName: product.Name, UnitName: product.BaseUnitMeasureName,
        productFacts: { Physical: true, BaseUnitMeasureId: product.BaseUnitMeasureId },
      }
    })
    const id = input.Id ?? nextLineId([...documents.keys()])
    const revision = previous ? nextLineId([previous.summary.Revision]) : '1'
    const summary: OrderDetails['summary'] = {
      Id: id, Revision: revision, Number: previous?.summary.Number ?? ('BH-M' + ++counter),
      State: 1, WarehouseId: input.WarehouseId, WarehouseName: warehouse.Name,
      CustomerId: customer.Id, CustomerName: customer.Name, OrderDate: input.OrderDate,
    }
    documents.set(id, structuredClone({ summary, lines, taxId: null, totals: pendingTotals, unsupported: [] }))
    return { Id: id, Revision: revision, State: 1 } as const
  }

  const gateway: MobileGateway = {
    async bootstrap(signal) {
      await wait(latency, signal)
      const identity = structuredClone(authorization())
      if (context === 'mismatch') Object.assign(identity, { SchemaVersion: 2 })
      return identity
    },
    listOrders(query, signal) {
      return fetchRead(signal, () => {
        const scope = authorization().Warehouses
        if (query.warehouseId !== undefined) warehouseById(query.warehouseId, scope)
        const visible = [...documents.values()].reverse().map(order => order.summary).filter(item =>
          scope.some(warehouse => warehouse.Id === item.WarehouseId) &&
          (query.warehouseId === undefined || item.WarehouseId === query.warehouseId) &&
          searchable(item.Number + ' ' + item.CustomerName).includes(searchable(query.text.trim())))
        return page(visible, query)
      })
    },
    retrieveOrder(id, signal) {
      return fetchRead(signal, () => {
        const item = documentById(id)
        warehouseById(item.summary.WarehouseId, authorization().Warehouses)
        return structuredClone(item)
      })
    },
    searchCustomers(query, signal) {
      return fetchRead(signal, () => {
        if (!authorization().Permissions.includes('MasterData:Read')) throw new GatewayError('AccessRevoked')
        return page(customers.filter(item => searchable(item.Name).includes(searchable(query.text.trim()))), query)
      })
    },
    searchProducts(query, signal) {
      return fetchRead(signal, () => {
        if (!authorization().Permissions.includes('MasterData:Read')) throw new GatewayError('AccessRevoked')
        return page(products.filter(item => item.Physical && searchable(item.Name).includes(searchable(query.text.trim()))), query)
      })
    },
    async saveDraft(raw) {
      const identity = authorization()
      if (context === 'mismatch') throw new GatewayError('ContractMismatch')
      const parsed = draftSaveSchema.safeParse(raw)
      if (!parsed.success) throw new GatewayError('ValidationError')
      const input = parsed.data
      if (!identity.Capabilities[input.Id ? 'CanUpdateSalesDraft' : 'CanCreateSalesDraft']) throw new GatewayError('AccessRevoked')
      const behavior = save
      if (behavior === 'conflict') throw new GatewayError('SalesOrderRevisionConflict')
      if (behavior === 'invalid') throw new GatewayError('ValidationError')
      if (behavior === 'csrf') throw new GatewayError('AntiforgeryRejected')
      const ack = commit(input, identity.Warehouses)
      await wait(latency * 3)
      if (behavior === 'unknown' || behavior === 'html') throw new GatewayError('OutcomeUnknown')
      return ack
    },
  }
  return { gateway, scenario }
}
