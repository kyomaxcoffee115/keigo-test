<script setup lang="ts">
import { RouterLink } from 'vue-router'

import { computed } from 'vue'
import { authState } from '@/services/authService'
const apps = [
  {
    name: 'ダッシュボード',
    description: '不足在庫や業務状況をひと目で確認します。',
    code: 'DASH',
    page: 'dashboard',
  },
  {
    name: '在庫管理',
    description: '入庫・出庫・場所間移動を記録します。',
    code: 'STOCK',
    page: 'inventory',
  },
  {
    name: '棚卸管理',
    description: '実在庫数と差異を確定します。',
    code: 'COUNT',
    page: 'stocktakes',
  },
  {
    name: '発注管理',
    description: '仕入先への発注と入荷を管理します。',
    code: 'ORDER',
    page: 'purchases',
  },
  {
    name: 'CSV管理',
    description: '品目・在庫のCSV取込と出力を行います。',
    code: 'CSV',
    page: 'csv',
  },
  {
    name: '操作履歴',
    description: '重要な操作の記録を確認します。',
    code: 'AUDIT',
    page: 'audit',
    admin: true,
  },
  {
    name: 'アカウント管理',
    description: '利用申請の承認と権限を管理します。',
    code: 'ADMIN',
    page: 'admin',
    admin: true,
  },
  {
    name: 'バックアップ',
    description: 'SQLiteバックアップの作成とダウンロードを行います。',
    code: 'BACKUP',
    page: 'backups',
    admin: true,
  },
]
const visibleApps = computed(() =>
  apps.filter((app) => !app.admin || authState.user?.role === 'admin'),
)
</script>

<template>
  <section class="page-section page-section--apps">
    <div class="content-width">
      <div class="eyebrow"><span /> APP LAUNCHER</div>
      <div class="page-heading">
        <h1>アプリ一覧</h1>
        <p>業務に使用するマスターや管理機能へ、ここからアクセスできます。</p>
      </div>

      <div class="app-grid">
        <RouterLink class="app-card app-card--active" to="/items">
          <span class="app-card__code">ITEM</span>
          <h2>品目マスター</h2>
          <p>品目の登録、検索、保管場所を管理します。</p>
          <strong>開く →</strong>
        </RouterLink>
        <RouterLink class="app-card app-card--active" to="/locations">
          <span class="app-card__code">LOCATION</span>
          <h2>場所マスター</h2>
          <p>保管・設置場所の登録と整理を行います。</p>
          <strong>開く →</strong>
        </RouterLink>
        <RouterLink
          v-for="app in visibleApps"
          :key="app.code"
          class="app-card app-card--active"
          :to="`/operations/${app.page}`"
        >
          <span class="app-card__code">{{ app.code }}</span>
          <h2>{{ app.name }}</h2>
          <p>{{ app.description }}</p>
          <strong>開く →</strong>
        </RouterLink>
      </div>
    </div>
  </section>
</template>
