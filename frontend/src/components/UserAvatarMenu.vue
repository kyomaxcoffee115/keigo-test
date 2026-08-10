<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'

import AnimalAvatar from '@/components/AnimalAvatar.vue'
import { useToast } from '@/composables/useToast'
import { animalAvatars } from '@/features/users/avatars'
import { authState, logout, updateAvatar } from '@/services/authService'

const emit = defineEmits<{ signedOut: [] }>()
const isOpen = ref(false)
const isSaving = ref(false)
const selectedAvatarKey = ref('cat')
const menu = ref<HTMLElement | null>(null)
const toast = useToast()

watch(isOpen, async (open) => {
  if (!open) return
  selectedAvatarKey.value = authState.user?.avatar_key ?? 'cat'
  await nextTick()
  menu.value?.querySelector<HTMLElement>('input:checked')?.focus()
})

const saveAvatar = async () => {
  isSaving.value = true
  try {
    await updateAvatar(selectedAvatarKey.value)
    isOpen.value = false
    toast.success('動物アイコンを変更しました')
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'アイコンを変更できませんでした。')
  } finally {
    isSaving.value = false
  }
}

const signOut = async () => {
  await logout()
  emit('signedOut')
}
</script>

<template>
  <div v-if="authState.user" ref="menu" class="user-avatar-menu" @keydown.esc="isOpen = false">
    <button
      class="user-avatar-menu__trigger"
      type="button"
      :aria-expanded="isOpen"
      aria-haspopup="dialog"
      aria-label="ユーザーメニューを開く"
      @click="isOpen = !isOpen"
    >
      <AnimalAvatar :avatar-key="authState.user.avatar_key" size="small" />
      <span>{{ authState.user.display_name }}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m8 10 4 4 4-4" /></svg>
    </button>

    <section v-if="isOpen" class="avatar-popover" role="dialog" aria-labelledby="avatar-title">
      <div class="avatar-popover__heading">
        <div>
          <p>PROFILE ICON</p>
          <h2 id="avatar-title">動物アイコンを選ぶ</h2>
        </div>
        <button type="button" aria-label="閉じる" @click="isOpen = false">×</button>
      </div>

      <div class="avatar-grid">
        <label v-for="avatar in animalAvatars" :key="avatar.key" class="avatar-option">
          <input v-model="selectedAvatarKey" type="radio" name="avatar" :value="avatar.key" />
          <AnimalAvatar :avatar-key="avatar.key" size="large" />
          <span>{{ avatar.label }}</span>
        </label>
      </div>

      <button
        class="button button--primary avatar-popover__save"
        type="button"
        :disabled="isSaving || selectedAvatarKey === authState.user.avatar_key"
        @click="saveAvatar"
      >
        {{ isSaving ? '保存中…' : 'このアイコンにする' }}
      </button>
      <button class="avatar-popover__logout" type="button" @click="signOut">ログアウト</button>
    </section>
  </div>
</template>
