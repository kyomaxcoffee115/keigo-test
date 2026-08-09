export interface Item {
  id: number
  name: string
  price: number
  comment: string
  createdAt: string
}

export interface CreateItemInput {
  name: string
  price: number
  comment: string
}

export interface ItemApiResponse {
  id: number
  name: string
  price: number
  comment: string | null
  created_at?: string
  createdAt?: string
}
