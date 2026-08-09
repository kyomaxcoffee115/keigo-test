<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { AuthError, login } from '@/services/authService'

const router = useRouter()
const userId = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const submit = async () => {
  error.value = ''
  loading.value = true
  try {
    const user = await login(userId.value, password.value)
    await router.replace(user.must_change_password ? '/password' : '/')
  } catch (cause) {
    error.value = cause instanceof AuthError ? cause.message : 'ログインできませんでした。'
  } finally {
    loading.value = false
  }
}
</script>
<template>
  <!-- eslint-disable vue/multiline-html-element-content-newline -->
  <section class="page-section">
    <div class="content-width content-width--form">
      <div class="page-heading">
        <div class="eyebrow"><span /> SIGN IN</div>
        <h1>ログイン</h1>
        <p>シネ求管理システムをご利用いただくにはログインしてください。</p>
      </div>
      <form class="form-card" @submit.prevent="submit">
        <label>ユーザーID<input v-model="userId" autocomplete="username" required /></label
        ><label
          >パスワード<input
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
        /></label>
        <p v-if="error" class="form-error">{{ error }}</p>
        <button class="button button--primary" :disabled="loading">
          {{ loading ? 'ログイン中…' : 'ログイン' }}</button
        ><RouterLink to="/signup">利用申請はこちら</RouterLink>
      </form>
    </div>
  </section>
</template>
