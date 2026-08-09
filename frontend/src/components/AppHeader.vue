<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <header class="app-header">
    <div class="content-width app-header__inner">
      <RouterLink class="brand" to="/" aria-label="シネ求管理システム ホーム">
        <span class="brand__mark" aria-hidden="true"> <span /><span /><span /> </span>
        <span class="brand__text">
          <strong>シネ求管理</strong>
          <small>CINEKYU SUITE</small>
        </span>
      </RouterLink>

      <nav class="global-nav" aria-label="メインナビゲーション">
        <RouterLink to="/" exact-active-class="is-active">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <rect x="4" y="4" width="6" height="6" rx="1" />
            <rect x="14" y="4" width="6" height="6" rx="1" />
            <rect x="4" y="14" width="6" height="6" rx="1" />
            <rect x="14" y="14" width="6" height="6" rx="1" />
          </svg>
          アプリ
        </RouterLink>
        <RouterLink to="/items">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M4 6.5h16M4 12h16M4 17.5h16" />
          </svg>
          品目一覧
        </RouterLink>
        <RouterLink class="global-nav__primary" to="/register">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 5v14M5 12h14" />
          </svg>
          新規登録
        </RouterLink>
      </nav>
    </div>
  </header>
</template>
