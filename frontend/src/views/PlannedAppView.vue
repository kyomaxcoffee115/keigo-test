<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

const route = useRoute()
const apps: Record<string, { name: string; description: string }> = {
  move: { name: '在庫移動', description: '場所間の在庫移動を登録・確認するアプリです。' },
  count: {
    name: '棚卸管理',
    description: '実在庫数を入力し、登録数との差異を確認するアプリです。',
  },
  order: { name: '発注管理', description: '不足している品目の発注状況を管理するアプリです。' },
}
const app = computed(() => apps[String(route.params.appCode)] ?? apps.move)
</script>

<template>
  <section class="page-section page-section--planned-app">
    <div class="content-width content-width--form">
      <RouterLink class="back-link" to="/apps">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m14 6-6 6 6 6" /></svg>
        アプリ一覧へ戻る
      </RouterLink>
      <div class="planned-app-panel">
        <span class="planned-app-panel__badge">PROTOTYPE</span>
        <h1>{{ app?.name }}</h1>
        <p>{{ app?.description }}</p>
        <div class="planned-app-panel__preview" aria-hidden="true"><span /><span /><span /></div>
        <strong>この画面は将来機能のアクセス確認用モックです。</strong>
      </div>
    </div>
  </section>
</template>
