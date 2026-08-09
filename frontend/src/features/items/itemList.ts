import type { Item, Location } from '@/types/item'

export type SortKey = 'id' | 'createdAt' | 'name' | 'price' | 'location'
export type SortDirection = 'asc' | 'desc'

export const sortItems = (
  items: Item[],
  locations: Location[],
  sortKey: SortKey,
  sortDirection: SortDirection,
): Item[] => {
  const locationNames = new Map(locations.map((location) => [location.id, location.name]))
  const direction = sortDirection === 'asc' ? 1 : -1
  const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' })

  return [...items].sort((first, second) => {
    let comparison = 0
    if (sortKey === 'id') comparison = first.id - second.id
    if (sortKey === 'name') comparison = collator.compare(first.name, second.name)
    if (sortKey === 'price') comparison = first.price - second.price
    if (sortKey === 'createdAt') comparison = first.createdAt.localeCompare(second.createdAt)
    if (sortKey === 'location') {
      comparison = collator.compare(
        first.locationId === null ? '未設定' : (locationNames.get(first.locationId) ?? '未設定'),
        second.locationId === null ? '未設定' : (locationNames.get(second.locationId) ?? '未設定'),
      )
    }
    return comparison === 0 ? first.id - second.id : comparison * direction
  })
}
