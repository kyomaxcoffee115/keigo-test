<script setup lang="ts">
import { RouterLink } from 'vue-router'

const plannedApps = [
  { name: '在庫移動', description: '場所間の在庫移動を記録します。', code: 'MOVE' },
  { name: '棚卸管理', description: '実在庫数の確認と差異を管理します。', code: 'COUNT' },
  { name: '発注管理', description: '不足品目の発注状況を管理します。', code: 'ORDER' },
]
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
          v-for="app in plannedApps"
          :key="app.code"
          class="app-card app-card--planned"
          :to="`/apps/${app.code.toLowerCase()}`"
        >
          <span class="app-card__code">{{ app.code }}</span>
          <h2>{{ app.name }}</h2>
          <p>{{ app.description }}</p>
          <strong>モックを開く →</strong>
        </RouterLink>
      </div>
    </div>
  </section>
</template>
