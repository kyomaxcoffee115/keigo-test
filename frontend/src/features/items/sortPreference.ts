import type { SortDirection, SortKey } from '@/features/items/itemList'

const STORAGE_KEY = 'item-master.item-list-sort.v1'
const SORT_KEYS = new Set<SortKey>(['id', 'createdAt', 'name', 'price', 'location'])

export interface SortPreference {
  key: SortKey
  direction: SortDirection
}

const DEFAULT_PREFERENCE: SortPreference = { key: 'id', direction: 'asc' }

export const readSortPreference = (
  storage: Pick<Storage, 'getItem'> = localStorage,
): SortPreference => {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? '') as Partial<SortPreference>
    if (
      typeof parsed.key === 'string' &&
      SORT_KEYS.has(parsed.key as SortKey) &&
      (parsed.direction === 'asc' || parsed.direction === 'desc')
    ) {
      return { key: parsed.key as SortKey, direction: parsed.direction }
    }
  } catch {
    // 不正または旧形式の値は既定値へ戻す。
  }
  return DEFAULT_PREFERENCE
}

export const writeSortPreference = (
  preference: SortPreference,
  storage: Pick<Storage, 'setItem'> = localStorage,
) => {
  storage.setItem(STORAGE_KEY, JSON.stringify(preference))
}
