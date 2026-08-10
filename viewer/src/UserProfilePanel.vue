<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";

import { apiPost, apiRequest } from "./api.js";
import { roleIcon, roleLabel } from "./presentation.js";

interface Department {
  id: number;
  department_code: string;
  name: string;
  unit_type: string;
  is_primary: boolean;
}
interface ProfileUser {
  id: number;
  user_id: string;
  display_name: string;
  roles: string[];
  permissions: string[];
  departments: Department[];
}
interface AccessRequest {
  id: number;
  request_type: "role" | "permission";
  requested_value: string;
  reason: string;
  status: string;
  review_reason: string | null;
  created_at: string;
}

const props = defineProps<{ user: ProfileUser; online: boolean }>();
const emit = defineEmits<{
  close: [];
  updated: [user: ProfileUser];
  passwordChanged: [];
}>();

const displayName = ref(props.user.display_name);
const currentPassword = ref("");
const newPassword = ref("");
const newPasswordConfirmation = ref("");
const requestedRole = ref("");
const requestReason = ref("");
const requests = ref<AccessRequest[]>([]);
const busy = ref(false);
const message = ref("");
const error = ref("");
const roleChoices = [
  ["admin", "システム管理者"],
  ["asset_manager", "機材管理者"],
  ["purchaser_approver", "購買・承認者"],
  ["user", "一般利用者"],
  ["auditor", "監査閲覧者"],
] as const;
const availableRoles = computed(() =>
  roleChoices.filter(([code]) => !props.user.roles.includes(code)),
);
const permissionLabels: Record<string, string> = {
  "assets.view": "機材閲覧",
  "assets.manage": "機材設定",
  "reservations.view": "予約閲覧",
  "reservations.manage": "予約設定",
  "stocktakes.view": "棚卸閲覧",
  "stocktakes.manage": "棚卸実施",
  "procurement.view": "購買閲覧",
  "procurement.manage": "購買設定",
  "procurement.approve": "購買承認",
  "budgets.view": "予算閲覧",
  "budgets.manage": "予算設定",
  "maintenance.view": "保守閲覧",
  "maintenance.manage": "保守設定",
  "reports.view": "レポート閲覧",
  "organization.manage": "組織設定",
  "users.manage": "ユーザー設定",
};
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
const loadRequests = async () => {
  requests.value = (
    await apiRequest<{ items: AccessRequest[] }>("/api/v1/auth/access-requests")
  ).items;
};
const updateProfile = () =>
  run(async () => {
    const result = await apiRequest<{ user: ProfileUser }>(
      "/api/v1/auth/profile",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: displayName.value }),
      },
    );
    emit("updated", result.user);
    message.value = "表示名を更新しました。";
  });
const changePassword = () =>
  run(async () => {
    if (newPassword.value !== newPasswordConfirmation.value)
      throw new Error("新しいパスワードの確認入力が一致しません。");
    await apiPost("/api/v1/auth/password", {
      current_password: currentPassword.value,
      new_password: newPassword.value,
    });
    emit("passwordChanged");
  });
const requestRole = () =>
  run(async () => {
    if (!requestedRole.value)
      throw new Error("希望するロールを選択してください。");
    await apiPost("/api/v1/auth/access-requests", {
      request_type: "role",
      requested_value: requestedRole.value,
      reason: requestReason.value,
    });
    requestedRole.value = "";
    requestReason.value = "";
    message.value = "ロール変更希望を送信しました。";
    await loadRequests();
  });
const formatDate = (value: string) =>
  new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

onMounted(() => run(loadRequests));
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <section
      class="profile-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-title"
    >
      <header class="profile-header">
        <div class="role-avatar" aria-hidden="true">
          {{ roleIcon(user.roles) }}
        </div>
        <div>
          <span class="eyebrow">MY ACCOUNT</span>
          <h2 id="profile-title">{{ user.display_name }}</h2>
          <p>
            <code>{{ user.user_id }}</code> · {{ roleLabel(user.roles) }}
          </p>
        </div>
        <button type="button" aria-label="閉じる" @click="emit('close')">
          ×
        </button>
      </header>
      <p v-if="error" class="notice notice--error">{{ error }}</p>
      <p v-if="message" class="notice notice--success">{{ message }}</p>

      <div class="profile-grid">
        <article class="panel">
          <span class="eyebrow">PROFILE</span>
          <h3>基本情報</h3>
          <form @submit.prevent="updateProfile">
            <label
              >表示名<input v-model="displayName" required maxlength="50"
            /></label>
            <button class="primary" :disabled="busy || !online">
              表示名を保存
            </button>
          </form>
          <h3>所属部門・チーム</h3>
          <div v-if="user.departments.length" class="tag-list">
            <span v-for="department in user.departments" :key="department.id">
              {{ department.is_primary ? "主所属 · " : ""
              }}{{ department.name }}
            </span>
          </div>
          <p v-else class="message">所属はまだ設定されていません。</p>
          <h3>利用できる機能</h3>
          <div class="tag-list">
            <span v-for="permission in user.permissions" :key="permission">
              {{ permissionLabels[permission] ?? permission }}
            </span>
          </div>
        </article>

        <article class="panel">
          <span class="eyebrow">SECURITY</span>
          <h3>パスワード変更</h3>
          <p>変更後は安全のため、すべての端末からログアウトします。</p>
          <form @submit.prevent="changePassword">
            <label
              >現在のパスワード<input
                v-model="currentPassword"
                type="password"
                autocomplete="current-password"
                minlength="12"
                required
            /></label>
            <label
              >新しいパスワード<input
                v-model="newPassword"
                type="password"
                autocomplete="new-password"
                minlength="12"
                required
            /></label>
            <label
              >新しいパスワード（確認）<input
                v-model="newPasswordConfirmation"
                type="password"
                autocomplete="new-password"
                minlength="12"
                required
            /></label>
            <button class="primary" :disabled="busy || !online">
              パスワードを変更
            </button>
          </form>
        </article>

        <article class="panel profile-wide">
          <span class="eyebrow">ACCESS REQUEST</span>
          <h3>ロール変更希望</h3>
          <p>
            必要な業務と理由を管理者へ申請します。申請だけでは権限は変更されません。
          </p>
          <form class="request-form" @submit.prevent="requestRole">
            <label
              >希望ロール<select v-model="requestedRole" required>
                <option value="">選択してください</option>
                <option
                  v-for="[code, label] in availableRoles"
                  :key="code"
                  :value="code"
                >
                  {{ label }}
                </option>
              </select></label
            >
            <label
              >業務上の理由<textarea
                v-model="requestReason"
                required
                maxlength="500"
                rows="3"
              />
            </label>
            <button class="primary" :disabled="busy || !online">
              変更希望を送信
            </button>
          </form>
          <h3>申請履歴</h3>
          <div v-for="item in requests" :key="item.id" class="admin-row">
            <div>
              <strong>{{ item.requested_value }}</strong
              ><small
                >{{ item.reason }} · {{ formatDate(item.created_at) }}</small
              >
            </div>
            <span class="status">{{ item.status }}</span>
          </div>
          <p v-if="requests.length === 0" class="message">
            申請履歴はありません。
          </p>
        </article>
      </div>
    </section>
  </div>
</template>
