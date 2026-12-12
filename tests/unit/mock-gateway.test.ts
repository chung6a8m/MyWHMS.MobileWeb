import { describe, expect, it } from 'vitest'
import { createMockGateway } from '../../src/mocks/gateway'
import type { DraftSaveInput } from '../../src/shared/api/contracts'

const input: DraftSaveInput = {
  WarehouseId: 1, CustomerId: 1, OrderDate: '2026-12-12', TaxId: null,
  Lines: [{ LineId: '9007199254740993', ProductId: 1, UnitMeasureId: 1, Quantity: '9999999999999.999999', UnitPrice: '0' }],
}

describe('mock gateway', () => {
  it('copies data, saves exact decimals, and rejects stale revisions', async () => {
    const { gateway } = createMockGateway(0)
    const ack = await gateway.saveDraft(input)
    expect(ack).toMatchObject({ Revision: '1', State: 1 })
    const found = await gateway.retrieveOrder(ack.Id)
    expect(found.lines[0]).toMatchObject(input.Lines[0])
    expect(found.totals.Total).toBeNull()
    found.lines[0].Quantity = '0'
    expect((await gateway.retrieveOrder(ack.Id)).lines[0].Quantity).toBe(input.Lines[0].Quantity)
    const upd = await gateway.saveDraft({ ...input, Id: ack.Id, Revision: ack.Revision })
    expect(upd.Revision).toBe('2')
    await expect(gateway.saveDraft({ ...input, Id: ack.Id, Revision: ack.Revision })).rejects.toMatchObject({
      code: 'SalesOrderRevisionConflict',
    })
  })

  it('protects unsupported saved documents and the warehouse scope of both accounts', async () => {
    const { gateway, scenario } = createMockGateway(0)
    const view = await gateway.retrieveOrder('9007199254740994')
    expect(view.unsupported).toEqual(['tax', 'unit', 'product', 'metadata'])
    await expect(gateway.saveDraft({ ...input, Id: view.summary.Id, Revision: view.summary.Revision }))
      .rejects.toMatchObject({ code: 'AccessRevoked' })
    scenario.switchAccount()
    const list = await gateway.listOrders({ text: '', skip: 0, take: 20 })
    expect(list.items.map(item => item.WarehouseId)).toEqual([2])
    await expect(gateway.retrieveOrder('9007199254740993')).rejects.toMatchObject({ code: 'WarehouseScopeDenied' })
    await expect(gateway.saveDraft(input)).rejects.toMatchObject({ code: 'AccessRevoked' })
  })
})
