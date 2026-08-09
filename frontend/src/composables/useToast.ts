import { readonly, ref } from 'vue'

export interface Toast {
  id: number
  message: string
  type: 'success' | 'error'
}

const toasts = ref<Toast[]>([])
let nextId = 1

const remove = (id: number) => {
  toasts.value = toasts.value.filter((toast) => toast.id !== id)
}

const show = (message: string, type: Toast['type']) => {
  const toast: Toast = { id: nextId++, message, type }
  toasts.value.push(toast)
  window.setTimeout(() => remove(toast.id), 5000)
}

export const useToast = () => ({
  toasts: readonly(toasts),
  success: (message: string) => show(message, 'success'),
  error: (message: string) => show(message, 'error'),
  remove,
})
