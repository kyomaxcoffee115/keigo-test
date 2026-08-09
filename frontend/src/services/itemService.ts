import { sampleItems } from '@/data/sampleItems'
import { sampleLocations } from '@/data/sampleLocations'
import { sortItems, type SortDirection, type SortKey } from '@/features/items/itemList'
import type {
  CreateItemInput,
  Item,
  ItemApiResponse,
  Location,
  LocationApiResponse,
  LocationDeleteAction,
  LocationInput,
} from '@/types/item'

const STORAGE_KEY = 'item-master.items.v1'
const LOCATIONS_STORAGE_KEY = 'item-master.locations.v1'
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const API_MODE = import.meta.env.MODE === 'test' ? 'mock' : (import.meta.env.VITE_API_MODE ?? 'api')
const MOCK_DELAY_MS = 350

export interface ItemQuery {
  sort?: SortKey
  order?: SortDirection
  locationId?: number | 'unset'
  favorite?: boolean
  search?: string
}

export interface ItemPage extends ItemQuery {
  items: Item[]
  total: number
  page: number
  pageSize: 10 | 30
  totalPages: number
}

class ItemServiceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ItemServiceError'
  }
}

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds))

const mapApiItem = (item: ItemApiResponse): Item => ({
  id: item.id,
  name: item.name,
  price: item.price,
  comment: item.comment ?? '',
  createdAt: item.createdAt ?? item.created_at ?? new Date().toISOString(),
  isFavorite: item.isFavorite ?? item.is_favorite ?? false,
  locationId: item.locationId ?? item.location_id ?? null,
})

const mapApiLocation = (location: LocationApiResponse): Location => ({
  id: location.id,
  name: location.name,
  genre: location.genre ?? 'other',
  icon: location.icon ?? 'pin',
  createdAt: location.createdAt ?? location.created_at ?? new Date().toISOString(),
})

const normalizeItem = (item: Partial<Item>): Item => ({
  id: item.id ?? 0,
  name: item.name ?? '',
  price: item.price ?? 0,
  comment: item.comment ?? '',
  createdAt: item.createdAt ?? new Date().toISOString(),
  isFavorite: item.isFavorite ?? false,
  locationId: item.locationId ?? null,
})

const readStoredItems = (): Item[] => {
  const stored = localStorage.getItem(STORAGE_KEY)

  if (!stored) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sampleItems))
    return structuredClone(sampleItems)
  }

  try {
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) throw new Error('Invalid mock data')
    const normalizedItems = parsed.map((item) => normalizeItem(item as Partial<Item>))
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedItems))
    return normalizedItems
  } catch {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sampleItems))
    return structuredClone(sampleItems)
  }
}

const readStoredLocations = (): Location[] => {
  const stored = localStorage.getItem(LOCATIONS_STORAGE_KEY)

  if (!stored) {
    localStorage.setItem(LOCATIONS_STORAGE_KEY, JSON.stringify(sampleLocations))
    return structuredClone(sampleLocations)
  }

  try {
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) throw new Error('Invalid mock locations')
    const locations = parsed.map((location) => mapApiLocation(location as LocationApiResponse))
    localStorage.setItem(LOCATIONS_STORAGE_KEY, JSON.stringify(locations))
    return locations
  } catch {
    localStorage.setItem(LOCATIONS_STORAGE_KEY, JSON.stringify(sampleLocations))
    return structuredClone(sampleLocations)
  }
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  let response: Response

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: 'include',
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch {
    throw new ItemServiceError('サーバーに接続できませんでした。時間をおいて再度お試しください。')
  }

  if (!response.ok) {
    let apiMessage = ''
    try {
      const body = (await response.json()) as { error?: unknown }
      if (typeof body.error === 'string') apiMessage = body.error
    } catch {
      // JSONでないエラーレスポンスには共通メッセージを使用する。
    }
    throw new ItemServiceError(
      apiMessage ||
        (response.status >= 500
          ? 'サーバーでエラーが発生しました。時間をおいて再度お試しください。'
          : 'リクエストを処理できませんでした。入力内容をご確認ください。'),
    )
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

const filterAndSortItems = (items: Item[], query: ItemQuery): Item[] => {
  const keyword = query.search?.trim().toLocaleLowerCase('ja') ?? ''
  const filteredItems = items.filter((item) => {
    const matchesLocation =
      query.locationId === 'unset'
        ? item.locationId === null
        : typeof query.locationId === 'number'
          ? item.locationId === query.locationId
          : true
    const matchesFavorite = !query.favorite || item.isFavorite
    const matchesKeyword =
      !keyword ||
      item.name.toLocaleLowerCase('ja').includes(keyword) ||
      item.comment.toLocaleLowerCase('ja').includes(keyword)
    return matchesLocation && matchesFavorite && matchesKeyword
  })
  return sortItems(filteredItems, readStoredLocations(), query.sort ?? 'id', query.order ?? 'asc')
}

const buildItemSearch = (query: ItemQuery): URLSearchParams => {
  const search = new URLSearchParams({ sort: query.sort ?? 'id', order: query.order ?? 'asc' })
  if (query.locationId !== undefined) search.set('locationId', String(query.locationId))
  if (query.favorite) search.set('favorite', 'true')
  if (query.search?.trim()) search.set('search', query.search.trim())
  return search
}

const getItems = async (query: ItemQuery = {}): Promise<Item[]> => {
  const sort = query.sort ?? 'id'
  const order = query.order ?? 'asc'

  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS)
    return filterAndSortItems(readStoredItems(), { ...query, sort, order })
  }

  const search = buildItemSearch({ ...query, sort, order })
  const response = await request<ItemApiResponse[]>(`/api/items?${search.toString()}`)
  return response.map(mapApiItem)
}

interface ItemPageApiResponse {
  items: ItemApiResponse[]
  total: number
  page: number
  page_size: 10 | 30
  total_pages: number
}

const getItemPage = async (
  query: ItemQuery & { page: number; pageSize: 10 | 30 },
): Promise<ItemPage> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS)
    const filteredItems = filterAndSortItems(readStoredItems(), query)
    const start = (query.page - 1) * query.pageSize
    return {
      ...query,
      items: filteredItems.slice(start, start + query.pageSize),
      total: filteredItems.length,
      totalPages: Math.max(1, Math.ceil(filteredItems.length / query.pageSize)),
    }
  }

  const search = buildItemSearch(query)
  search.set('page', String(query.page))
  search.set('pageSize', String(query.pageSize))
  const response = await request<ItemPageApiResponse>(`/api/items?${search.toString()}`)
  return {
    ...query,
    items: response.items.map(mapApiItem),
    total: response.total,
    page: response.page,
    pageSize: response.page_size,
    totalPages: response.total_pages,
  }
}

const createItem = async (input: CreateItemInput): Promise<Item> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS)
    const items = readStoredItems()
    const createdItem: Item = {
      ...input,
      id: items.reduce((largestId, item) => Math.max(largestId, item.id), 0) + 1,
      createdAt: new Date().toISOString(),
      isFavorite: false,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...items, createdItem]))
    return createdItem
  }

  const response = await request<ItemApiResponse>('/api/items', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return mapApiItem(response)
}

const updateStoredItem = (itemId: number, updates: Partial<Item>): Item => {
  const items = readStoredItems()
  const itemIndex = items.findIndex((item) => item.id === itemId)
  if (itemIndex === -1) throw new ItemServiceError('対象の品目が見つかりませんでした。')

  const currentItem = items[itemIndex]
  if (!currentItem) throw new ItemServiceError('対象の品目が見つかりませんでした。')
  const updatedItem = { ...currentItem, ...updates }
  items[itemIndex] = updatedItem
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  return updatedItem
}

const deleteItem = async (itemId: number): Promise<void> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS / 2)
    const items = readStoredItems()
    if (!items.some((item) => item.id === itemId)) {
      throw new ItemServiceError('対象の品目が見つかりませんでした。')
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.filter((item) => item.id !== itemId)))
    return
  }
  await request<void>(`/api/items/${itemId}`, { method: 'DELETE' })
}

const setFavorite = async (itemId: number, isFavorite: boolean): Promise<Item> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS / 2)
    return updateStoredItem(itemId, { isFavorite })
  }

  return mapApiItem(
    await request<ItemApiResponse>(`/api/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_favorite: isFavorite }),
    }),
  )
}

const updateLocation = async (itemId: number, locationId: number | null): Promise<Item> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS / 2)
    if (
      locationId !== null &&
      !readStoredLocations().some((location) => location.id === locationId)
    ) {
      throw new ItemServiceError('選択した場所が見つかりませんでした。')
    }
    return updateStoredItem(itemId, { locationId })
  }

  return mapApiItem(
    await request<ItemApiResponse>(`/api/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ location_id: locationId }),
    }),
  )
}

const getLocations = async (): Promise<Location[]> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS)
    return readStoredLocations().sort((a, b) => a.name.localeCompare(b.name, 'ja'))
  }

  return (await request<LocationApiResponse[]>('/api/locations'))
    .map(mapApiLocation)
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'))
}

const createLocation = async (input: LocationInput): Promise<Location> => {
  const normalizedName = input.name.trim()
  if (!normalizedName) throw new ItemServiceError('場所名を入力してください。')
  if (normalizedName.length > 50)
    throw new ItemServiceError('場所名は50文字以内で入力してください。')

  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS / 2)
    const locations = readStoredLocations()
    if (locations.some((location) => location.name === normalizedName)) {
      throw new ItemServiceError('同じ名前の場所がすでに登録されています。')
    }
    const location: Location = {
      id: locations.reduce((largestId, current) => Math.max(largestId, current.id), 0) + 1,
      name: normalizedName,
      genre: input.genre,
      icon: input.icon,
      createdAt: new Date().toISOString(),
    }
    localStorage.setItem(LOCATIONS_STORAGE_KEY, JSON.stringify([...locations, location]))
    return location
  }

  return mapApiLocation(
    await request<LocationApiResponse>('/api/locations', {
      method: 'POST',
      body: JSON.stringify({ ...input, name: normalizedName }),
    }),
  )
}

const updateLocationMaster = async (
  locationId: number,
  input: LocationInput,
): Promise<Location> => {
  const normalizedName = input.name.trim()
  if (!normalizedName) throw new ItemServiceError('場所名を入力してください。')
  if (normalizedName.length > 50)
    throw new ItemServiceError('場所名は50文字以内で入力してください。')

  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS / 2)
    const locations = readStoredLocations()
    const index = locations.findIndex((location) => location.id === locationId)
    if (index === -1) throw new ItemServiceError('対象の場所が見つかりませんでした。')
    if (
      locations.some((location) => location.id !== locationId && location.name === normalizedName)
    ) {
      throw new ItemServiceError('同じ名前の場所がすでに登録されています。')
    }
    const current = locations[index]
    if (!current) throw new ItemServiceError('対象の場所が見つかりませんでした。')
    const updated = { ...current, ...input, name: normalizedName }
    locations[index] = updated
    localStorage.setItem(LOCATIONS_STORAGE_KEY, JSON.stringify(locations))
    return updated
  }

  return mapApiLocation(
    await request<LocationApiResponse>(`/api/locations/${locationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...input, name: normalizedName }),
    }),
  )
}

const deleteLocation = async (
  locationId: number,
  action: LocationDeleteAction,
): Promise<number> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS / 2)
    const locations = readStoredLocations()
    if (!locations.some((location) => location.id === locationId)) {
      throw new ItemServiceError('対象の場所が見つかりませんでした。')
    }
    if (
      action.type === 'move' &&
      (action.targetLocationId === locationId ||
        !locations.some((location) => location.id === action.targetLocationId))
    ) {
      throw new ItemServiceError('移動先の場所を選択してください。')
    }

    const items = readStoredItems()
    const affectedItems = items.filter((item) => item.locationId === locationId)
    const nextLocationId = action.type === 'move' ? action.targetLocationId : null
    const updatedItems = items.map((item) =>
      item.locationId === locationId ? { ...item, locationId: nextLocationId } : item,
    )
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedItems))
    localStorage.setItem(
      LOCATIONS_STORAGE_KEY,
      JSON.stringify(locations.filter((location) => location.id !== locationId)),
    )
    return affectedItems.length
  }

  const response = await request<{ affected_item_count: number }>(`/api/locations/${locationId}`, {
    method: 'DELETE',
    body: JSON.stringify(
      action.type === 'move'
        ? { action: 'move', target_location_id: action.targetLocationId }
        : { action: 'unset' },
    ),
  })
  return response.affected_item_count
}

export const itemService = {
  getItems,
  getItemPage,
  createItem,
  deleteItem,
  setFavorite,
  updateLocation,
  getLocations,
  createLocation,
  updateLocationMaster,
  deleteLocation,
}
