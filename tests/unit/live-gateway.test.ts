import { afterEach, describe, expect, it, vi } from 'vitest'
import { mobileLoginUrl } from '../../src/features/session/login-url'
import type { MobileBootstrapV1 } from '../../src/shared/api/contracts'
import { liveGateway } from '../../src/shared/api/live-gateway'

const context = {
  SchemaVersion: 1, ApiContractVersion: 'mobile-v1', UserId: '42', Username: 'tester',
  DisplayName: 'Test account', Permissions: ['Warehouse:View', 'MasterData:Read'],
  Capabilities: { CanReadSalesDrafts: true, CanCreateSalesDraft: true, CanUpdateSalesDraft: true },
  Warehouses: [{ Id: 7, Name: 'Test warehouse' }],
  IssuedUtc: '2026-12-12T08:00:00.1234567+00:00', ExpiresUtc: '2026-12-12T08:30:00+00:00',
} satisfies MobileBootstrapV1
const search = { text: 'paper', skip: 6, take: 6 }
const order = {
  Id: '9007199254740993', Revision: '9223372036854775807', State: 1, Number: 'SO-001',
  WarehouseId: 7, WarehouseName: 'Test warehouse', CustomerId: 3, CustomerName: 'Test customer',
  OrderDate: '2026-12-12T00:00:00.000',
}
const data = (body: unknown, status = 200, headers?: HeadersInit) => Response.json(body, { status, headers })
const draft = {
  WarehouseId: 7, CustomerId: 3, OrderDate: '2026-12-12', TaxId: null,
  Lines: [{ LineId: '9007199254740997', ProductId: 8, UnitMeasureId: 1, Quantity: '0.125000', UnitPrice: '9999999999999.999999' }],
}

function stub(response: Response) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'CSRF-TOKEN=; Max-Age=0; Path=/'
})

describe('mobile-v1 live transport (MyWHMS a4e97dcf contract fixtures)', () => {
  it('checks bootstrap compatibility, sends the exact account and allows .NET UTC offsets', async () => {
    const fetch = stub(data(context))
    await expect(liveGateway.bootstrap(undefined, '42')).resolves.toEqual(context)
    expect(fetch).toHaveBeenCalledWith('/Services/Mobile/V1/Bootstrap', expect.objectContaining({
      method: 'GET', redirect: 'manual', cache: 'no-store', credentials: 'same-origin',
      headers: new Headers({ Accept: 'application/json', 'X-MyWHMS-Account': '42' }),
    }))
    fetch.mockResolvedValueOnce(data({ ...context, SchemaVersion: 2 }))
    await expect(liveGateway.bootstrap()).rejects.toMatchObject({ code: 'ContractMismatch' })
    fetch.mockResolvedValueOnce(new Response('<html>login</html>', { headers: { 'Content-Type': 'text/html' } }))
    await expect(liveGateway.bootstrap()).rejects.toMatchObject({ code: 'ContractMismatch' })
  })

  it.each([
    [401, 'NotLoggedIn', undefined, 'NotLoggedIn'],
    [401, 'NotLoggedIn', 'AccountInactive', 'AccountInactive'],
    [409, 'AccountChanged', undefined, 'AccountChanged'],
    [400, 'AccessDenied', undefined, 'AccessRevoked'],
    [400, 'AntiforgeryRejected', undefined, 'AntiforgeryRejected'],
  ] as const)('classifies HTTP %s / %s / %s', async (status, code, header, expected) => {
    stub(data({ Error: { Code: code, Message: 'Do not expose raw messages' } }, status,
      header ? { 'X-MyWHMS-Session-Error': header } : undefined))
    await expect(liveGateway.bootstrap()).rejects.toMatchObject({ code: expected })
  })

  it('uses the qualified lookup projection, pagination and the current token on each POST', async () => {
    const product = {
      Id: 8, Number: 'P-1', Name: 'Paper', BaseUnitMeasureId: 1,
      BaseUnitMeasureName: 'Each', UnitPriceText: '9999999999999.999999',
    }
    const fetch = stub(data({ Entities: [product], TotalCount: 8 }))
    await expect(liveGateway.searchProducts(search, undefined, context))
      .rejects.toMatchObject({ code: 'AntiforgeryRejected' })
    expect(fetch).not.toHaveBeenCalled()
    document.cookie = 'CSRF-TOKEN=current; Path=/'
    await expect(liveGateway.searchProducts(search, undefined, context)).resolves.toEqual({
      items: [{ ...product, Physical: true }], total: 8, skip: 6, take: 6,
    })
    const [path, init] = fetch.mock.calls[0]
    expect(path).toBe('/Services/MasterData/Product/List')
    expect(new Headers(init?.headers).get('X-CSRF-TOKEN')).toBe('current')
    expect(new Headers(init?.headers).get('X-MyWHMS-Account')).toBe('42')
    expect(JSON.parse(String(init?.body))).toEqual({
      ContainsText: 'paper', Sort: ['Name', 'Id'], Skip: 6, Take: 6, ColumnSelection: 3,
      IncludeColumns: ['Id', 'Number', 'Name', 'BaseUnitMeasureId', 'BaseUnitMeasureName', 'UnitPriceText'],
      Criteria: [['Physical'], '=', true],
    })
    document.cookie = 'CSRF-TOKEN=rotated; Path=/'
    fetch.mockResolvedValueOnce(data({ Entities: [], TotalCount: 0 }))
    await liveGateway.searchCustomers(search, undefined, context)
    expect(new Headers(fetch.mock.calls[1][1]?.headers).get('X-CSRF-TOKEN')).toBe('rotated')
  })

  it('preserves long document values, dates, decimals and absent totals and rejects a response outside warehouse scope', async () => {
    document.cookie = 'CSRF-TOKEN=current; Path=/'
    const line = {
      LineId: '9007199254740997', ProductId: 8, ProductName: 'Paper', UnitMeasureId: 1, UnitName: 'Each',
      Quantity: '0.125000', UnitPrice: '9999999999999.999999',
    }
    const payload = { Entity: order, Lines: [line], HasOpenDeliveries: false }
    const fetch = stub(data(payload))
    fetch.mockResolvedValueOnce(data(payload)).mockResolvedValueOnce(data({
      Entities: [{ Id: 8, Physical: true, BaseUnitMeasureId: 1 }], TotalCount: 1,
    }))
    await expect(liveGateway.retrieveOrder(order.Id, undefined, context)).resolves.toMatchObject({
      summary: { ...order, OrderDate: '2026-12-12' }, lines: [line], taxId: null,
      totals: { Subtotal: null, TaxAmount: null, Total: null }, unsupported: [],
    })
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ Id: order.Id })
    fetch.mockResolvedValueOnce(data({ ...payload, Entity: { ...order, WarehouseId: 99 } }))
    await expect(liveGateway.retrieveOrder(order.Id, undefined, context)).rejects.toMatchObject({ code: 'WarehouseScopeDenied' })
    fetch.mockResolvedValueOnce(data({ ...payload, Entity: { ...order, Id: 9007199254740992 } }))
    await expect(liveGateway.retrieveOrder(order.Id, undefined, context)).rejects.toMatchObject({ code: 'ContractMismatch' })
  })

  it('restricts native login return URLs to the mobile base', () => {
    expect(mobileLoginUrl('/m/sales/orders/9007199254740993?lang=vi'))
      .toBe('/Account/Login?returnUrl=%2Fm%2Fsales%2Forders%2F9007199254740993%3Flang%3Dvi')
    for (const path of ['//outside.example/m/', '/m/../Account', 'https://outside.example/m/']) {
      expect(mobileLoginUrl(path)).toBe('/Account/Login?returnUrl=%2Fm%2F')
    }
  })

  it('uses flat Create and Update DTOs with bound headers and exact string revisions', async () => {
    document.cookie = 'CSRF-TOKEN=current; Path=/'
    const fetch = stub(data({ Id: order.Id, Revision: '1', State: 1 }))
    await expect(liveGateway.saveDraft(draft, context)).resolves.toMatchObject({ Id: order.Id, Revision: '1' })
    const update = { ...draft, Id: order.Id, Revision: '9007199254740995' }
    fetch.mockResolvedValueOnce(data({ Id: order.Id, Revision: '9007199254740996', State: 1 }))
    await expect(liveGateway.saveDraft(update, context)).resolves.toMatchObject({ Revision: '9007199254740996' })
    for (const [index, action, body] of [[0, 'Create', draft], [1, 'Update', update]] as const) {
      const [path, init] = fetch.mock.calls[index]
      expect(path).toBe('/Services/Sales/SalesOrder/' + action)
      expect(JSON.parse(String(init?.body))).toEqual(body)
      expect(new Headers(init?.headers).get('X-MyWHMS-Account')).toBe('42')
      expect(new Headers(init?.headers).get('X-CSRF-TOKEN')).toBe('current')
    }
  })

  it.each([
    [() => data({ Error: { Code: 'SalesOrderRevisionConflict' } }, 400), 'SalesOrderRevisionConflict'],
    [() => data({ Error: { Code: 'InvalidSalesOrder' } }, 400), 'ValidationError'],
    [() => data({ Error: { Code: 'AntiforgeryRejected' } }, 400), 'AntiforgeryRejected'],
    [() => data({ Error: { Code: 'InternalError' } }, 400), 'OutcomeUnknown'],
    [() => data({ Error: { Code: 'InvalidSalesOrder' } }, 502), 'OutcomeUnknown'],
    [() => new Response('<html>login</html>'), 'OutcomeUnknown'],
    [() => data({ Id: order.Id, State: 1 }), 'OutcomeUnknown'],
    [() => data({ Id: order.Id, Revision: '2', State: 1 }), 'OutcomeUnknown'],
  ] as const)('classifies save responses conservatively (%#)', async (response, code) => {
    document.cookie = 'CSRF-TOKEN=current; Path=/'
    const fetch = stub(response())
    await expect(liveGateway.saveDraft(draft, context)).rejects.toMatchObject({ code })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([['Confirm', 2], ['Cancel', 4], ['Close', 3]] as const)('binds %s to its exact revision and expected state', async (action, State) => {
    document.cookie = 'CSRF-TOKEN=lifecycle; Path=/'
    const body = { Id: order.Id, Revision: '9007199254740995' }
    const ack = { ...body, Revision: '9007199254740996', State }
    const fetch = stub(data(ack))
    await expect(liveGateway.actOnOrder!(action, body, context)).resolves.toEqual(ack)
    const [path, init] = fetch.mock.calls[0]
    expect(path).toBe('/Services/Sales/SalesOrder/' + action)
    expect(JSON.parse(String(init?.body))).toEqual(body)
    expect(new Headers(init?.headers).get('X-MyWHMS-Account')).toBe('42')
    expect(new Headers(init?.headers).get('X-CSRF-TOKEN')).toBe('lifecycle')
    for (const wrong of [{ State: 1 }, { Revision: body.Revision }, { Id: '999' }]) {
      fetch.mockResolvedValueOnce(data({ ...ack, ...wrong }))
      await expect(liveGateway.actOnOrder!(action, body, context)).rejects.toMatchObject({ code: 'OutcomeUnknown' })
    }
  })

  it.each([
    ['Confirm', 'ProductNotPhysical', 'ProductNotPhysical'],
    ['Confirm', 'SalesAmountOverflow', 'SalesAmountOverflow'],
    ['Confirm', 'InsufficientAvailableStock', 'InsufficientAvailableStock'],
    ['Close', 'SalesOrderPendingDeliveries', 'SalesOrderPendingDeliveries'],
    ['Cancel', 'InventoryBusy', 'InventoryBusy'],
    ['Confirm', 'UnknownProductUnit', 'ValidationError'],
    ['Confirm', 'InvalidInputQuantity', 'ValidationError'],
    ['Confirm', 'InvalidConversionFactor', 'ValidationError'],
    ['Confirm', 'BaseQuantityOverflow', 'ValidationError'],
    ['Confirm', 'InexactBaseQuantity', 'ValidationError'],
    ['Confirm', 'InvalidReservation', 'ValidationError'],
    ['Confirm', 'InventoryBaseUnitMismatch', 'ValidationError'],
    ['Close', 'InventoryReservationNotFound', 'ValidationError'],
    ['Cancel', 'InventoryReservationConflict', 'ValidationError'],
    ['Confirm', 'InvalidSalesOrder', 'ValidationError'],
    ['Cancel', 'InvalidRequest', 'ValidationError'],
  ] as const)('treats %s HTTP 400 %s as a definite rejection', async (action, code, expected) => {
    document.cookie = 'CSRF-TOKEN=lifecycle; Path=/'
    const fetch = stub(data({ Error: { Code: code } }, 400))
    await expect(liveGateway.actOnOrder!(action, { Id: order.Id, Revision: '5' }, context)).rejects.toMatchObject({ code: expected })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([[400, 'UnmappedBusinessError'], [502, 'ProductNotPhysical']] as const)(
    'keeps an ambiguous HTTP %s %s outcome unknown', async (status, Code) => {
      document.cookie = 'CSRF-TOKEN=lifecycle; Path=/'
      const fetch = stub(data({ Error: { Code } }, status))
      await expect(liveGateway.actOnOrder!('Confirm', { Id: order.Id, Revision: '5' }, context))
        .rejects.toMatchObject({ code: 'OutcomeUnknown' })
      expect(fetch).toHaveBeenCalledTimes(1)
    },
  )
})
