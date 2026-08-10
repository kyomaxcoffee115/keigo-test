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
interface ReservationAsset {
  asset_code: string;
  name: string;
  manufacturer: string;
  model_number: string;
  checked_out_at: string | null;
  returned_at: string | null;
}

const reservations = ref<Reservation[]>([]);
const selectedReservationId = ref<number | null>(null);
const reservationAssets = ref<ReservationAsset[]>([]);
const manualCode = ref("");
const scannerOpen = ref(false);
const busy = ref(false);
const message = ref("");
const error = ref("");

const pendingAssets = computed(() =>
  reservationAssets.value.filter((asset) => !asset.checked_out_at),
);
const checkedOutAssets = computed(() =>
  reservationAssets.value.filter(
    (asset) => asset.checked_out_at && !asset.returned_at,
  ),
);
const selectedReservation = computed(() =>
  reservations.value.find((item) => item.id === selectedReservationId.value),
);

const loadReservations = async () => {
  const page = await apiRequest<{ items: Reservation[] }>(
    "/api/v1/reservations",
  );
  reservations.value = page.items.filter((reservation) =>
    ["reserved", "checked_out"].includes(reservation.status),
  );
  if (
    selectedReservationId.value &&
    !reservations.value.some((item) => item.id === selectedReservationId.value)
  ) {
    selectedReservationId.value = null;
    reservationAssets.value = [];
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
const checkoutAsset = (assetCode: string) =>
  run(async () => {
    if (!selectedReservationId.value)
      throw new Error("先に持出対象の予約を選択してください。");
    const asset = pendingAssets.value.find(
      (item) => item.asset_code === assetCode,
    );
    if (!asset) throw new Error("この予約で未持出の機材ではありません。");
    await apiPost(
      "/api/v1/checkouts",
      { reservation_id: selectedReservationId.value, asset_codes: [assetCode] },
      newIdempotencyKey(),
    );
    message.value = `${asset.name}（${assetCode}）を持出確定しました。`;
    manualCode.value = "";
    await Promise.all([loadReservations(), loadReservationAssets()]);
  });
const submitManual = () => checkoutAsset(manualCode.value.trim().toUpperCase());
watch(selectedReservationId, () => {
  void loadReservationAssets().catch((cause) => {
    error.value =
      cause instanceof Error ? cause.message : "予約機材を取得できません。";
  });
});
void loadReservations().catch((cause) => {
  error.value =
    cause instanceof Error ? cause.message : "予約を取得できません。";
});
</script>

<template>
  <section class="workflow-grid">
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>
    <article class="panel workflow-card workflow-card--wide">
      <span class="eyebrow">CHECKOUT</span>
      <h2>予約機材の持出</h2>
      <p class="workflow-description">
        予約を選び、機材QRを読むとその個体だけを即時に持出確定します。
      </p>
      <label
        >持出対象の予約
        <select v-model="selectedReservationId">
          <option :value="null">選択してください</option>
          <option v-for="item in reservations" :key="item.id" :value="item.id">
            {{ item.project_code }} / {{ item.project_name }} /
            {{ item.destination }}
          </option>
        </select></label
      >
      <div v-if="selectedReservation" class="checkout-layout">
        <div class="scan-actions">
          <button
            class="primary"
            type="button"
            :disabled="busy || !online"
            @click="scannerOpen = true"
          >
            QRを読み取って持出確定
          </button>
          <div class="inline-form">
            <input
              v-model="manualCode"
              placeholder="CG-000001"
              @keyup.enter="submitManual"
            />
            <button
              type="button"
              :disabled="busy || !online"
              @click="submitManual"
            >
              IDで確定
            </button>
          </div>
          <small
            >読取後の確認ボタンは不要です。誤読時はエラーになり、持出は記録されません。</small
          >
        </div>
        <div class="workflow-asset-lists">
          <section>
            <h3>まだ持ち出していない機材（{{ pendingAssets.length }}）</h3>
            <p v-if="pendingAssets.length === 0" class="empty-state">
              全機材を持ち出しました。
            </p>
            <ul v-else>
              <li v-for="asset in pendingAssets" :key="asset.asset_code">
                <code>{{ asset.asset_code }}</code
                ><strong>{{ asset.name }}</strong
                ><span>{{ asset.manufacturer }} {{ asset.model_number }}</span>
              </li>
            </ul>
          </section>
          <section>
            <h3>読み取り・持出確定済み（{{ checkedOutAssets.length }}）</h3>
            <p v-if="checkedOutAssets.length === 0" class="empty-state">
              まだ読み取られていません。
            </p>
            <ul v-else>
              <li v-for="asset in checkedOutAssets" :key="asset.asset_code">
                <code>{{ asset.asset_code }}</code
                ><strong>{{ asset.name }}</strong
                ><span>持出確定済み</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </article>
    <QrScanner
      v-if="scannerOpen"
      @close="scannerOpen = false"
      @scanned="checkoutAsset"
    />
  </section>
</template>
