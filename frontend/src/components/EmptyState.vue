<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <div class="empty-state">
    <div class="empty-state__illustration" aria-hidden="true"><span /><span /><span /></div>
    <h2>登録された品目がありません</h2>
    <p>最初の品目を登録すると、ここに一覧で表示されます。</p>
    <RouterLink class="button button--primary" to="/register"> 品目を登録する </RouterLink>
  </div>
</template>
