// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest'

import { readSortPreference, writeSortPreference } from '@/features/items/sortPreference'

describe('item sort preference', () => {
  beforeEach(() => localStorage.clear())

  it('stores and restores the sort key and direction', () => {
    writeSortPreference({ key: 'price', direction: 'desc' })
    expect(readSortPreference()).toEqual({ key: 'price', direction: 'desc' })
  })

  it('uses ID ascending when the cached value is invalid', () => {
    localStorage.setItem('item-master.item-list-sort.v1', '{"key":"unknown","direction":"up"}')
    expect(readSortPreference()).toEqual({ key: 'id', direction: 'asc' })
  })
})
