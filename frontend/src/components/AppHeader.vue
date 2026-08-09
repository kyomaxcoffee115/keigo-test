<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <header class="app-header">
    <div class="content-width app-header__inner">
      <RouterLink class="brand" to="/" aria-label="品目マスタ管理 ホーム">
        <span class="brand__mark" aria-hidden="true"> <span /><span /><span /> </span>
        <span class="brand__text">
          <strong>品目マスタ</strong>
          <small>ITEM ARCHIVE</small>
        </span>
      </RouterLink>

      <nav class="global-nav" aria-label="メインナビゲーション">
        <RouterLink to="/" exact-active-class="is-active">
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
