const priceFormatter = new Intl.NumberFormat('ja-JP', {
  style: 'currency',
  currency: 'JPY',
  maximumFractionDigits: 0,
})

const dateFormatter = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

export const formatPrice = (price: number): string => priceFormatter.format(price)

export const formatDate = (date: string): string => {
  const parsedDate = new Date(date)
  return Number.isNaN(parsedDate.getTime()) ? '—' : dateFormatter.format(parsedDate)
}
