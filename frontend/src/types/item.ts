export interface Item {
  id: number
  name: string
  price: number
  comment: string
  createdAt: string
  isFavorite: boolean
  locationId: number | null
}

export interface CreateItemInput {
  name: string
  price: number
  comment: string
  locationId: number | null
}

export interface ItemApiResponse {
  id: number
  name: string
  price: number
  comment: string | null
  created_at?: string
  createdAt?: string
  is_favorite?: boolean
  isFavorite?: boolean
  location_id?: number | null
  locationId?: number | null
}

export interface Location {
  id: number
  name: string
  genre: LocationGenre
  icon: LocationIcon
  createdAt: string
}

export type LocationGenre = 'office' | 'warehouse' | 'shelf' | 'store' | 'other'
export type LocationIcon = 'office' | 'box' | 'shelf' | 'store' | 'pin'

export interface LocationInput {
  name: string
  genre: LocationGenre
  icon: LocationIcon
}

export interface LocationApiResponse {
  id: number
  name: string
  genre?: LocationGenre
  icon?: LocationIcon
  created_at?: string
  createdAt?: string
}

export type LocationDeleteAction = { type: 'unset' } | { type: 'move'; targetLocationId: number }
