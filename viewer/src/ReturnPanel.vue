<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { apiPost, apiRequest, newIdempotencyKey } from "./api.js";
import QrScanner from "./QrScanner.vue";

defineProps<{ online: boolean }>();

interface Reservation {
  id: number;
  project_name: string;
  project_code: string;
  destination: string;
  status: string;
}
interface Location {
  id: number;
  name: string;
}
interface ReservationAsset {
  asset_code: string;
  name: string;
  checked_out_at: string | null;
  returned_at: string | null;
}
interface ReturnQueueItem {
  asset_code: string;
  name: string;
  condition_status: string;
  location_id: number | null;
}

const reservations = ref<Reservation[]>([]);
const locations = ref<Location[]>([]);
const selectedReservationId = ref<number | null>(null);
const reservationAssets = ref<ReservationAsset[]>([]);
const queuedAssets = ref<ReturnQueueItem[]>([]);
const defaultCondition = ref("good");
const defaultLocationId = ref<number | null>(null);
const manualCode = ref("");
const scannerOpen = ref(false);
const busy = ref(false);
const message = ref("");
const error = ref("");

const outstandingAssets = computed(() =>
  reservationAssets.value.filter(
    (asset) => asset.checked_out_at && !asset.returned_at,
  ),
);
const queuedCodes = computed(
  () => new Set(queuedAssets.value.map((item) => item.asset_code)),
);
const loadReservations = async () => {
  const page = await apiRequest<{ items: Reservation[] }>(
    "/api/v1/reservations",
  );
  reservations.value = page.items.filter((reservation) =>
    ["checked_out", "overdue"].includes(reservation.status),
  );
  if (
    selectedReservationId.value &&
    !reservations.value.some((item) => item.id === selectedReservationId.value)
  ) {
    selectedReservationId.value = null;
    reservationAssets.value = [];
    queuedAssets.value = [];
  }
};
const loadReservationAssets = async () => {
  if (!selectedReservationId.value) {
    reservationAssets.value = [];
    return;
  }
  reservationAssets.value = (
    await apiRequest<{ items: ReservationAsset[] }>(
      `/api/v1/reservations/${selectedReservationId.value}/assets`,
    )
  ).items;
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
const queueAsset = (assetCode: string) => {
  const asset = outstandingAssets.value.find(
    (item) => item.asset_code === assetCode,
  );
  if (!asset) {
    error.value = "この予約で持出中の機材ではありません。";
    return;
  }
  if (queuedCodes.value.has(assetCode)) {
    error.value = "この機材はすでに返却待ち一覧にあります。";
    return;
  }
  queuedAssets.value.push({
    asset_code: asset.asset_code,
    name: asset.name,
    condition_status: defaultCondition.value,
    location_id:
      defaultCondition.value === "missing" ? null : defaultLocationId.value,
  });
  manualCode.value = "";
  error.value = "";
  message.value = `${asset.name}を返却待ち一覧へ追加しました。`;
};
const applyDefaults = () => {
  queuedAssets.value.forEach((item) => {
    item.condition_status = defaultCondition.value;
    item.location_id =
      defaultCondition.value === "missing" ? null : defaultLocationId.value;
  });
};
const removeQueued = (assetCode: string) => {
  queuedAssets.value = queuedAssets.value.filter(
    (item) => item.asset_code !== assetCode,
  );
};
const submitReturns = () =>
  run(async () => {
    if (!selectedReservationId.value)
      throw new Error("予約を選択してください。");
    if (queuedAssets.value.length === 0)
      throw new Error("返却する機材をQRで読み取ってください。");
    if (
      queuedAssets.value.some(
        (item) => item.condition_status !== "missing" && !item.location_id,
      )
    )
      throw new Error("欠品以外の機材は返却場所を選択してください。");
    const returned = [...queuedAssets.value];
    const result = await apiPost<{
      remaining_asset_count: number;
      status: string;
    }>(
      "/api/v1/returns",
      {
        reservation_id: selectedReservationId.value,
        inspections: returned.map((item) => ({
          ...item,
          operation_checked: item.condition_status !== "missing",
        })),
      },
      newIdempotencyKey(),
    );
    queuedAssets.value = [];
    message.value = `返却を記録しました。残り持出中: ${result.remaining_asset_count}点`;
    await Promise.all([loadReservations(), loadReservationAssets()]);
  });
watch(selectedReservationId, () => {
  queuedAssets.value = [];
  void loadReservationAssets().catch((cause) => {
    error.value =
      cause instanceof Error ? cause.message : "予約機材を取得できません。";
  });
});
void Promise.all([
  loadReservations(),
  apiRequest<Location[]>("/api/v1/locations").then((rows) => {
    locations.value = rows;
  }),
]).catch((cause) => {
  error.value =
    cause instanceof Error ? cause.message : "返却情報を取得できません。";
});
</script>

<template>
  <section class="workflow-grid">
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>
    <article class="panel workflow-card workflow-card--wide">
      <span class="eyebrow">RETURN</span>
      <h2>返却検品</h2>
      <p class="workflow-description">
        予約を選び、返却する個体をQRで読み取ってから状態と返却場所を記録します。
      </p>
      <label
        >持出中の予約<select v-model="selectedReservationId">
          <option :value="null">選択してください</option>
          <option v-for="item in reservations" :key="item.id" :value="item.id">
            {{ item.project_code }} / {{ item.project_name }} /
            {{ item.destination }}
          </option>
        </select></label
      >
      <template v-if="selectedReservationId">
        <div class="return-defaults">
          <label
            >一括状態<select v-model="defaultCondition">
              <option value="good">正常</option>
              <option value="damaged">破損</option>
              <option value="missing">欠品</option>
            </select></label
          >
          <label v-if="defaultCondition !== 'missing'"
            >一括返却場所<select v-model="defaultLocationId">
              <option :value="null">選択してください</option>
              <option
                v-for="location in locations"
                :key="location.id"
                :value="location.id"
              >
                {{ location.name }}
              </option>
            </select></label
          >
          <button type="button" @click="applyDefaults">
            読取済み全件へ適用
          </button>
        </div>
        <div class="scan-actions">
          <button
            class="primary"
            type="button"
            :disabled="busy || !online"
            @click="scannerOpen = true"
          >
            QRを読み取る
          </button>
          <div class="inline-form">
            <input
              v-model="manualCode"
              placeholder="CG-000001"
              @keyup.enter="queueAsset(manualCode.trim().toUpperCase())"
            /><button
              type="button"
              @click="queueAsset(manualCode.trim().toUpperCase())"
            >
              IDを追加
            </button>
          </div>
        </div>
        <div class="workflow-asset-lists return-lists">
          <section>
            <h3>返却待ちの持出機材（{{ outstandingAssets.length }}）</h3>
            <p v-if="outstandingAssets.length === 0" class="empty-state">
              持出中の機材はありません。
            </p>
            <ul v-else>
              <li v-for="asset in outstandingAssets" :key="asset.asset_code">
                <code>{{ asset.asset_code }}</code
                ><strong>{{ asset.name }}</strong
                ><span>{{
                  queuedCodes.has(asset.asset_code) ? "読取済み" : "未読取"
                }}</span>
              </li>
            </ul>
          </section>
          <section>
            <h3>返却を記録する機材（{{ queuedAssets.length }}）</h3>
            <p v-if="queuedAssets.length === 0" class="empty-state">
              QRを読み取ると追加されます。
            </p>
            <ul v-else>
              <li
                v-for="asset in queuedAssets"
                :key="asset.asset_code"
                class="return-queue-item"
              >
                <code>{{ asset.asset_code }}</code
                ><strong>{{ asset.name }}</strong
                ><select v-model="asset.condition_status">
                  <option value="good">正常</option>
                  <option value="damaged">破損</option>
                  <option value="missing">欠品</option></select
                ><select
                  v-if="asset.condition_status !== 'missing'"
                  v-model="asset.location_id"
                >
                  <option :value="null">返却場所</option>
                  <option
                    v-for="location in locations"
                    :key="location.id"
                    :value="location.id"
                  >
                    {{ location.name }}
                  </option></select
                ><button type="button" @click="removeQueued(asset.asset_code)">
                  取り消す
                </button>
              </li>
            </ul>
          </section>
        </div>
        <button
          class="primary"
          type="button"
          :disabled="busy || !online || queuedAssets.length === 0"
          @click="submitReturns"
        >
          読取済み機材の返却を記録
        </button>
      </template>
    </article>
    <QrScanner
      v-if="scannerOpen"
      @close="scannerOpen = false"
      @scanned="queueAsset"
    />
  </section>
</template>
