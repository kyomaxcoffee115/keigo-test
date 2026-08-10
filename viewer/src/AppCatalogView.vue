<script setup lang="ts">
import { computed } from "vue";

import { catalogApps, type AppId } from "./appCatalog.js";

const props = defineProps<{ roles: string[]; permissions: string[] }>();
const emit = defineEmits<{ select: [appId: AppId] }>();
const apps = computed(() =>
  catalogApps.filter(
    (app) =>
      (!app.roles || app.roles.some((role) => props.roles.includes(role))) &&
      (!app.permission || props.permissions.includes(app.permission)),
  ),
);
</script>

<template>
  <section class="catalog-view">
    <div class="catalog-heading">
      <span class="eyebrow">APPLICATIONS</span>
      <h2>アプリ一覧</h2>
      <p>
        業務を選択してください。準備中の機能は今後の実装で順次有効になります。
      </p>
    </div>
    <div class="catalog-grid">
      <button
        v-for="app in apps"
        :key="app.id"
        class="catalog-card"
        :class="{ planned: app.status === 'planned' }"
        :disabled="app.status === 'planned'"
        @click="emit('select', app.id as AppId)"
      >
        <span class="catalog-icon">{{ app.icon }}</span>
        <div>
          <strong>{{ app.name }}</strong>
          <p>{{ app.description }}</p>
        </div>
        <small>{{ app.status === "available" ? "開く →" : "準備中" }}</small>
      </button>
    </div>
  </section>
</template>
