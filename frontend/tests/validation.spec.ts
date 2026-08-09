import { describe, expect, it } from 'vitest'

import { validateItemForm } from '@/features/items/validation'

describe('validateItemForm', () => {
  it('accepts valid values', () => {
    expect(
      validateItemForm({ name: 'ワイヤレスマウス', price: '2500', comment: 'USB対応' }),
    ).toEqual({})
  })

  it('requires a non-blank name', () => {
    expect(validateItemForm({ name: '   ', price: '0', comment: '' }).name).toBe(
      '品目名を入力してください',
    )
  })

  it('rejects a negative or decimal price', () => {
    expect(validateItemForm({ name: '品目', price: '-1', comment: '' }).price).toBeDefined()
    expect(validateItemForm({ name: '品目', price: '1.5', comment: '' }).price).toBeDefined()
  })

  it('enforces the text length limits', () => {
    expect(validateItemForm({ name: 'あ'.repeat(101), price: '0', comment: '' }).name).toBeDefined()
    expect(
      validateItemForm({ name: '品目', price: '0', comment: 'あ'.repeat(501) }).comment,
    ).toBeDefined()
  })
})
