import type { LocationGenre, LocationIcon } from '@/types/item'

export const locationGenreOptions: Array<{ value: LocationGenre; label: string }> = [
  { value: 'office', label: 'オフィス・執務室' },
  { value: 'warehouse', label: '倉庫' },
  { value: 'shelf', label: '棚・収納' },
  { value: 'store', label: '店舗・施設' },
  { value: 'other', label: 'その他' },
]

export const locationIconOptions: Array<{ value: LocationIcon; label: string; symbol: string }> = [
  { value: 'office', label: 'ビル', symbol: '🏢' },
  { value: 'box', label: '荷物', symbol: '📦' },
  { value: 'shelf', label: '収納', symbol: '🗄️' },
  { value: 'store', label: '店舗', symbol: '🏬' },
  { value: 'pin', label: '場所', symbol: '📍' },
]

export const getLocationGenreLabel = (genre: LocationGenre) =>
  locationGenreOptions.find((option) => option.value === genre)?.label ?? 'その他'

export const getLocationIcon = (icon: LocationIcon) =>
  locationIconOptions.find((option) => option.value === icon)?.symbol ?? '📍'
