<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import { apiPost, apiRequest } from "./api.js";

const props = defineProps<{ online: boolean; roles: string[] }>();

interface Dashboard {
  generated_on: string;
  cards: Record<string, number>;
  budgets: Array<{
    id: number;
    name: string;
    amount: number;
    remaining_amount: number;
  }>;
  upcoming_returns: Array<{
    id: number;
    project_name: string;
    destination: string;
    ends_at: string;
  }>;
  asset_statuses: Array<{ status: string; count: number }>;
  reservation_trend: Array<{ month: string; count: number }>;
  company: {
    active_users: number;
    organization_units: number;
    total_assets: number;
    total_asset_value: number;
    active_reservations: number;
  };
}
interface Notification {
  id: number;
  notification_type: string;
  target_type: string;
  target_id: number;
  notification_date: string;
  message: string;
  read_at: string | null;
}
interface SearchResult {
  assets: Array<{
    id: number;
    asset_code: string;
    name: string;
    status: string;
    location_name: string | null;
  }>;
  projects: Array<{
    id: number;
    project_code: string;
    name: string;
    shooting_location: string;
  }>;
  locations: Array<{
    id: number;
    location_code: string;
    name: string;
    location_type: string;
  }>;
}
interface MyReservation {
  id: number;
  project_code: string;
  project_name: string;
  destination: string;
  starts_at: string;
  ends_at: string;
  status: string;
  asset_codes: string | null;
}

const dashboard = ref<Dashboard | null>(null);
const notifications = ref<Notification[]>([]);
const myReservations = ref<MyReservation[]>([]);
const searchTerm = ref("");
const searchResult = ref<SearchResult | null>(null);
const error = ref("");
const message = ref("");
const busy = ref(false);
const canExport = computed(() =>
  props.roles.some((role) =>
    ["admin", "asset_manager", "auditor"].includes(role),
  ),
);
const canRefresh = computed(() =>
  props.roles.some((role) => ["admin", "asset_manager"].includes(role)),
);
const cards = computed(() => [
  [
    "期限超過の返却",
    dashboard.value?.cards.overdue_reservations ?? 0,
    "返却期限を確認",
  ],
  [
    "未解消の棚卸差異",
    dashboard.value?.cards.unresolved_stocktake_discrepancies ?? 0,
    "差異を解消",
  ],
  ["修理・点検中", dashboard.value?.cards.active_maintenance ?? 0, "保守状況"],
  [
    "破損・紛失",
    dashboard.value?.cards.damaged_or_lost_assets ?? 0,
    "事故対応",
  ],
  ["期限接近", dashboard.value?.cards.expiring_assets ?? 0, "保証・点検"],
  ["未読通知", dashboard.value?.cards.unread_notifications ?? 0, "通知"],
]);
const maxReservationTrend = computed(() =>
  Math.max(
    ...(dashboard.value?.reservation_trend.map((item) => item.count) ?? [1]),
    1,
  ),
);
const maxAssetStatus = computed(() =>
  Math.max(
    ...(dashboard.value?.asset_statuses.map((item) => item.count) ?? [1]),
    1,
  ),
);
const yen = (value: number) => `${value.toLocaleString("ja-JP")}円`;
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
  const [dashboardData, notificationPage, reservationPage] = await Promise.all([
    apiRequest<Dashboard>("/api/v1/dashboard"),
    apiRequest<{ items: Notification[] }>("/api/v1/notifications"),
    apiRequest<{ items: MyReservation[] }>("/api/v1/my-reservations"),
  ]);
  dashboard.value = dashboardData;
  notifications.value = notificationPage.items;
  myReservations.value = reservationPage.items;
};
const markRead = (item: Notification) =>
  run(async () => {
    await apiPost(`/api/v1/notifications/${item.id}/read`, {});
    await load();
  });
const refreshNotifications = () =>
  run(async () => {
    const result = await apiPost<{ created: number }>(
      "/api/v1/notifications/refresh",
      {},
    );
    message.value = `${result.created}件の返却通知を更新しました。`;
    await load();
  });
const search = () =>
  run(async () => {
    if (searchTerm.value.trim().length < 2)
      throw new Error("2文字以上で検索してください。");
    searchResult.value = await apiRequest<SearchResult>(
      `/api/v1/search?q=${encodeURIComponent(searchTerm.value)}`,
    );
  });
const downloadCsv = async () => {
  try {
    const response = await fetch("/api/v1/reports/assets.csv", {
      credentials: "include",
    });
    if (!response.ok) throw new Error("CSVを出力できませんでした。");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "cinegu-assets.csv";
    link.click();
    URL.revokeObjectURL(url);
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : "CSVを出力できませんでした。";
  }
};

onMounted(() => run(load));
</script>

<template>
  <section class="operations-view">
    <div class="catalog-heading">
      <span class="eyebrow">OPERATIONS CENTER</span>
      <h2>運用ダッシュボード</h2>
      <p>返却期限、差異、保守、事故、予算、通知をまとめて確認します。</p>
    </div>
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>
    <div class="operations-actions">
      <button :disabled="busy" @click="run(load)">更新</button
      ><button
        v-if="canRefresh"
        :disabled="busy || !online"
        @click="refreshNotifications"
      >
        返却通知を更新</button
      ><button v-if="canExport" :disabled="!online" @click="downloadCsv">
        機材CSVを出力
      </button>
    </div>
    <div v-if="dashboard" class="company-overview">
      <article>
        <small>稼働ユーザー</small
        ><strong>{{ dashboard.company.active_users }}</strong
        ><span>{{ dashboard.company.organization_units }}組織</span>
      </article>
      <article>
        <small>管理機材</small
        ><strong>{{ dashboard.company.total_assets }}</strong
        ><span>取得総額 {{ yen(dashboard.company.total_asset_value) }}</span>
      </article>
      <article>
        <small>進行中の予約</small
        ><strong>{{ dashboard.company.active_reservations }}</strong
        ><span>予約済み・持出中・期限超過</span>
      </article>
    </div>
    <div v-if="dashboard" class="dashboard-chart-grid">
      <article class="panel">
        <span class="eyebrow">ASSET PORTFOLIO</span>
        <h2>機材状態の内訳</h2>
        <div
          v-for="item in dashboard.asset_statuses"
          :key="item.status"
          class="dashboard-bar"
        >
          <span>{{ item.status }}</span>
          <div>
            <i :style="{ width: `${(item.count / maxAssetStatus) * 100}%` }" />
          </div>
          <strong>{{ item.count }}</strong>
        </div>
      </article>
      <article class="panel">
        <span class="eyebrow">RESERVATION TREND</span>
        <h2>月別予約件数</h2>
        <div class="trend-bars">
          <div v-for="item in dashboard.reservation_trend" :key="item.month">
            <div>
              <i
                :style="{
                  height: `${Math.max((item.count / maxReservationTrend) * 100, 8)}%`,
                }"
              />
            </div>
            <strong>{{ item.count }}</strong
            ><small>{{ item.month.slice(5) }}月</small>
          </div>
        </div>
      </article>
    </div>
    <div class="metric-grid">
      <article
        v-for="([label, value, hint], index) in cards"
        :key="label"
        :class="{ warning: index < 5 && value > 0 }"
      >
        <small>{{ hint }}</small
        ><strong>{{ value }}</strong
        ><span>{{ label }}</span>
      </article>
    </div>
    <div class="operations-layout">
      <article class="panel">
        <span class="eyebrow">NOTIFICATIONS</span>
        <h2>通知</h2>
        <div
          v-for="item in notifications"
          :key="item.id"
          class="notification-row"
          :class="{ unread: !item.read_at }"
        >
          <div>
            <strong>{{ item.message }}</strong
            ><small>{{ item.notification_date }}</small>
          </div>
          <button
            v-if="!item.read_at"
            :disabled="busy || !online"
            @click="markRead(item)"
          >
            既読
          </button>
        </div>
        <p v-if="notifications.length === 0" class="message">
          通知はありません。
        </p>
      </article>
      <article class="panel">
        <span class="eyebrow">BUDGET WATCH</span>
        <h2>予算残額</h2>
        <div
          v-for="item in dashboard?.budgets ?? []"
          :key="item.id"
          class="budget-watch"
        >
          <strong>{{ item.name }}</strong
          ><span
            >{{ yen(item.remaining_amount) }} / {{ yen(item.amount) }}</span
          >
        </div>
        <span class="eyebrow">UPCOMING RETURNS</span>
        <h2>今後の返却</h2>
        <div
          v-for="item in dashboard?.upcoming_returns ?? []"
          :key="item.id"
          class="budget-watch"
        >
          <strong>{{ item.project_name }}</strong
          ><span>{{ item.destination }} · {{ item.ends_at.slice(0, 10) }}</span>
        </div>
        <span class="eyebrow">MY SCHEDULE</span>
        <h2>自分の直近予定</h2>
        <div v-for="item in myReservations" :key="item.id" class="budget-watch">
          <strong>{{ item.project_code }} {{ item.project_name }}</strong>
          <span
            >{{ item.destination }} · {{ item.starts_at.slice(0, 10) }}〜{{
              item.ends_at.slice(0, 10)
            }}</span
          >
        </div>
        <p v-if="myReservations.length === 0" class="message">
          直近の予定はありません。
        </p>
      </article>
    </div>
    <article class="panel global-search">
      <span class="eyebrow">GLOBAL SEARCH</span>
      <h2>横断検索</h2>
      <form @submit.prevent="search">
        <input
          v-model="searchTerm"
          type="search"
          placeholder="機材ID、名称、製造番号、案件、場所（2文字以上）"
        /><button class="primary" :disabled="busy">検索</button>
      </form>
      <div v-if="searchResult" class="search-results">
        <section>
          <h3>機材</h3>
          <p v-for="item in searchResult.assets" :key="item.id">
            <code>{{ item.asset_code }}</code> {{ item.name }}
            <small
              >{{ item.location_name ?? "場所未設定" }} /
              {{ item.status }}</small
            >
          </p>
        </section>
        <section>
          <h3>案件</h3>
          <p v-for="item in searchResult.projects" :key="item.id">
            <code>{{ item.project_code }}</code> {{ item.name }}
            <small>{{ item.shooting_location }}</small>
          </p>
        </section>
        <section>
          <h3>場所</h3>
          <p v-for="item in searchResult.locations" :key="item.id">
            <code>{{ item.location_code }}</code> {{ item.name }}
          </p>
        </section>
      </div>
    </article>
  </section>
</template>
