import { describe, expect, it } from 'vitest'

import { sortItems } from '@/features/items/itemList'
import type { Item, Location } from '@/types/item'

const locations: Location[] = [
  { id: 1, name: 'オフィス', genre: 'office', icon: 'office', createdAt: '2026-01-01T00:00:00Z' },
  { id: 2, name: '倉庫', genre: 'warehouse', icon: 'box', createdAt: '2026-01-01T00:00:00Z' },
]

const items: Item[] = [
  {
    id: 1,
    name: 'マウス',
    price: 2500,
    comment: '',
    createdAt: '2026-03-01T00:00:00Z',
    isFavorite: false,
    locationId: 2,
  },
  {
    id: 2,
    name: 'キーボード',
    price: 1800,
    comment: '',
    createdAt: '2026-02-01T00:00:00Z',
    isFavorite: false,
    locationId: null,
  },
  {
    id: 3,
    name: 'モニタ',
    price: 30000,
    comment: '',
    createdAt: '2026-01-01T00:00:00Z',
    isFavorite: true,
    locationId: 1,
  },
]

describe('sortItems', () => {
  it('sorts by ID in ascending order', () => {
    expect(sortItems([...items].reverse(), locations, 'id', 'asc').map((item) => item.id)).toEqual([
      1, 2, 3,
    ])
  })

  it('sorts by price in ascending order', () => {
    expect(sortItems(items, locations, 'price', 'asc').map((item) => item.id)).toEqual([2, 1, 3])
  })

  it('sorts by registration date in descending order', () => {
    expect(sortItems(items, locations, 'createdAt', 'desc').map((item) => item.id)).toEqual([
      1, 2, 3,
    ])
  })

  it('sorts by a Japanese location name', () => {
    expect(sortItems(items, locations, 'location', 'asc').map((item) => item.id)).toEqual([3, 1, 2])
  })
})
