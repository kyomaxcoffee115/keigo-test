<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";

import { apiPost, apiRequest } from "./api.js";
import { roleIcon, roleIconFor, roleLabelFor } from "./presentation.js";

defineProps<{ online: boolean }>();

interface User {
  id: number;
  user_id: string;
  display_name: string;
  email: string | null;
  status: "active" | "suspended";
  roles: string[];
  last_login_at: string | null;
  departments: Array<{
    id: number;
    department_code: string;
    name: string;
    is_primary: number;
  }>;
}
interface Department {
  id: number;
  department_code: string;
  name: string;
  unit_type: "division" | "department" | "team";
  parent_id: number | null;
}
interface AccessRequest {
  id: number;
  user_id: string;
  display_name: string;
  request_type: string;
  requested_value: string;
  reason: string;
  status: string;
  created_at: string;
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
  actor_user_id: number | null;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string | null;
  created_at: string;
  actor_name: string | null;
}
const users = ref<User[]>([]);
const userQuery = ref("");
const userRoleFilter = ref("");
const userSort = ref<"display_name" | "user_id">("display_name");
const sessions = ref<Session[]>([]);
const logs = ref<AuditLog[]>([]);
const auditActorUserId = ref("");
const auditAction = ref("");
const auditFrom = ref("");
const auditTo = ref("");
const auditActions = ref<string[]>([]);
const departments = ref<Department[]>([]);
const accessRequests = ref<AccessRequest[]>([]);
const error = ref("");
const message = ref("");
const busy = ref(false);
const organizationForm = reactive({
  department_code: "",
  name: "",
  unit_type: "department" as Department["unit_type"],
  parent_id: null as number | null,
});
const assignmentUserId = ref<number | null>(null);
const assignmentDepartmentIds = ref<number[]>([]);
const primaryDepartmentId = ref<number | null>(null);
const form = reactive({
  existing_user_id: null as number | null,
  email: "",
  display_name: "",
  role: "user",
});
const roleChoices = [
  ["admin", "管理者"],
  ["asset_manager", "機材管理者"],
  ["purchaser_approver", "購買・承認者"],
  ["user", "一般利用者"],
  ["auditor", "監査閲覧者"],
] as const;
const visibleUsers = computed(() => {
  const query = userQuery.value.trim().toLocaleLowerCase("ja-JP");
  return [...users.value]
    .filter((user) =>
      !query
        ? true
        : `${user.display_name} ${user.user_id}`
            .toLocaleLowerCase("ja-JP")
            .includes(query),
    )
    .filter(
      (user) =>
        !userRoleFilter.value || user.roles.includes(userRoleFilter.value),
    )
    .sort((left, right) =>
      (userSort.value === "display_name"
        ? left.display_name
        : left.user_id
      ).localeCompare(
        userSort.value === "display_name" ? right.display_name : right.user_id,
        "ja-JP",
        { sensitivity: "base" },
      ),
    );
});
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
  const [userPage, sessionPage, departmentRows, requestPage] =
    await Promise.all([
      apiRequest<{ items: User[] }>("/api/v1/admin/users"),
      apiRequest<{ items: Session[] }>("/api/v1/admin/sessions"),
      apiRequest<Department[]>("/api/v1/departments"),
      apiRequest<{ items: AccessRequest[] }>("/api/v1/admin/access-requests"),
    ]);
  users.value = userPage.items;
  sessions.value = sessionPage.items;
  departments.value = departmentRows;
  accessRequests.value = requestPage.items;
  await loadAuditLogs();
};
const localDateTimeToUtc = (value: string) =>
  value ? new Date(value).toISOString() : "";
const loadAuditLogs = async () => {
  const parameters = new URLSearchParams();
  if (auditActorUserId.value)
    parameters.set("actor_user_id", auditActorUserId.value);
  if (auditAction.value) parameters.set("action", auditAction.value);
  if (auditFrom.value)
    parameters.set("from", localDateTimeToUtc(auditFrom.value));
  if (auditTo.value) parameters.set("to", localDateTimeToUtc(auditTo.value));
  const page = await apiRequest<{ items: AuditLog[] }>(
    `/api/v1/reports/audit-logs?${parameters.toString()}`,
  );
  logs.value = page.items;
  auditActions.value = [
    ...new Set([
      ...auditActions.value,
      ...page.items.map((item) => item.action),
    ]),
  ].sort((left, right) => left.localeCompare(right));
};
const applyAuditFilters = () => run(loadAuditLogs);
const clearAuditFilters = () => {
  auditActorUserId.value = "";
  auditAction.value = "";
  auditFrom.value = "";
  auditTo.value = "";
  void applyAuditFilters();
};
const createDepartment = () =>
  run(async () => {
    await apiPost("/api/v1/departments", organizationForm);
    Object.assign(organizationForm, {
      department_code: "",
      name: "",
      unit_type: "department",
      parent_id: null,
    });
    message.value = "組織を登録しました。";
    await load();
  });
const selectAssignmentUser = () => {
  const selected = users.value.find(
    (user) => user.id === assignmentUserId.value,
  );
  assignmentDepartmentIds.value =
    selected?.departments.map((item) => item.id) ?? [];
  primaryDepartmentId.value =
    selected?.departments.find((item) => Boolean(item.is_primary))?.id ?? null;
};
const saveDepartments = () =>
  run(async () => {
    if (!assignmentUserId.value)
      throw new Error("ユーザーを選択してください。");
    if (
      primaryDepartmentId.value !== null &&
      !assignmentDepartmentIds.value.includes(primaryDepartmentId.value)
    )
      throw new Error("主所属は所属先の中から選択してください。");
    await apiRequest(
      `/api/v1/admin/users/${assignmentUserId.value}/departments`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          department_ids: assignmentDepartmentIds.value,
          primary_department_id: primaryDepartmentId.value,
        }),
      },
    );
    message.value = "ユーザーの所属を更新しました。";
    await load();
    selectAssignmentUser();
  });
const reviewAccessRequest = (
  item: AccessRequest,
  decision: "approved" | "rejected",
) =>
  run(async () => {
    const reason = window.prompt(
      decision === "approved"
        ? "承認理由を入力してください。"
        : "却下理由を入力してください。",
    );
    if (!reason) return;
    await apiPost(`/api/v1/admin/access-requests/${item.id}/decision`, {
      decision,
      review_reason: reason,
    });
    message.value =
      decision === "approved"
        ? "変更希望を承認しました。"
        : "変更希望を却下しました。";
    await load();
  });
const createUser = () =>
  run(async () => {
    await apiPost("/api/v1/admin/invitations", form);
    Object.assign(form, {
      existing_user_id: null,
      email: "",
      display_name: "",
      role: "user",
    });
    message.value = "招待メールを送信しました。";
    await load();
  });
const selectInvitationTarget = () => {
  if (!form.existing_user_id) return;
  const selected = users.value.find(
    (user) => user.id === form.existing_user_id,
  );
  if (!selected) return;
  form.display_name = selected.display_name;
  form.role = selected.roles[0] ?? "user";
};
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
        <h2>ユーザーを招待</h2>
        <form @submit.prevent="createUser">
          <label
            >招待対象<select
              v-model="form.existing_user_id"
              @change="selectInvitationTarget"
            >
              <option :value="null">新しいユーザー</option>
              <option
                v-for="candidate in users.filter(
                  (item) => item.status === 'suspended' && !item.email,
                )"
                :key="candidate.id"
                :value="candidate.id"
              >
                既存IDを引き継ぐ: {{ candidate.display_name }} ({{
                  candidate.user_id
                }})
              </option>
            </select></label
          >
          <label
            >メールアドレス<input v-model="form.email" type="email" required
          /></label>
          <label>表示名<input v-model="form.display_name" required /></label>
          <label
            >ロール<select v-model="form.role" required>
              <option
                v-for="[value, label] in roleChoices"
                :key="value"
                :value="value"
              >
                {{ roleIconFor(value) }} {{ label }}
              </option>
            </select></label
          >
          <button class="primary" :disabled="busy || !online">
            招待メールを送る
          </button>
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
        <div class="user-directory-controls">
          <input
            v-model="userQuery"
            type="search"
            placeholder="表示名またはユーザーIDで検索"
          />
          <select v-model="userRoleFilter" aria-label="ロールで絞り込み">
            <option value="">すべてのロール</option>
            <option
              v-for="[role, label] in roleChoices"
              :key="role"
              :value="role"
            >
              {{ roleIconFor(role) }} {{ label }}
            </option>
          </select>
          <select v-model="userSort" aria-label="ユーザーの並び順">
            <option value="display_name">表示名順</option>
            <option value="user_id">ユーザーID順</option>
          </select>
          <span>{{ visibleUsers.length }} / {{ users.length }}人</span>
        </div>
        <div class="user-directory-table-wrap">
          <table class="user-directory-table">
            <thead>
              <tr>
                <th scope="col">ユーザー</th>
                <th scope="col">ロール</th>
                <th scope="col">所属</th>
                <th scope="col">状態・最終ログイン</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in visibleUsers" :key="user.id">
                <td>
                  <div class="user-identity">
                    <span class="user-identity__icon" aria-hidden="true">{{
                      roleIcon(user.roles)
                    }}</span>
                    <div>
                      <strong>{{ user.display_name }}</strong
                      ><code>{{ user.user_id }}</code>
                    </div>
                  </div>
                </td>
                <td>
                  <div class="role-badges">
                    <span
                      v-for="role in user.roles"
                      :key="role"
                      class="role-badge"
                    >
                      {{ roleIconFor(role) }} {{ roleLabelFor(role) }}
                    </span>
                  </div>
                </td>
                <td>
                  <span v-if="user.departments.length === 0" class="muted"
                    >未所属</span
                  >
                  <div v-else class="department-badges">
                    <span
                      v-for="department in user.departments"
                      :key="department.id"
                      >{{ department.name
                      }}{{ department.is_primary ? "（主）" : "" }}</span
                    >
                  </div>
                </td>
                <td>
                  <span class="status">{{
                    user.status === "active" ? "有効" : "停止中"
                  }}</span>
                  <small>最終ログイン: {{ format(user.last_login_at) }}</small>
                </td>
                <td>
                  <button :disabled="busy || !online" @click="setStatus(user)">
                    {{ user.status === "active" ? "停止" : "有効化" }}
                  </button>
                </td>
              </tr>
              <tr v-if="visibleUsers.length === 0">
                <td colspan="5" class="user-directory-empty">
                  条件に一致するユーザーはいません。
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>
    </div>
    <div class="admin-layout">
      <article class="panel admin-form">
        <span class="eyebrow">ORGANIZATION</span>
        <h2>本部・部門・チーム設定</h2>
        <p>上位組織を選ぶと、大規模な組織階層として管理できます。</p>
        <form @submit.prevent="createDepartment">
          <label
            >組織コード<input
              v-model="organizationForm.department_code"
              required
              pattern="[A-Z0-9_-]+"
              placeholder="CAMERA_TOKYO"
          /></label>
          <label>名称<input v-model="organizationForm.name" required /></label>
          <label
            >種別<select v-model="organizationForm.unit_type">
              <option value="division">本部</option>
              <option value="department">部門</option>
              <option value="team">チーム</option>
            </select></label
          >
          <label
            >上位組織<select v-model="organizationForm.parent_id">
              <option :value="null">なし（最上位）</option>
              <option
                v-for="department in departments"
                :key="department.id"
                :value="department.id"
              >
                {{ department.department_code }} / {{ department.name }}
              </option>
            </select></label
          >
          <button class="primary" :disabled="busy || !online">
            組織を追加
          </button>
        </form>
      </article>
      <article class="panel admin-form">
        <span class="eyebrow">MEMBERSHIP</span>
        <h2>ユーザー所属設定</h2>
        <p>複数の部門・チームへ所属でき、主所属を一つ選べます。</p>
        <label
          >ユーザー<select
            v-model="assignmentUserId"
            @change="selectAssignmentUser"
          >
            <option :value="null">選択してください</option>
            <option v-for="item in users" :key="item.id" :value="item.id">
              {{ item.display_name }} / {{ item.user_id }}
            </option>
          </select></label
        >
        <fieldset>
          <legend>所属先</legend>
          <label v-for="department in departments" :key="department.id"
            ><input
              v-model="assignmentDepartmentIds"
              type="checkbox"
              :value="department.id"
            />{{ department.name }}
            <small>{{ department.unit_type }}</small></label
          >
        </fieldset>
        <label
          >主所属<select v-model="primaryDepartmentId">
            <option :value="null">設定なし</option>
            <option
              v-for="department in departments.filter((item) =>
                assignmentDepartmentIds.includes(item.id),
              )"
              :key="department.id"
              :value="department.id"
            >
              {{ department.name }}
            </option>
          </select></label
        >
        <button
          class="primary"
          :disabled="busy || !online || !assignmentUserId"
          @click="saveDepartments"
        >
          所属を保存
        </button>
      </article>
    </div>
    <article class="panel access-request-panel">
      <span class="eyebrow">ACCESS REQUESTS</span>
      <h2>ロール・権限変更希望</h2>
      <div v-for="item in accessRequests" :key="item.id" class="admin-row">
        <div>
          <strong
            >{{ item.display_name }} <code>{{ item.user_id }}</code></strong
          ><span>{{ item.requested_value }}</span
          ><small>{{ item.reason }} · {{ format(item.created_at) }}</small>
        </div>
        <div>
          <span class="status">{{ item.status }}</span
          ><template v-if="item.status === 'pending'"
            ><button
              class="primary"
              :disabled="busy || !online"
              @click="reviewAccessRequest(item, 'approved')"
            >
              承認</button
            ><button
              :disabled="busy || !online"
              @click="reviewAccessRequest(item, 'rejected')"
            >
              却下
            </button></template
          >
        </div>
      </div>
      <p v-if="accessRequests.length === 0" class="message">
        変更希望はありません。
      </p>
    </article>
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
        <form class="audit-filter-form" @submit.prevent="applyAuditFilters">
          <label
            >実行ユーザー<select v-model="auditActorUserId">
              <option value="">すべて</option>
              <option v-for="user in users" :key="user.id" :value="user.id">
                {{ user.display_name }} / {{ user.user_id }}
              </option>
            </select></label
          ><label
            >操作<select v-model="auditAction">
              <option value="">すべて</option>
              <option
                v-for="action in auditActions"
                :key="action"
                :value="action"
              >
                {{ action }}
              </option>
            </select></label
          ><label
            >開始日時<input v-model="auditFrom" type="datetime-local"
          /></label>
          <label
            >終了日時<input v-model="auditTo" type="datetime-local"
          /></label>
          <button class="primary" :disabled="busy" type="submit">
            絞り込む
          </button>
          <button type="button" :disabled="busy" @click="clearAuditFilters">
            クリア
          </button>
        </form>
        <p class="audit-filter-count">{{ logs.length }}件を表示</p>
        <div v-for="item in logs" :key="item.id" class="audit-row">
          <strong>{{ item.action }}</strong
          ><span
            >{{ item.actor_name ?? "システム" }} · {{ item.target_type }} #{{
              item.target_id ?? "-"
            }}</span
          ><small>{{ format(item.created_at) }} {{ item.reason ?? "" }}</small>
        </div>
        <p v-if="logs.length === 0" class="message">
          条件に一致する監査ログはありません。
        </p>
      </article>
    </div>
  </section>
</template>
