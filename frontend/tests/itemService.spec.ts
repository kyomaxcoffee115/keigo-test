// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest'

import { itemService } from '@/services/itemService'

describe('itemService mock data', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('migrates existing items without favorite or location fields', async () => {
    localStorage.setItem(
      'item-master.items.v1',
      JSON.stringify([
        { id: 99, name: '旧データ', price: 100, comment: '', createdAt: '2026-01-01T00:00:00Z' },
      ]),
    )

    const items = await itemService.getItems()

    expect(items[0]).toMatchObject({ id: 99, isFavorite: false, locationId: null })
  })

  it('unsets items when deleting a location with the unset action', async () => {
    const locations = await itemService.getLocations()
    const target = locations[0]
    expect(target).toBeDefined()
    if (!target) return

    const created = await itemService.createItem({
      name: '未設定化テスト',
      price: 100,
      comment: '',
      locationId: target.id,
    })
    await itemService.deleteLocation(target.id, { type: 'unset' })

    const updatedItem = (await itemService.getItems()).find((item) => item.id === created.id)
    expect(updatedItem?.locationId).toBeNull()
  })

  it('moves affected items when deleting a location with the move action', async () => {
    const locations = await itemService.getLocations()
    const source = locations[0]
    const destination = locations[1]
    expect(source).toBeDefined()
    expect(destination).toBeDefined()
    if (!source || !destination) return

    const created = await itemService.createItem({
      name: '移動テスト',
      price: 100,
      comment: '',
      locationId: source.id,
    })
    await itemService.deleteLocation(source.id, { type: 'move', targetLocationId: destination.id })

    const updatedItem = (await itemService.getItems()).find((item) => item.id === created.id)
    expect(updatedItem?.locationId).toBe(destination.id)
  })
})
