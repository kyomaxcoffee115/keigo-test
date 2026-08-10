import { reactive } from 'vue'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export type Role = 'admin' | 'operator' | 'viewer'
export interface CurrentUser {
  id: number
  user_id: string
  display_name: string
  role: Role
  status: string
  must_change_password: boolean
  avatar_key: string
}

export const authState = reactive<{ user: CurrentUser | null; loaded: boolean }>({
  user: null,
  loaded: false,
})

export class AuthError extends Error {}

const api = async <T>(path: string, init?: RequestInit): Promise<T> => {
  let response: Response
  try {
    const headers = new Headers(init?.headers)
    if (!headers.has('Accept')) headers.set('Accept', 'application/json')
    if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: 'include',
      ...init,
      headers,
    })
  } catch {
    throw new AuthError('サーバーに接続できませんでした。')
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    throw new AuthError(body.error ?? '処理に失敗しました。')
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T)
}

export const loadSession = async () => {
  if (import.meta.env.MODE === 'test') {
    authState.user = {
      id: 1,
      user_id: 'test',
      display_name: 'テスト利用者',
      role: 'admin',
      status: 'active',
      must_change_password: false,
      avatar_key: 'cat',
    }
    authState.loaded = true
    return authState.user
  }
  try {
    const response = await api<{ user: CurrentUser }>('/api/auth/me')
    authState.user = response.user
  } catch {
    authState.user = null
  } finally {
    authState.loaded = true
  }
  return authState.user
}

export const login = async (userId: string, password: string) => {
  const response = await api<{ user: CurrentUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, password }),
  })
  authState.user = response.user
  authState.loaded = true
  return response.user
}

export const signup = (userId: string, displayName: string, password: string) =>
  api<{ message: string }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, display_name: displayName, password }),
  })

export const logout = async () => {
  await api<void>('/api/auth/logout', { method: 'POST' })
  authState.user = null
}

export const changePassword = async (currentPassword: string, newPassword: string) => {
  await api('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  })
  await loadSession()
}

export const updateAvatar = async (avatarKey: string) => {
  const response = await api<{ user: CurrentUser }>('/api/auth/me/avatar', {
    method: 'PATCH',
    body: JSON.stringify({ avatar_key: avatarKey }),
  })
  authState.user = response.user
  return response.user
}

export const apiRequest = api
