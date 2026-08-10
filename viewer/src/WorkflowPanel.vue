<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import { apiPost, apiRequest, newIdempotencyKey } from "./api.js";

defineProps<{ online: boolean; mode: "checkout" | "stocktake" }>();

interface Reservation {
  id: number;
  project_name: string;
  destination: string;
  status: string;
  asset_codes: string | null;
}
interface Location {
  id: number;
  location_code: string;
  name: string;
}
interface Stocktake {
  id: number;
  location_name: string;
  status: string;
  expected_count: number;
  confirmed_count: number;
}
interface StocktakeDetail {
  id: number;
  status: string;
  expected_assets: Array<{ asset_code: string; name: string; result: string }>;
  discrepancies: Array<{
    id: number;
    discrepancy_type: string;
    resolution: string | null;
  }>;
}

const reservations = ref<Reservation[]>([]);
const locations = ref<Location[]>([]);
const stocktakes = ref<Stocktake[]>([]);
const selectedReservationId = ref<number | null>(null);
const checkoutCodes = ref("");
const returnReservationId = ref<number | null>(null);
const returnCode = ref("");
const returnCondition = ref("good");
const returnLocationId = ref<number | null>(null);
const stocktakeLocationId = ref<number | null>(null);
const activeStocktake = ref<StocktakeDetail | null>(null);
const scanCode = ref("");
const message = ref("");
const error = ref("");
const busy = ref(false);

const selectedReservation = computed(() =>
  reservations.value.find((item) => item.id === selectedReservationId.value),
);
const splitCodes = (value: string) => [
  ...new Set(
    value
      .split(/[\s,]+/)
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean),
  ),
];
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
  const [reservationPage, locationRows, stocktakePage] = await Promise.all([
    apiRequest<{ items: Reservation[] }>("/api/v1/reservations"),
    apiRequest<Location[]>("/api/v1/locations"),
    apiRequest<{ items: Stocktake[] }>("/api/v1/stocktakes"),
  ]);
  reservations.value = reservationPage.items;
  locations.value = locationRows;
  stocktakes.value = stocktakePage.items;
};
const checkout = () =>
  run(async () => {
    if (!selectedReservationId.value)
      throw new Error("予約を選択してください。");
    const codes = splitCodes(checkoutCodes.value);
    await apiPost(
      "/api/v1/checkouts",
      { reservation_id: selectedReservationId.value, asset_codes: codes },
      newIdempotencyKey(),
    );
    message.value = "持出を確定しました。";
    checkoutCodes.value = "";
    await load();
  });
const returnAsset = () =>
  run(async () => {
    if (!returnReservationId.value) throw new Error("予約を選択してください。");
    await apiPost(
      "/api/v1/returns",
      {
        reservation_id: returnReservationId.value,
        inspections: [
          {
            asset_code: returnCode.value.trim().toUpperCase(),
            condition_status: returnCondition.value,
            operation_checked: returnCondition.value !== "missing",
            location_id:
              returnCondition.value === "missing"
                ? undefined
                : returnLocationId.value,
          },
        ],
      },
      newIdempotencyKey(),
    );
    message.value = "返却検品を記録しました。";
    returnCode.value = "";
    await load();
  });
const startStocktake = () =>
  run(async () => {
    if (!stocktakeLocationId.value)
      throw new Error("棚卸場所を選択してください。");
    const result = await apiPost<{ id: number }>("/api/v1/stocktakes", {
      location_id: stocktakeLocationId.value,
    });
    message.value = "棚卸を開始しました。";
    await load();
    await openStocktake(result.id);
  });
const openStocktake = async (id: number) => {
  activeStocktake.value = await apiRequest<StocktakeDetail>(
    `/api/v1/stocktakes/${id}`,
  );
};
const scan = () =>
  run(async () => {
    if (!activeStocktake.value) return;
    const result = await apiPost<{ result_type: string }>(
      `/api/v1/stocktakes/${activeStocktake.value.id}/scans`,
      { asset_code: scanCode.value },
    );
    message.value = `読取結果: ${result.result_type}`;
    scanCode.value = "";
    await openStocktake(activeStocktake.value.id);
    await load();
  });
const resolve = (id: number) =>
  run(async () => {
    if (!activeStocktake.value) return;
    const reason = window.prompt(
      "差異の確認結果・解消理由を入力してください。",
    );
    if (!reason) return;
    await apiPost(
      `/api/v1/stocktakes/${activeStocktake.value.id}/discrepancies/${id}/resolve`,
      { resolution: reason },
    );
    await openStocktake(activeStocktake.value.id);
  });
const complete = () =>
  run(async () => {
    if (!activeStocktake.value) return;
    await apiPost(
      `/api/v1/stocktakes/${activeStocktake.value.id}/complete`,
      {},
      newIdempotencyKey(),
    );
    message.value = "棚卸を確定しました。";
    await openStocktake(activeStocktake.value.id);
    await load();
  });

onMounted(() => run(load));
</script>

<template>
  <section class="workflow-grid">
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>
    <article v-if="mode === 'checkout'" class="panel workflow-card">
      <span class="eyebrow">CHECKOUT</span>
      <h2>予約機材の持出</h2>
      <label
        >予約<select v-model="selectedReservationId">
          <option :value="null">選択してください</option>
          <option
            v-for="item in reservations.filter((r) => r.status === 'reserved')"
            :key="item.id"
            :value="item.id"
          >
            {{ item.project_name }} / {{ item.destination }}
          </option>
        </select></label
      >
      <small v-if="selectedReservation"
        >予定: {{ selectedReservation.asset_codes ?? "なし" }}</small
      >
      <label
        >読み取った機材ID<textarea
          v-model="checkoutCodes"
          rows="4"
          placeholder="CG-000001&#10;CG-000002"
        />
      </label>
      <button class="primary" :disabled="busy || !online" @click="checkout">
        持出を確定
      </button>
    </article>
    <article v-if="mode === 'checkout'" class="panel workflow-card">
      <span class="eyebrow">RETURN</span>
      <h2>個体の返却検品</h2>
      <label
        >持出中の予約<select v-model="returnReservationId">
          <option :value="null">選択してください</option>
          <option
            v-for="item in reservations.filter((r) =>
              ['checked_out', 'overdue'].includes(r.status),
            )"
            :key="item.id"
            :value="item.id"
          >
            {{ item.project_name }}
          </option>
        </select></label
      >
      <label
        >機材ID<input v-model="returnCode" placeholder="CG-000001"
      /></label>
      <label
        >状態<select v-model="returnCondition">
          <option value="good">正常</option>
          <option value="damaged">破損</option>
          <option value="missing">欠品</option>
        </select></label
      >
      <label v-if="returnCondition !== 'missing'"
        >返却場所<select v-model="returnLocationId">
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
      <button class="primary" :disabled="busy || !online" @click="returnAsset">
        返却を記録
      </button>
    </article>
    <article
      v-if="mode === 'stocktake'"
      class="panel workflow-card workflow-card--wide"
    >
      <div class="panel-head">
        <div>
          <span class="eyebrow">STOCKTAKE</span>
          <h2>場所別棚卸</h2>
        </div>
        <div class="inline-form">
          <select v-model="stocktakeLocationId">
            <option :value="null">場所を選択</option>
            <option
              v-for="location in locations"
              :key="location.id"
              :value="location.id"
            >
              {{ location.name }}
            </option></select
          ><button :disabled="busy || !online" @click="startStocktake">
            棚卸開始
          </button>
        </div>
      </div>
      <div class="stocktake-layout">
        <div class="stocktake-list">
          <button
            v-for="item in stocktakes"
            :key="item.id"
            class="stocktake-item"
            @click="openStocktake(item.id)"
          >
            <strong>{{ item.location_name }}</strong
            ><span
              >{{ item.status }} · {{ item.confirmed_count }}/{{
                item.expected_count
              }}</span
            >
          </button>
        </div>
        <div v-if="activeStocktake" class="stocktake-detail">
          <div class="inline-form">
            <input
              v-model="scanCode"
              placeholder="QRまたは機材ID"
              @keyup.enter="scan"
            /><button
              :disabled="
                busy || !online || activeStocktake.status === 'completed'
              "
              @click="scan"
            >
              読み取る
            </button>
          </div>
          <ul>
            <li
              v-for="asset in activeStocktake.expected_assets"
              :key="asset.asset_code"
            >
              <code>{{ asset.asset_code }}</code> {{ asset.name }}
              <span>{{ asset.result }}</span>
            </li>
          </ul>
          <div
            v-if="
              activeStocktake.discrepancies.some((item) => !item.resolution)
            "
            class="discrepancies"
          >
            <strong>未解消の差異</strong
            ><button
              v-for="item in activeStocktake.discrepancies.filter(
                (row) => !row.resolution,
              )"
              :key="item.id"
              @click="resolve(item.id)"
            >
              {{ item.discrepancy_type }}を解消
            </button>
          </div>
          <button
            class="primary"
            :disabled="
              busy || !online || activeStocktake.status === 'completed'
            "
            @click="complete"
          >
            差異確認後に確定
          </button>
        </div>
      </div>
    </article>
  </section>
</template>
