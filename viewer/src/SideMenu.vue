<script setup lang="ts">
import { ref } from "vue";

import { catalogApps, type AppId } from "./appCatalog.js";

const props = defineProps<{
  activeApp: AppId;
  roles: string[];
  permissions: string[];
}>();
const emit = defineEmits<{ select: [appId: AppId] }>();
const open = ref(false);
const visibleApps = catalogApps.filter(
  (app) =>
    (!app.roles || app.roles.some((role) => props.roles.includes(role))) &&
    (!app.permission || props.permissions.includes(app.permission)),
);
const select = (id: string, status: string) => {
  if (status !== "available") return;
  emit("select", id as AppId);
  open.value = false;
};
</script>

<template>
  <button
    class="mobile-menu-button"
    type="button"
    :aria-expanded="open"
    @click="open = !open"
  >
    ☰ アプリ
  </button>
  <aside class="side-menu" :class="{ 'side-menu--open': open }">
    <button
      class="side-brand"
      type="button"
      @click="select('apps', 'available')"
    >
      <span>CG</span>
      <div><strong>CINEGU</strong><small>EQUIPMENT OS</small></div>
    </button>
    <nav aria-label="アプリ切替">
      <button
        :class="{ active: activeApp === 'apps' }"
        @click="select('apps', 'available')"
      >
        <span>▦</span><strong>アプリ一覧</strong>
      </button>
      <button
        v-for="app in visibleApps"
        :key="app.id"
        :disabled="app.status === 'planned'"
        :class="{ active: activeApp === app.id }"
        @click="select(app.id, app.status)"
      >
        <span>{{ app.icon }}</span
        ><strong>{{ app.name }}</strong
        ><small v-if="app.status === 'planned'">準備中</small>
      </button>
    </nav>
    <footer>SQLite LOCAL</footer>
  </aside>
  <button
    v-if="open"
    class="menu-scrim"
    aria-label="メニューを閉じる"
    @click="open = false"
  />
</template>
