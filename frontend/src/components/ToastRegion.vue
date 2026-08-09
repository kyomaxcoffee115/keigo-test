<script setup lang="ts">
import { useToast } from '@/composables/useToast'

const { toasts, remove } = useToast()
</script>

<template>
  <div class="toast-region" aria-live="polite" aria-label="通知">
    <TransitionGroup name="toast">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="toast"
        :class="`toast--${toast.type}`"
        role="status"
      >
        <span class="toast__icon" aria-hidden="true">
          <svg v-if="toast.type === 'success'" viewBox="0 0 24 24">
            <path d="m6.5 12 3.4 3.4L17.8 7.5" />
          </svg>
          <svg v-else viewBox="0 0 24 24"><path d="M12 7v6m0 4h.01" /></svg>
        </span>
        <span>{{ toast.message }}</span>
        <button type="button" aria-label="通知を閉じる" @click="remove(toast.id)">×</button>
      </div>
    </TransitionGroup>
  </div>
</template>
