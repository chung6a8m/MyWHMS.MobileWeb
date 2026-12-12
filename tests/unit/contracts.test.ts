import { describe, expect, it } from 'vitest'
import { draftSaveSchema, saveAckSchema } from '../../src/shared/api/contracts'
import { nextLineId, normalizeDecimalInput } from '../../src/shared/api/decimal-input'

const input = {
  WarehouseId: 1, CustomerId: 2, OrderDate: '2026-12-12', TaxId: null,
  Lines: [{ LineId: '9007199254740993', ProductId: 3, UnitMeasureId: 4, Quantity: '1.25', UnitPrice: '0' }],
}

describe('draft wire values', () => {
  it('normalizes only unambiguous decimals without losing precision', () => {
    expect(normalizeDecimalInput('9999999999999.999999')).toBe('9999999999999.999999')
    expect(normalizeDecimalInput('1,25')).toBe('1.25')
    for (const value of ['1,', '1.234,56', '1e3', '1.0000001', '-1', '1 000', '10000000000000']) {
      expect(normalizeDecimalInput(value)).toBeNull()
    }
  })

  it('round-trips strings and rejects an invalid save or acknowledgement', () => {
    const result = draftSaveSchema.parse(JSON.parse(JSON.stringify(input)))
    expect(result).toEqual(input)
    expect(nextLineId(['9007199254740993'])).toBe('9007199254740994')
    expect(() => nextLineId(['9223372036854775807'])).toThrow(RangeError)
    expect(draftSaveSchema.safeParse({ ...input, Id: '9223372036854775808', Revision: '1' }).success).toBe(false)
    expect(draftSaveSchema.safeParse({ ...input, Id: '123' }).success).toBe(false)
    expect(draftSaveSchema.safeParse({ ...input, Revision: '1' }).success).toBe(false)
    expect(draftSaveSchema.safeParse({ ...input, Id: '9223372036854775807', Revision: '1' }).success).toBe(true)
    expect(draftSaveSchema.safeParse({ ...input, Notes: '' }).success).toBe(false)
    expect(draftSaveSchema.safeParse({ ...input, Lines: [{ ...input.Lines[0], Quantity: '0' }] }).success).toBe(false)
    expect(draftSaveSchema.safeParse({ ...input, OrderDate: '2026-02-30' }).success).toBe(false)
    expect(saveAckSchema.safeParse({ Id: '1', State: 1 }).success).toBe(false)
  })
})
