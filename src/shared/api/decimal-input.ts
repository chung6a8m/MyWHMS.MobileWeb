const maxInt64 = '9223372036854775807'

export function isInt64(value: string): boolean {
  return /^[1-9]\d{0,18}$/.test(value) && (value.length < 19 || value <= maxInt64)
}

export function nextLineId(existing: readonly string[]): string {
  let highest = 0n
  for (const value of existing) {
    if (!isInt64(value)) throw new RangeError('Invalid Int64 ID')
    const id = BigInt(value)
    if (id > highest) highest = id
  }
  const next = String(highest + 1n)
  if (!isInt64(next)) throw new RangeError('Int64 ID limit reached')
  return next
}

export const decimalPattern = /^\d{1,13}(?:\.\d{1,6})?$/

export function normalizeDecimalInput(raw: string): string | null {
  const canonical = raw.trim().replace(',', '.')
  return decimalPattern.test(canonical) ? canonical : null
}
