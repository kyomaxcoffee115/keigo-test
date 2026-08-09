import { sampleItems } from '@/data/sampleItems'
import type { CreateItemInput, Item, ItemApiResponse } from '@/types/item'

const STORAGE_KEY = 'item-master.items.v1'
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const API_MODE = import.meta.env.VITE_API_MODE ?? 'mock'
const MOCK_DELAY_MS = 350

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
    return parsed as Item[]
  } catch {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sampleItems))
    return structuredClone(sampleItems)
  }
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  let response: Response

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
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
    throw new ItemServiceError(
      response.status >= 500
        ? 'サーバーでエラーが発生しました。時間をおいて再度お試しください。'
        : 'リクエストを処理できませんでした。入力内容をご確認ください。',
    )
  }

  return (await response.json()) as T
}

const getItems = async (): Promise<Item[]> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS)
    return readStoredItems().sort((a, b) => b.id - a.id)
  }

  const response = await request<ItemApiResponse[]>('/api/items')
  return response.map(mapApiItem).sort((a, b) => b.id - a.id)
}

const createItem = async (input: CreateItemInput): Promise<Item> => {
  if (API_MODE === 'mock') {
    await wait(MOCK_DELAY_MS)
    const items = readStoredItems()
    const createdItem: Item = {
      ...input,
      id: items.reduce((largestId, item) => Math.max(largestId, item.id), 0) + 1,
      createdAt: new Date().toISOString(),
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

export const itemService = {
  getItems,
  createItem,
}
