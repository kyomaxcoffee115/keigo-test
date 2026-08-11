<script setup lang="ts">
import { onMounted, ref } from "vue";
type Tenant = {
  id: number;
  tenant_code: string;
  name: string;
  status: string;
  trial_expires_at: string | null;
  user_count: number;
  asset_count: number;
};
const email = ref("");
const password = ref("");
const user = ref<{ display_name: string } | null>(null);
const tenants = ref<Tenant[]>([]);
const error = ref("");
const load = async () => {
  const r = await fetch("/api/v1/platform/tenants", { credentials: "include" });
  if (!r.ok) throw new Error("企業一覧を取得できません。");
  tenants.value = ((await r.json()) as { items: Tenant[] }).items;
};
const login = async () => {
  error.value = "";
  const r = await fetch("/api/v1/platform/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email: email.value, password: password.value }),
  });
  if (!r.ok) {
    error.value = "運営者ログインに失敗しました。";
    return;
  }
  await restore();
};
const restore = async () => {
  const r = await fetch("/api/v1/platform/auth/me", { credentials: "include" });
  if (!r.ok) return;
  user.value = ((await r.json()) as { user: { display_name: string } }).user;
  await load();
};
const setStatus = async (
  t: Tenant,
  status: "active" | "suspended" | "cancelled",
) => {
  const r = await fetch(`/api/v1/platform/tenants/${t.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ status }),
  });
  if (!r.ok) {
    error.value = "企業状態を変更できません。";
    return;
  }
  await load();
};
onMounted(restore);
</script>
<template>
  <main class="app-shell">
    <section class="login-panel" v-if="!user">
      <span class="eyebrow">PLATFORM OPERATOR</span>
      <h1>SaaS運営管理</h1>
      <form @submit.prevent="login">
        <label
          >メールアドレス<input v-model="email" type="email" required /></label
        ><label
          >パスワード<input
            v-model="password"
            type="password"
            minlength="12"
            required
        /></label>
        <p v-if="error" class="message error">{{ error }}</p>
        <button class="primary">ログイン</button>
      </form>
    </section>
    <section v-else class="workspace-main">
      <header class="topbar">
        <div>
          <span class="eyebrow">PLATFORM OPERATOR</span>
          <h1>企業管理</h1>
        </div>
        <strong>{{ user.display_name }}</strong>
      </header>
      <p v-if="error" class="notice notice--error">{{ error }}</p>
      <div class="asset-list">
        <article v-for="t in tenants" :key="t.id" class="asset-row">
          <div>
            <strong>{{ t.name }}</strong
            ><code>{{ t.tenant_code }}</code>
          </div>
          <div>
            {{ t.status }} · 利用者 {{ t.user_count }} · 機材
            {{ t.asset_count }}
          </div>
          <div>
            <button @click="setStatus(t, 'active')">有効化</button
            ><button @click="setStatus(t, 'suspended')">停止</button
            ><button @click="setStatus(t, 'cancelled')">取消</button>
          </div>
        </article>
      </div>
    </section>
  </main>
</template>
