<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";

import { apiPost, apiRequest } from "./api.js";

defineProps<{ online: boolean }>();
interface Project {
  id: number;
  project_code: string;
  name: string;
  shooting_location: string;
  starts_at: string;
  ends_at: string;
}
interface Asset {
  id: number;
  asset_code: string;
  name: string;
  status: string;
  location_name: string | null;
}
interface Reservation {
  id: number;
  project_name: string;
  destination: string;
  starts_at: string;
  ends_at: string;
  status: string;
  asset_codes: string | null;
  version: number;
}

const projects = ref<Project[]>([]);
const assets = ref<Asset[]>([]);
const reservations = ref<Reservation[]>([]);
const selectedAssetIds = ref<number[]>([]);
const month = ref(new Date().toISOString().slice(0, 7));
const busy = ref(false);
const message = ref("");
const error = ref("");
const project = reactive({
  project_code: "",
  name: "",
  shooting_location: "",
  starts_at: "",
  ends_at: "",
  notes: "",
});
const reservation = reactive({
  project_id: null as number | null,
  destination: "",
  starts_at: "",
  ends_at: "",
  notes: "",
});

const calendarItems = computed(() =>
  reservations.value
    .filter((item) => item.starts_at.slice(0, 7) === month.value)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
);
const toUtc = (value: string) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.valueOf()))
    throw new Error("開始・終了日時を入力してください。");
  return date.toISOString();
};
const formatDate = (value: string) =>
  new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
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
  const [projectPage, assetPage, reservationPage] = await Promise.all([
    apiRequest<{ items: Project[] }>("/api/v1/projects"),
    apiRequest<{ items: Asset[] }>(
      "/api/v1/assets?page_size=100&status=available",
    ),
    apiRequest<{ items: Reservation[] }>("/api/v1/reservations"),
  ]);
  projects.value = projectPage.items;
  assets.value = assetPage.items;
  reservations.value = reservationPage.items;
};
const createProject = () =>
  run(async () => {
    await apiPost("/api/v1/projects", {
      ...project,
      starts_at: toUtc(project.starts_at),
      ends_at: toUtc(project.ends_at),
    });
    Object.assign(project, {
      project_code: "",
      name: "",
      shooting_location: "",
      starts_at: "",
      ends_at: "",
      notes: "",
    });
    message.value = "撮影案件を登録しました。";
    await load();
  });
const createReservation = () =>
  run(async () => {
    if (!reservation.project_id)
      throw new Error("撮影案件を選択してください。");
    if (selectedAssetIds.value.length === 0)
      throw new Error("機材を一つ以上選択してください。");
    await apiPost("/api/v1/reservations", {
      ...reservation,
      starts_at: toUtc(reservation.starts_at),
      ends_at: toUtc(reservation.ends_at),
      asset_ids: selectedAssetIds.value,
    });
    Object.assign(reservation, {
      project_id: null,
      destination: "",
      starts_at: "",
      ends_at: "",
      notes: "",
    });
    selectedAssetIds.value = [];
    message.value = "機材予約を確定しました。";
    await load();
  });
const cancelReservation = (item: Reservation) =>
  run(async () => {
    const reason = window.prompt("予約を取り消す理由を入力してください。");
    if (!reason) return;
    await apiPost(`/api/v1/reservations/${item.id}/cancel`, {
      version: item.version,
      reason,
    });
    message.value = "予約を取り消しました。";
    await load();
  });
onMounted(() => run(load));
</script>

<template>
  <section class="reservation-view">
    <div class="catalog-heading">
      <span class="eyebrow">PROJECTS & RESERVATIONS</span>
      <h2>撮影案件・機材予約</h2>
      <p>
        予約承認は不要です。親機材と付属品を展開し、重複予約を自動的に拒否します。
      </p>
    </div>
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>
    <div class="reservation-layout">
      <div class="reservation-forms">
        <article class="panel compact-form">
          <span class="eyebrow">NEW PROJECT</span>
          <h2>撮影案件を登録</h2>
          <form @submit.prevent="createProject">
            <div class="form-columns">
              <label
                >案件コード<input
                  v-model="project.project_code"
                  required
                  placeholder="PJ-2026-002" /></label
              ><label>案件名<input v-model="project.name" required /></label>
            </div>
            <label>撮影場所<input v-model="project.shooting_location" /></label>
            <div class="form-columns">
              <label
                >開始<input
                  v-model="project.starts_at"
                  type="datetime-local"
                  required /></label
              ><label
                >終了<input
                  v-model="project.ends_at"
                  type="datetime-local"
                  required
              /></label>
            </div>
            <button class="primary" :disabled="busy || !online">
              案件を登録
            </button>
          </form>
        </article>
        <article class="panel compact-form">
          <span class="eyebrow">NEW RESERVATION</span>
          <h2>機材を予約</h2>
          <form @submit.prevent="createReservation">
            <label
              >撮影案件<select v-model="reservation.project_id" required>
                <option :value="null">選択してください</option>
                <option
                  v-for="item in projects"
                  :key="item.id"
                  :value="item.id"
                >
                  {{ item.project_code }} / {{ item.name }}
                </option>
              </select></label
            ><label
              >持出先<input v-model="reservation.destination" required
            /></label>
            <div class="form-columns">
              <label
                >利用開始<input
                  v-model="reservation.starts_at"
                  type="datetime-local"
                  required /></label
              ><label
                >返却期限<input
                  v-model="reservation.ends_at"
                  type="datetime-local"
                  required
              /></label>
            </div>
            <fieldset>
              <legend>予約機材（個体単位）</legend>
              <label
                v-for="asset in assets"
                :key="asset.id"
                class="asset-choice"
                ><input
                  v-model="selectedAssetIds"
                  type="checkbox"
                  :value="asset.id"
                /><span
                  ><code>{{ asset.asset_code }}</code> {{ asset.name }}</span
                ><small>{{ asset.location_name }}</small></label
              >
            </fieldset>
            <button class="primary" :disabled="busy || !online">
              競合確認して予約確定
            </button>
          </form>
        </article>
      </div>
      <article class="panel reservation-calendar">
        <div class="panel-head">
          <div>
            <span class="eyebrow">CALENDAR</span>
            <h2>予約カレンダー</h2>
          </div>
          <input v-model="month" type="month" />
        </div>
        <p v-if="calendarItems.length === 0" class="message">
          この月の予約はありません。
        </p>
        <div class="calendar-list">
          <article
            v-for="item in calendarItems"
            :key="item.id"
            class="calendar-event"
            :class="`calendar-event--${item.status}`"
          >
            <time>{{ formatDate(item.starts_at) }}</time>
            <div>
              <strong>{{ item.project_name }}</strong>
              <p>{{ item.destination }}</p>
              <small>{{ item.asset_codes ?? "機材なし" }}</small>
            </div>
            <span>{{ item.status }}</span
            ><button
              v-if="
                item.status === 'reserved' &&
                item.starts_at > new Date().toISOString()
              "
              :disabled="busy || !online"
              @click="cancelReservation(item)"
            >
              取消
            </button>
          </article>
        </div>
      </article>
    </div>
  </section>
</template>
