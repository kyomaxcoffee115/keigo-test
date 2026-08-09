<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { AuthError, signup } from '@/services/authService'
const userId = ref('')
const displayName = ref('')
const password = ref('')
const error = ref('')
const message = ref('')
const loading = ref(false)
const submit = async () => {
  error.value = ''
  loading.value = true
  try {
    message.value = (await signup(userId.value, displayName.value, password.value)).message
  } catch (cause) {
    error.value = cause instanceof AuthError ? cause.message : '申請できませんでした。'
  } finally {
    loading.value = false
  }
}
</script>
<template>
  <section class="page-section">
    <div class="content-width content-width--form">
      <div class="page-heading">
        <div class="eyebrow"><span /> REQUEST ACCESS</div>
        <h1>利用申請</h1>
        <p>管理者の承認後にログインできるようになります。</p>
      </div>
      <form class="form-card" @submit.prevent="submit">
        <label>ユーザーID<input v-model="userId" required minlength="3" maxlength="50" /></label
        ><label>表示名<input v-model="displayName" required maxlength="50" /></label
        ><label
          >パスワード（12文字以上）<input
            v-model="password"
            type="password"
            required
            minlength="12"
        /></label>
        <p v-if="error" class="form-error">{{ error }}</p>
        <p v-if="message" class="form-success">{{ message }}</p>
        <button class="button button--primary" :disabled="loading">申請する</button
        ><RouterLink to="/login">ログインへ戻る</RouterLink>
      </form>
    </div>
  </section>
</template>
