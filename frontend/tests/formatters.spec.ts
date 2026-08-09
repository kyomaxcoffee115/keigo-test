import { describe, expect, it } from 'vitest'

import { formatDate, formatPrice } from '@/utils/formatters'

describe('formatters', () => {
  it('formats prices as Japanese yen', () => {
    expect(formatPrice(120000)).toContain('120,000')
  })

  it('returns a dash for an invalid date', () => {
    expect(formatDate('invalid')).toBe('—')
  })
})
