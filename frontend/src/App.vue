<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'

import AppHeader from '@/components/AppHeader.vue'
import ToastRegion from '@/components/ToastRegion.vue'

const route = useRoute()
const themeClass = computed(() => `theme--${String(route.meta.theme ?? 'suite')}`)
</script>

<template>
  <a class="skip-link" href="#main-content">メインコンテンツへ移動</a>
  <div class="app-shell" :class="themeClass">
    <div class="ambient-background" aria-hidden="true"><span /><span /><span /></div>
    <AppHeader />
    <main id="main-content" class="main-content" tabindex="-1">
      <RouterView />
    </main>
    <footer class="app-footer">
      <div class="content-width app-footer__inner">
        <span>CINEKYU SUITE</span>
        <span>シネ求管理システム</span>
      </div>
    </footer>
    <ToastRegion />
  </div>
</template>
