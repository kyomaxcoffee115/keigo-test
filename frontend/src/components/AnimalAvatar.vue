<script setup lang="ts">
import avatarSprite from '@/assets/animal-avatars.png'
import chickenAvatar from '@/assets/chicken-avatar.png'
import { animalAvatars, isAnimalAvatarKey } from '@/features/users/avatars'

const props = withDefaults(
  defineProps<{
    avatarKey?: string
    size?: 'small' | 'medium' | 'large'
  }>(),
  { avatarKey: 'cat', size: 'medium' },
)

const selectedAvatar = () =>
  animalAvatars.find((avatar) => avatar.key === props.avatarKey) ?? animalAvatars[0]

const backgroundPosition = () => {
  const avatar = selectedAvatar()
  return `${avatar.column * 50}% ${avatar.row * 100}%`
}

const backgroundImage = () =>
  props.avatarKey === 'chicken' ? `url(${chickenAvatar})` : `url(${avatarSprite})`
</script>

<template>
  <span
    class="animal-avatar"
    :class="`animal-avatar--${size}`"
    :style="{
      backgroundImage: backgroundImage(),
      backgroundPosition: backgroundPosition(),
      backgroundSize: avatarKey === 'chicken' ? 'cover' : '300% 200%',
    }"
    role="img"
    :aria-label="`${isAnimalAvatarKey(avatarKey) ? selectedAvatar().label : 'ねこ'}のアイコン`"
  />
</template>
