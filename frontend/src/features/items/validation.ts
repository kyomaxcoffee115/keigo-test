export interface ItemFormValues {
  name: string
  price: string
  comment: string
}

export type ItemFormErrors = Partial<Record<keyof ItemFormValues, string>>

export const validateItemForm = (values: ItemFormValues): ItemFormErrors => {
  const errors: ItemFormErrors = {}
  const trimmedName = values.name.trim()

  if (!trimmedName) {
    errors.name = '品目名を入力してください'
  } else if (trimmedName.length > 100) {
    errors.name = '品目名は100文字以内で入力してください'
  }

  if (values.price.trim() === '') {
    errors.price = '金額を入力してください'
  } else {
    const price = Number(values.price)
    if (!Number.isInteger(price) || price < 0) {
      errors.price = '金額は0以上の整数で入力してください'
    } else if (!Number.isSafeInteger(price)) {
      errors.price = '金額が大きすぎます'
    }
  }

  if (values.comment.length > 500) {
    errors.comment = 'コメントは500文字以内で入力してください'
  }

  return errors
}
