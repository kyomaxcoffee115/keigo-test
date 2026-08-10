export const animalAvatars = [
  { key: 'cat', label: 'ねこ', column: 0, row: 0 },
  { key: 'dog', label: 'いぬ', column: 1, row: 0 },
  { key: 'rabbit', label: 'うさぎ', column: 2, row: 0 },
  { key: 'fox', label: 'きつね', column: 0, row: 1 },
  { key: 'bear', label: 'くま', column: 1, row: 1 },
  { key: 'penguin', label: 'ペンギン', column: 2, row: 1 },
  { key: 'chicken', label: 'にわとり', column: 0, row: 0 },
] as const

export type AnimalAvatarKey = (typeof animalAvatars)[number]['key']

export const isAnimalAvatarKey = (value: string): value is AnimalAvatarKey =>
  animalAvatars.some((avatar) => avatar.key === value)
