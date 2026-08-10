<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";

import { apiPost, apiRequest, newIdempotencyKey } from "./api.js";

const props = defineProps<{ online: boolean; roles: string[] }>();

interface Asset {
  id: number;
  asset_code: string;
  name: string;
  status: string;
  location_name: string | null;
}
interface Location {
  id: number;
  name: string;
}
interface Maintenance {
  id: number;
  asset_id: number;
  asset_code: string;
  asset_name: string;
  status: string;
  vendor_name: string;
  symptom: string;
  resolution: string;
  estimated_cost: number | null;
  actual_cost: number | null;
  opened_at: string;
}
interface Incident {
  id: number;
  asset_id: number;
  asset_code: string;
  asset_name: string;
  incident_type: string;
  occurred_at: string;
  location_text: string;
  description: string;
  resolved_at: string | null;
}
interface Alert {
  id: number;
  asset_code: string;
  name: string;
  status: string;
  warranty_expires_on: string | null;
  insurance_expires_on: string | null;
  next_inspection_on: string | null;
  overdue: boolean;
}

const canManage = computed(() =>
  props.roles.some((role) => ["admin", "asset_manager"].includes(role)),
);
const assets = ref<Asset[]>([]);
const locations = ref<Location[]>([]);
const maintenance = ref<Maintenance[]>([]);
const incidents = ref<Incident[]>([]);
const alerts = ref<Alert[]>([]);
const completing = ref<Maintenance | null>(null);
const busy = ref(false);
const error = ref("");
const message = ref("");
const maintenanceForm = reactive({
  asset_id: null as number | null,
  vendor_name: "",
  symptom: "",
  estimated_cost: null as number | null,
});
const incidentForm = reactive({
  asset_id: null as number | null,
  incident_type: "damaged",
  description: "",
  location_text: "",
  location_id: null as number | null,
});
const completionForm = reactive({
  location_id: null as number | null,
  resolution: "",
  actual_cost: null as number | null,
  next_inspection_on: "",
});
const yen = (amount: number | null) =>
  amount === null ? "未入力" : `${amount.toLocaleString("ja-JP")}円`;
const state = (value: string) =>
  ({
    in_progress: "対応中",
    completed: "完了",
    open: "受付",
    damaged: "破損",
    lost: "紛失",
    stolen: "盗難",
    found: "発見",
  })[value] ?? value;
const date = (value: string) =>
  new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium" }).format(
    new Date(value),
  );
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
  const [assetPage, locationRows, maintenancePage, incidentPage, alertPage] =
    await Promise.all([
      apiRequest<{ items: Asset[] }>("/api/v1/assets?page_size=100"),
      apiRequest<Location[]>("/api/v1/locations"),
      apiRequest<{ items: Maintenance[] }>("/api/v1/maintenance"),
      apiRequest<{ items: Incident[] }>("/api/v1/incidents"),
      apiRequest<{ items: Alert[] }>("/api/v1/maintenance/alerts"),
    ]);
  assets.value = assetPage.items;
  locations.value = locationRows;
  maintenance.value = maintenancePage.items;
  incidents.value = incidentPage.items;
  alerts.value = alertPage.items;
};
const openMaintenance = () =>
  run(async () => {
    if (!maintenanceForm.asset_id) throw new Error("機材を選択してください。");
    await apiPost("/api/v1/maintenance", maintenanceForm, newIdempotencyKey());
    Object.assign(maintenanceForm, {
      asset_id: null,
      vendor_name: "",
      symptom: "",
      estimated_cost: null,
    });
    message.value = "修理・点検への搬出を記録しました。";
    await load();
  });
const beginComplete = (item: Maintenance) => {
  completing.value = item;
  Object.assign(completionForm, {
    location_id: null,
    resolution: "",
    actual_cost: null,
    next_inspection_on: "",
  });
};
const complete = () =>
  run(async () => {
    if (!completing.value || !completionForm.location_id)
      throw new Error("返却場所を選択してください。");
    await apiPost(
      `/api/v1/maintenance/${completing.value.id}/complete`,
      {
        ...completionForm,
        next_inspection_on: completionForm.next_inspection_on || undefined,
      },
      newIdempotencyKey(),
    );
    message.value = `${completing.value.asset_code} の保守を完了しました。`;
    completing.value = null;
    await load();
  });
const reportIncident = () =>
  run(async () => {
    if (!incidentForm.asset_id) throw new Error("機材を選択してください。");
    if (incidentForm.incident_type === "found" && !incidentForm.location_id)
      throw new Error("発見時は所在場所を選択してください。");
    await apiPost("/api/v1/incidents", incidentForm, newIdempotencyKey());
    Object.assign(incidentForm, {
      asset_id: null,
      incident_type: "damaged",
      description: "",
      location_text: "",
      location_id: null,
    });
    message.value = "事故・異常を記録しました。";
    await load();
  });

onMounted(() => run(load));
</script>

<template>
  <section class="maintenance-view">
    <div class="catalog-heading">
      <span class="eyebrow">MAINTENANCE & INCIDENTS</span>
      <h2>保守・事故管理</h2>
      <p>
        点検期限、保証・保険期限、修理履歴、破損・紛失・発見を個体ごとに追跡します。
      </p>
    </div>
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>

    <article class="panel alert-panel">
      <div class="panel-head">
        <div>
          <span class="eyebrow">ATTENTION</span>
          <h2>要確認の機材</h2>
        </div>
        <button type="button" :disabled="busy" @click="run(load)">更新</button>
      </div>
      <div v-if="alerts.length" class="alert-list">
        <div
          v-for="item in alerts"
          :key="item.id"
          :class="{ overdue: item.overdue }"
        >
          <strong>{{ item.asset_code }} {{ item.name }}</strong
          ><span>{{ state(item.status) }}</span
          ><small v-if="item.next_inspection_on"
            >点検: {{ item.next_inspection_on }}</small
          ><small v-if="item.warranty_expires_on"
            >保証: {{ item.warranty_expires_on }}</small
          ><small v-if="item.insurance_expires_on"
            >保険: {{ item.insurance_expires_on }}</small
          >
        </div>
      </div>
      <p v-else class="message">
        期限超過・期限接近・修理中・事故中の機材はありません。
      </p>
    </article>

    <div class="maintenance-layout">
      <article class="panel compact-form incident-form">
        <span class="eyebrow">INCIDENT REPORT</span>
        <h2>事故・異常を報告</h2>
        <form @submit.prevent="reportIncident">
          <label
            >機材<select v-model="incidentForm.asset_id" required>
              <option :value="null">選択</option>
              <option v-for="item in assets" :key="item.id" :value="item.id">
                {{ item.asset_code }} / {{ item.name }}（{{
                  state(item.status)
                }}）
              </option>
            </select></label
          >
          <label
            >種別<select v-model="incidentForm.incident_type">
              <option value="damaged">破損</option>
              <option value="lost">紛失</option>
              <option value="stolen">盗難</option>
              <option value="found">発見</option>
            </select></label
          >
          <label
            >発生・発見場所（任意）<input v-model="incidentForm.location_text"
          /></label>
          <label v-if="incidentForm.incident_type === 'found'"
            >発見後の場所<select v-model="incidentForm.location_id">
              <option :value="null">選択</option>
              <option v-for="item in locations" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </select></label
          >
          <label
            >状況<input v-model="incidentForm.description" required
          /></label>
          <button class="primary" :disabled="busy || !online">
            報告を記録
          </button>
        </form>
      </article>

      <article v-if="canManage" class="panel compact-form maintenance-form">
        <span class="eyebrow">REPAIR & INSPECTION</span>
        <h2>修理・点検へ搬出</h2>
        <form @submit.prevent="openMaintenance">
          <label
            >機材<select v-model="maintenanceForm.asset_id" required>
              <option :value="null">選択</option>
              <option
                v-for="item in assets.filter((assetItem) =>
                  ['available', 'damaged'].includes(assetItem.status),
                )"
                :key="item.id"
                :value="item.id"
              >
                {{ item.asset_code }} / {{ item.name }}
              </option>
            </select></label
          >
          <label
            >修理先・点検先<input
              v-model="maintenanceForm.vendor_name"
              placeholder="例: メーカーサービスセンター"
          /></label>
          <label
            >症状・点検内容<textarea
              v-model="maintenanceForm.symptom"
              rows="3"
              required
            />
          </label>
          <label
            >見積費用（円、任意）<input
              v-model.number="maintenanceForm.estimated_cost"
              type="number"
              min="0"
          /></label>
          <button class="primary" :disabled="busy || !online">
            搬出を記録
          </button>
        </form>
      </article>
    </div>

    <div class="maintenance-layout">
      <article class="panel maintenance-records">
        <span class="eyebrow">REPAIR HISTORY</span>
        <h2>保守記録</h2>
        <div v-for="item in maintenance" :key="item.id" class="record-row">
          <div>
            <span class="status">{{ state(item.status) }}</span
            ><strong>{{ item.asset_code }} / {{ item.asset_name }}</strong
            ><small
              >{{ item.vendor_name || "修理先未設定" }} ·
              {{ date(item.opened_at) }}</small
            >
            <p>{{ item.symptom }}</p>
          </div>
          <div>
            <small>見積 {{ yen(item.estimated_cost) }}</small
            ><small v-if="item.actual_cost !== null"
              >実費 {{ yen(item.actual_cost) }}</small
            ><button
              v-if="canManage && ['open', 'in_progress'].includes(item.status)"
              :disabled="busy || !online"
              @click="beginComplete(item)"
            >
              完了処理
            </button>
          </div>
        </div>
        <p v-if="maintenance.length === 0" class="message">
          保守記録はありません。
        </p>
        <form
          v-if="completing"
          class="completion-form"
          @submit.prevent="complete"
        >
          <strong>{{ completing.asset_code }} の返却・完了処理</strong>
          <label
            >返却場所<select v-model="completionForm.location_id" required>
              <option :value="null">選択</option>
              <option v-for="item in locations" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </select></label
          >
          <label
            >処置内容・動作確認<textarea
              v-model="completionForm.resolution"
              rows="3"
              required
            />
          </label>
          <label
            >実費（円、任意）<input
              v-model.number="completionForm.actual_cost"
              type="number"
              min="0"
          /></label>
          <label
            >次回点検日（任意）<input
              v-model="completionForm.next_inspection_on"
              type="date"
          /></label>
          <div>
            <button class="primary" :disabled="busy || !online">
              完了を確定</button
            ><button type="button" @click="completing = null">取消</button>
          </div>
        </form>
      </article>
      <article class="panel incident-records">
        <span class="eyebrow">INCIDENT HISTORY</span>
        <h2>事故履歴</h2>
        <div v-for="item in incidents" :key="item.id" class="record-row">
          <div>
            <span class="status">{{ state(item.incident_type) }}</span
            ><strong>{{ item.asset_code }} / {{ item.asset_name }}</strong
            ><small
              >{{ date(item.occurred_at) }} {{ item.location_text }}</small
            >
            <p>{{ item.description }}</p>
          </div>
        </div>
        <p v-if="incidents.length === 0" class="message">
          事故履歴はありません。
        </p>
      </article>
    </div>
  </section>
</template>
