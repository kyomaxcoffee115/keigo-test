import { describe, expect, it } from 'vitest'

import { animalAvatars, isAnimalAvatarKey } from '@/features/users/avatars'

describe('animal avatars', () => {
  it('重複しない7種類の動物を表示する', () => {
    expect(animalAvatars).toHaveLength(7)
    expect(new Set(animalAvatars.map((avatar) => avatar.key)).size).toBe(7)
    expect(animalAvatars).toContainEqual(
      expect.objectContaining({ key: 'chicken', label: 'にわとり' }),
    )
  })

  it('APIから受け取ったアイコンキーを検証する', () => {
    expect(isAnimalAvatarKey('cat')).toBe(true)
    expect(isAnimalAvatarKey('chicken')).toBe(true)
    expect(isAnimalAvatarKey('dragon')).toBe(false)
  })
})
