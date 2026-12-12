import { expect, it } from 'vitest'
import { blankDraft, createPayload } from '../../src/features/sales/draft-form'
import { orders } from '../../src/mocks/fixtures'

it('uses Retrieve labels and excludes client metadata from the flat save payload', () => {
  const order = orders[0]
  const form = blankDraft(order)
  expect(form.lines[1].ProductName).toBe('Bột cacao nguyên chất')
  expect(form.lines[1].UnitName).toBe('Gói')
  form.lines = [form.lines[1]]
  form.lines[0].Quantity = '1,'
  expect(createPayload(form, { Id: order.summary.Id, Revision: '1' })).toBeNull()
  expect(form.lines[0].Quantity).toBe('1,')
  form.lines[0].Quantity = '1,25'
  expect(createPayload(form, { Id: order.summary.Id, Revision: '1' })?.Lines).toEqual([
    { LineId: '9007199254740994', ProductId: 7, UnitMeasureId: 3, Quantity: '1.25', UnitPrice: '142000.000001' },
  ])
})
