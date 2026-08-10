<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import { apiRequest } from "./api.js";

const props = defineProps<{ online: boolean; roles: string[] }>();
interface Budget {
  id: number;
  fiscal_year: number;
  department_name: string | null;
  name: string;
  amount: number;
  reserved_amount: number;
  spent_amount: number;
  remaining_amount: number;
}
interface Maintenance {
  vendor_name: string;
  record_count: number;
  estimated_cost: number;
  actual_cost: number;
  active_count: number;
}
interface Stocktake {
  id: number;
  location_name: string;
  status: string;
  baseline_at: string;
  completed_at: string | null;
  expected_count: number;
  confirmed_count: number;
  unresolved_discrepancy_count: number;
}
const budgets = ref<Budget[]>([]);
const maintenance = ref<Maintenance[]>([]);
const stocktakes = ref<Stocktake[]>([]);
const error = ref("");
const busy = ref(false);
const has = (...roles: string[]) =>
  props.roles.some((role) => roles.includes(role));
const canBudget = computed(() => has("admin", "purchaser_approver", "auditor"));
const canMaintenance = computed(() => has("admin", "asset_manager", "auditor"));
const canStocktake = computed(() => has("admin", "asset_manager", "auditor"));
const yen = (value: number) => `${value.toLocaleString("ja-JP")}円`;
const load = async () => {
  busy.value = true;
  error.value = "";
  try {
    const [budgetData, maintenanceData, stocktakeData] = await Promise.all([
      canBudget.value
        ? apiRequest<{ items: Budget[] }>("/api/v1/reports/budgets")
        : Promise.resolve({ items: [] as Budget[] }),
      canMaintenance.value
        ? apiRequest<{ items: Maintenance[] }>(
            "/api/v1/reports/maintenance-costs",
          )
        : Promise.resolve({ items: [] as Maintenance[] }),
      canStocktake.value
        ? apiRequest<{ items: Stocktake[] }>("/api/v1/reports/stocktakes")
        : Promise.resolve({ items: [] as Stocktake[] }),
    ]);
    budgets.value = budgetData.items;
    maintenance.value = maintenanceData.items;
    stocktakes.value = stocktakeData.items;
  } catch (cause) {
    error.value =
      cause instanceof Error
        ? cause.message
        : "レポートを取得できませんでした。";
  } finally {
    busy.value = false;
  }
};
const download = async (path: string, filename: string) => {
  try {
    const response = await fetch(path, { credentials: "include" });
    if (!response.ok) throw new Error("CSVを出力できませんでした。");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : "CSVを出力できませんでした。";
  }
};
onMounted(load);
</script>
<template>
  <section class="reports-view">
    <div class="catalog-heading">
      <span class="eyebrow">REPORTS & EXPORTS</span>
      <h2>業務レポート</h2>
      <p>予算、修理費、棚卸差異を集計し、CSVとして出力できます。</p>
    </div>
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <div class="operations-actions">
      <button :disabled="busy" @click="load">更新</button
      ><button
        v-if="has('admin', 'asset_manager', 'auditor')"
        :disabled="!online"
        @click="download('/api/v1/reports/assets.csv', 'cinegu-assets.csv')"
      >
        機材台帳CSV
      </button>
    </div>
    <div class="report-grid">
      <article v-if="canBudget" class="panel">
        <div class="panel-head">
          <div>
            <span class="eyebrow">BUDGET SUMMARY</span>
            <h2>予算利用</h2>
          </div>
          <button
            :disabled="!online"
            @click="
              download('/api/v1/reports/budgets.csv', 'cinegu-budgets.csv')
            "
          >
            CSV
          </button>
        </div>
        <div v-for="item in budgets" :key="item.id" class="report-row">
          <strong>{{ item.fiscal_year }}年度 {{ item.name }}</strong
          ><small>{{ item.department_name ?? "部門未設定" }}</small
          ><span
            >予算 {{ yen(item.amount) }} / 予約
            {{ yen(item.reserved_amount) }} / 使用
            {{ yen(item.spent_amount) }} / 残
            {{ yen(item.remaining_amount) }}</span
          >
        </div>
        <p v-if="!budgets.length" class="message">予算データはありません。</p>
      </article>
      <article v-if="canMaintenance" class="panel">
        <div class="panel-head">
          <div>
            <span class="eyebrow">MAINTENANCE COST</span>
            <h2>修理費集計</h2>
          </div>
          <button
            :disabled="!online"
            @click="
              download(
                '/api/v1/reports/maintenance-costs.csv',
                'cinegu-maintenance-costs.csv',
              )
            "
          >
            CSV
          </button>
        </div>
        <div
          v-for="item in maintenance"
          :key="item.vendor_name"
          class="report-row"
        >
          <strong>{{ item.vendor_name }}</strong
          ><small
            >記録 {{ item.record_count }}件 / 対応中
            {{ item.active_count }}件</small
          ><span
            >見積 {{ yen(item.estimated_cost) }} / 実費
            {{ yen(item.actual_cost) }}</span
          >
        </div>
        <p v-if="!maintenance.length" class="message">
          修理費データはありません。
        </p>
      </article>
      <article v-if="canStocktake" class="panel report-wide">
        <div class="panel-head">
          <div>
            <span class="eyebrow">STOCKTAKE RESULT</span>
            <h2>棚卸結果</h2>
          </div>
          <button
            :disabled="!online"
            @click="
              download(
                '/api/v1/reports/stocktakes.csv',
                'cinegu-stocktakes.csv',
              )
            "
          >
            CSV
          </button>
        </div>
        <div v-for="item in stocktakes" :key="item.id" class="report-row">
          <strong
            >#{{ item.id }} {{ item.location_name }} / {{ item.status }}</strong
          ><small>基準 {{ item.baseline_at.slice(0, 10) }}</small
          ><span
            >予定 {{ item.expected_count }} / 確認 {{ item.confirmed_count }} /
            未解消差異 {{ item.unresolved_discrepancy_count }}</span
          >
        </div>
        <p v-if="!stocktakes.length" class="message">
          棚卸データはありません。
        </p>
      </article>
    </div>
  </section>
</template>
