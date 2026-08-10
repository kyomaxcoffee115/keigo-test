<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";

import { apiPost, apiRequest } from "./api.js";

defineProps<{ online: boolean }>();

interface User {
  id: number;
  user_id: string;
  display_name: string;
  status: "active" | "suspended";
  avatar_key: string;
  roles: string[];
  last_login_at: string | null;
}
interface Session {
  id: number;
  login_user_id: string;
  display_name: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  is_active: number;
}
interface AuditLog {
  id: number;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string | null;
  created_at: string;
  actor_name: string | null;
}
const users = ref<User[]>([]);
const sessions = ref<Session[]>([]);
const logs = ref<AuditLog[]>([]);
const error = ref("");
const message = ref("");
const busy = ref(false);
const form = reactive({
  user_id: "",
  display_name: "",
  password: "",
  roles: ["user"] as string[],
  avatar_key: "cat",
});
const avatarChoices = [
  "cat",
  "dog",
  "rabbit",
  "fox",
  "bear",
  "penguin",
  "chicken",
];
const roleChoices = [
  ["admin", "管理者"],
  ["asset_manager", "機材管理者"],
  ["purchaser_approver", "購買・承認者"],
  ["user", "一般利用者"],
  ["auditor", "監査閲覧者"],
] as const;
const format = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("ja-JP", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(value))
    : "未ログイン";
const run = async (operation: () => Promise<void>) => {
  busy.value = true;
  error.value = "";
  message.value = "";
  try {
    await operation();
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : "操作に失敗しました。";
  } finally {
    busy.value = false;
  }
};
const load = async () => {
  const [userPage, sessionPage, auditPage] = await Promise.all([
    apiRequest<{ items: User[] }>("/api/v1/admin/users"),
    apiRequest<{ items: Session[] }>("/api/v1/admin/sessions"),
    apiRequest<{ items: AuditLog[] }>("/api/v1/reports/audit-logs"),
  ]);
  users.value = userPage.items;
  sessions.value = sessionPage.items;
  logs.value = auditPage.items;
};
const createUser = () =>
  run(async () => {
    await apiPost("/api/v1/admin/users", form);
    Object.assign(form, {
      user_id: "",
      display_name: "",
      password: "",
      roles: ["user"],
      avatar_key: "cat",
    });
    message.value = "ユーザーを作成しました。";
    await load();
  });
const setStatus = (user: User) =>
  run(async () => {
    const next = user.status === "active" ? "suspended" : "active";
    if (
      !window.confirm(
        `${user.display_name} を${next === "suspended" ? "停止" : "有効化"}しますか？`,
      )
    )
      return;
    await apiRequest(`/api/v1/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    message.value =
      next === "suspended"
        ? "ユーザーを停止し、有効セッションを失効しました。"
        : "ユーザーを有効化しました。";
    await load();
  });
const revoke = (session: Session) =>
  run(async () => {
    if (!window.confirm(`${session.display_name} のセッションを失効しますか？`))
      return;
    await apiRequest(`/api/v1/admin/sessions/${session.id}`, {
      method: "DELETE",
    });
    message.value = "セッションを強制失効しました。";
    await load();
  });
onMounted(() => run(load));
</script>

<template>
  <section class="admin-view">
    <div class="catalog-heading">
      <span class="eyebrow">SYSTEM ADMINISTRATION</span>
      <h2>システム管理</h2>
      <p>ユーザー、権限、セッション、重要な操作履歴を管理します。</p>
    </div>
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>
    <div class="admin-layout">
      <article class="panel admin-form">
        <span class="eyebrow">NEW USER</span>
        <h2>ユーザーを作成</h2>
        <form @submit.prevent="createUser">
          <label
            >ユーザーID<input
              v-model="form.user_id"
              required
              pattern="[A-Za-z0-9._-]+" /></label
          ><label>表示名<input v-model="form.display_name" required /></label
          ><label
            >初期パスワード<input
              v-model="form.password"
              type="password"
              minlength="12"
              required /></label
          ><label
            >動物アイコン<select v-model="form.avatar_key">
              <option v-for="item in avatarChoices" :key="item" :value="item">
                {{ item }}
              </option>
            </select></label
          >
          <fieldset>
            <legend>ロール</legend>
            <label v-for="[value, label] in roleChoices" :key="value"
              ><input v-model="form.roles" type="checkbox" :value="value" />{{
                label
              }}</label
            >
          </fieldset>
          <button class="primary" :disabled="busy || !online">作成</button>
        </form>
      </article>
      <article class="panel">
        <div class="panel-head">
          <div>
            <span class="eyebrow">USERS</span>
            <h2>ユーザー一覧</h2>
          </div>
          <button :disabled="busy" @click="run(load)">更新</button>
        </div>
        <div v-for="user in users" :key="user.id" class="admin-row">
          <div>
            <strong
              >{{ user.display_name }} <code>{{ user.user_id }}</code></strong
            ><small
              >{{ user.roles.join(" / ") }} · 最終ログイン:
              {{ format(user.last_login_at) }}</small
            >
          </div>
          <div>
            <span class="status">{{
              user.status === "active" ? "有効" : "停止中"
            }}</span
            ><button :disabled="busy || !online" @click="setStatus(user)">
              {{ user.status === "active" ? "停止" : "有効化" }}
            </button>
          </div>
        </div>
      </article>
    </div>
    <div class="admin-layout">
      <article class="panel">
        <span class="eyebrow">SESSIONS</span>
        <h2>セッション一覧</h2>
        <div v-for="session in sessions" :key="session.id" class="admin-row">
          <div>
            <strong
              >{{ session.display_name }}
              <code>{{ session.login_user_id }}</code></strong
            ><small
              >作成: {{ format(session.created_at) }} · 期限:
              {{ format(session.expires_at) }}</small
            >
          </div>
          <div>
            <span class="status">{{ session.is_active ? "有効" : "失効" }}</span
            ><button
              v-if="session.is_active"
              :disabled="busy || !online"
              @click="revoke(session)"
            >
              強制失効
            </button>
          </div>
        </div>
      </article>
      <article class="panel">
        <span class="eyebrow">AUDIT LOG</span>
        <h2>監査ログ</h2>
        <div v-for="item in logs" :key="item.id" class="audit-row">
          <strong>{{ item.action }}</strong
          ><span
            >{{ item.actor_name ?? "システム" }} · {{ item.target_type }} #{{
              item.target_id ?? "-"
            }}</span
          ><small>{{ format(item.created_at) }} {{ item.reason ?? "" }}</small>
        </div>
      </article>
    </div>
  </section>
</template>
