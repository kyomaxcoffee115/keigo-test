<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { AuthError, changePassword } from '@/services/authService'
const router = useRouter()
const currentPassword = ref('')
const newPassword = ref('')
const error = ref('')
const submit = async () => {
  try {
    await changePassword(currentPassword.value, newPassword.value)
    await router.replace('/')
  } catch (cause) {
    error.value = cause instanceof AuthError ? cause.message : '変更できませんでした。'
  }
}
</script>
<template>
  <section class="page-section">
    <div class="content-width content-width--form">
      <div class="page-heading">
        <h1>パスワード変更</h1>
        <p>仮パスワードを変更してから業務アプリをご利用ください。</p>
      </div>
      <form class="form-card" @submit.prevent="submit">
        <label>現在のパスワード<input v-model="currentPassword" type="password" required /></label
        ><label
          >新しいパスワード<input v-model="newPassword" type="password" minlength="12" required
        /></label>
        <p v-if="error" class="form-error">{{ error }}</p>
        <button class="button button--primary">変更する</button>
      </form>
    </div>
  </section>
</template>
