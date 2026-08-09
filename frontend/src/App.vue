<script setup lang="ts">
import { RouterView } from 'vue-router'

import AppHeader from '@/components/AppHeader.vue'
import ToastRegion from '@/components/ToastRegion.vue'
</script>

<template>
  <a class="skip-link" href="#main-content">メインコンテンツへ移動</a>
  <div class="app-shell">
    <div class="ambient-background" aria-hidden="true"><span /><span /><span /></div>
    <AppHeader />
    <main id="main-content" class="main-content" tabindex="-1">
      <RouterView />
    </main>
    <footer class="app-footer">
      <div class="content-width app-footer__inner">
        <span>ITEM ARCHIVE</span>
        <span>品目マスタ管理システム</span>
      </div>
    </footer>
    <ToastRegion />
  </div>
</template>
