<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";

import { apiPost, apiRequest, newIdempotencyKey } from "./api.js";

const props = defineProps<{
  online: boolean;
  permissions: string[];
  mode: "procurement" | "budgets";
}>();

interface Department {
  id: number;
  name: string;
}
interface Budget {
  id: number;
  name: string;
  fiscal_year: number;
  department_name: string;
  amount: number;
  reserved_amount: number;
  spent_amount: number;
  remaining_amount: number;
  comparison_group: string;
  cost_category: string;
  parameters_json: string;
}
interface Supplier {
  id: number;
  name: string;
  contact_name: string;
  contact_details: string;
  address: string;
  notes: string;
}
interface PlannedAsset {
  id: number;
  name: string;
  manufacturer: string;
  model_number: string;
  estimated_amount: number;
  receipt_status: "pending" | "received" | "rejected";
}
interface PurchaseRequest {
  id: number;
  purpose: string;
  budget_name: string;
  supplier_id: number | null;
  supplier_name: string | null;
  estimated_amount: number;
  status: string;
  planned_assets: PlannedAsset[];
}
interface PurchaseOrder {
  id: number;
  purchase_request_id: number;
  supplier_id: number;
  supplier_name: string;
  status: string;
  ordered_amount: number;
  expected_at: string | null;
}
interface Location {
  id: number;
  name: string;
}

const canManage = computed(() =>
  props.permissions.includes("procurement.manage"),
);
const canManageBudgets = computed(() =>
  props.permissions.includes("budgets.manage"),
);
const departments = ref<Department[]>([]);
const budgets = ref<Budget[]>([]);
const suppliers = ref<Supplier[]>([]);
const requests = ref<PurchaseRequest[]>([]);
const orders = ref<PurchaseOrder[]>([]);
const locations = ref<Location[]>([]);
const busy = ref(false);
const message = ref("");
const error = ref("");
const supplier = reactive({
  name: "",
  contact_name: "",
  contact_details: "",
  address: "",
  notes: "",
});
const budget = reactive({
  department_id: null as number | null,
  fiscal_year: new Date().getFullYear(),
  name: "",
  amount: 0,
  starts_on: `${new Date().getFullYear()}-04-01`,
  ends_on: `${new Date().getFullYear() + 1}-03-31`,
  comparison_group: "",
  cost_category: "",
  parameters: { region: "全社", priority: "standard" },
});
const purchaseRequest = reactive({
  budget_id: null as number | null,
  supplier_id: null as number | null,
  purpose: "",
  desired_date: "",
  planned_assets: [newPlannedAsset()],
});
const receipt = reactive({
  purchase_order_id: null as number | null,
  planned_asset_id: null as number | null,
  inspection_result: "passed",
  actual_amount: 0,
  location_id: null as number | null,
  serial_number: "",
  notes: "",
});

function newPlannedAsset() {
  return { name: "", manufacturer: "", model_number: "", estimated_amount: 0 };
}
const selectedOrder = computed(() =>
  orders.value.find((item) => item.id === receipt.purchase_order_id),
);
const budgetComparisons = computed(() => {
  const groups = new Map<string, Budget[]>();
  for (const item of budgets.value) {
    if (!item.comparison_group) continue;
    const group = groups.get(item.comparison_group) ?? [];
    group.push(item);
    groups.set(item.comparison_group, group);
  }
  return [...groups.entries()].map(([name, items]) => ({
    name,
    items: items.sort((a, b) => a.fiscal_year - b.fiscal_year),
    max: Math.max(...items.map((item) => item.amount), 1),
  }));
});
const receivableAssets = computed(() => {
  if (!selectedOrder.value) return [];
  return (
    requests.value.find(
      (item) => item.id === selectedOrder.value?.purchase_request_id,
    )?.planned_assets ?? []
  ).filter((item) => item.receipt_status === "pending");
});
const yen = (amount: number) => `${amount.toLocaleString("ja-JP")}円`;
const statusText = (status: string) =>
  ({
    submitted: "承認待ち",
    approved: "承認済み",
    rejected: "却下",
    ordered: "発注済み",
    partially_received: "一部入荷",
    received: "入荷完了",
  })[status] ?? status;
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
  if (props.mode === "budgets") {
    const [departmentRows, budgetPage] = await Promise.all([
      apiRequest<Department[]>("/api/v1/departments"),
      apiRequest<{ items: Budget[] }>("/api/v1/budgets"),
    ]);
    departments.value = departmentRows;
    budgets.value = budgetPage.items;
    return;
  }
  const [
    departmentRows,
    budgetPage,
    supplierPage,
    requestPage,
    orderPage,
    locationRows,
  ] = await Promise.all([
    apiRequest<Department[]>("/api/v1/departments"),
    apiRequest<{ items: Budget[] }>("/api/v1/budgets"),
    apiRequest<{ items: Supplier[] }>("/api/v1/suppliers"),
    apiRequest<{ items: PurchaseRequest[] }>("/api/v1/purchase-requests"),
    apiRequest<{ items: PurchaseOrder[] }>("/api/v1/purchase-orders"),
    apiRequest<Location[]>("/api/v1/locations"),
  ]);
  departments.value = departmentRows;
  budgets.value = budgetPage.items;
  suppliers.value = supplierPage.items;
  requests.value = requestPage.items;
  orders.value = orderPage.items;
  locations.value = locationRows;
};
const createSupplier = () =>
  run(async () => {
    const created = await apiPost<Supplier>("/api/v1/suppliers", supplier);
    purchaseRequest.supplier_id = created.id;
    supplier.name = "";
    supplier.contact_name = "";
    supplier.contact_details = "";
    supplier.address = "";
    supplier.notes = "";
    message.value = `${created.name}を仕入先として登録し、導入申請の仕入先へ設定しました。`;
    await load();
  });
const createBudget = () =>
  run(async () => {
    if (!budget.department_id) throw new Error("部門を選択してください。");
    await apiPost("/api/v1/budgets", budget);
    budget.name = "";
    budget.amount = 0;
    budget.comparison_group = "";
    budget.cost_category = "";
    message.value = "予算枠を登録しました。";
    await load();
  });
const addPlannedAsset = () =>
  purchaseRequest.planned_assets.push(newPlannedAsset());
const removePlannedAsset = (index: number) => {
  if (purchaseRequest.planned_assets.length > 1)
    purchaseRequest.planned_assets.splice(index, 1);
};
const submitRequest = () =>
  run(async () => {
    if (!purchaseRequest.budget_id)
      throw new Error("使用する予算を選択してください。");
    await apiPost("/api/v1/purchase-requests", purchaseRequest);
    purchaseRequest.purpose = "";
    purchaseRequest.desired_date = "";
    purchaseRequest.planned_assets.splice(
      0,
      purchaseRequest.planned_assets.length,
      newPlannedAsset(),
    );
    message.value = "個体単位の導入申請を提出しました。";
    await load();
  });
const decide = (item: PurchaseRequest, decision: "approved" | "rejected") =>
  run(async () => {
    const reason = window.prompt(
      decision === "approved"
        ? "承認理由を入力してください。"
        : "却下理由を入力してください。",
    );
    if (!reason) return;
    const amountText =
      decision === "approved"
        ? window.prompt(
            "承認額を円単位で入力してください。",
            String(item.estimated_amount),
          )
        : null;
    if (decision === "approved" && amountText === null) return;
    await apiPost(
      `/api/v1/purchase-requests/${item.id}/decision`,
      {
        decision,
        approved_amount:
          decision === "approved" ? Number(amountText) : undefined,
        reason,
      },
      newIdempotencyKey(),
    );
    message.value =
      decision === "approved"
        ? "申請を承認し予算を予約しました。"
        : "申請を却下しました。";
    await load();
  });
const order = (item: PurchaseRequest) =>
  run(async () => {
    if (!item.supplier_id)
      throw new Error("申請に仕入先が設定されていません。");
    const amount = window.prompt(
      "発注額（税抜）を入力してください。",
      String(item.estimated_amount),
    );
    if (amount === null) return;
    const tax = window.prompt(
      "税額を入力してください。",
      String(Math.floor(Number(amount) * 0.1)),
    );
    if (tax === null) return;
    const expectedAt = window.prompt(
      "納期を入力してください（YYYY-MM-DD）。",
      "",
    );
    await apiPost("/api/v1/purchase-orders", {
      purchase_request_id: item.id,
      supplier_id: item.supplier_id,
      ordered_amount: Number(amount),
      tax_amount: Number(tax),
      expected_at: expectedAt || undefined,
    });
    message.value = "発注を登録しました。";
    await load();
  });
const receive = () =>
  run(async () => {
    if (!receipt.purchase_order_id || !receipt.planned_asset_id)
      throw new Error("発注と入荷個体を選択してください。");
    if (receipt.inspection_result === "passed" && !receipt.location_id)
      throw new Error("検品合格時は初期場所を選択してください。");
    const result = await apiPost<{ asset_code: string | null }>(
      "/api/v1/receipts",
      receipt,
      newIdempotencyKey(),
    );
    message.value = result.asset_code
      ? `検品を完了し ${result.asset_code} を発行しました。`
      : "検品不合格として入荷を記録しました。";
    receipt.planned_asset_id = null;
    receipt.actual_amount = 0;
    receipt.serial_number = "";
    receipt.notes = "";
    await load();
  });

onMounted(() => run(load));
</script>

<template>
  <section class="procurement-view">
    <div class="catalog-heading">
      <span class="eyebrow">{{
        mode === "budgets" ? "BUDGET MANAGEMENT" : "PROCUREMENT"
      }}</span>
      <h2>{{ mode === "budgets" ? "予算管理" : "購買管理" }}</h2>
      <p v-if="mode === 'procurement'">
        導入予定も数量ではなく一個体ずつ申請し、承認額を予約してから発注・検品します。
      </p>
      <p v-else>
        年度・部門ごとの予算額、予約額、使用額、残額を確認・設定します。
      </p>
    </div>
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>

    <div v-if="mode === 'budgets'" class="budget-cards">
      <article v-for="item in budgets" :key="item.id" class="budget-card">
        <small>{{ item.fiscal_year }}年度 / {{ item.department_name }}</small>
        <h3>{{ item.name }}</h3>
        <strong>{{ yen(item.remaining_amount) }}</strong
        ><span>利用可能</span>
        <dl>
          <div>
            <dt>予算</dt>
            <dd>{{ yen(item.amount) }}</dd>
          </div>
          <div>
            <dt>予約</dt>
            <dd>{{ yen(item.reserved_amount) }}</dd>
          </div>
          <div>
            <dt>使用</dt>
            <dd>{{ yen(item.spent_amount) }}</dd>
          </div>
        </dl>
      </article>
      <p v-if="budgets.length === 0" class="message">
        予算枠がまだありません。
      </p>
    </div>
    <div
      v-if="mode === 'budgets' && budgetComparisons.length"
      class="budget-comparison-grid"
    >
      <article
        v-for="group in budgetComparisons"
        :key="group.name"
        class="panel"
      >
        <span class="eyebrow">YEAR-ON-YEAR</span>
        <h3>{{ group.name }}</h3>
        <div v-for="item in group.items" :key="item.id" class="comparison-row">
          <span>{{ item.fiscal_year }}年度</span>
          <div>
            <i :style="{ width: `${(item.amount / group.max) * 100}%` }" />
          </div>
          <strong>{{ yen(item.amount) }}</strong>
          <small>使用 {{ yen(item.spent_amount) }}</small>
        </div>
      </article>
    </div>

    <details
      v-if="mode === 'budgets' && canManageBudgets"
      class="panel procurement-master"
    >
      <summary>予算枠を設定</summary>
      <div class="master-grid">
        <form class="budget-form" @submit.prevent="createBudget">
          <label
            >部門<select v-model="budget.department_id" required>
              <option :value="null">選択</option>
              <option
                v-for="item in departments"
                :key="item.id"
                :value="item.id"
              >
                {{ item.name }}
              </option>
            </select></label
          >
          <label
            >年度<input
              v-model.number="budget.fiscal_year"
              type="number"
              required
          /></label>
          <label>予算名<input v-model="budget.name" required /></label>
          <label
            >比較グループ<input
              v-model="budget.comparison_group"
              placeholder="CAMERA_RENEWAL"
          /></label>
          <label
            >費目<input v-model="budget.cost_category" placeholder="機材更新"
          /></label>
          <label
            >対象地域<input
              v-model="budget.parameters.region"
              placeholder="東京・全社など"
          /></label>
          <label
            >優先度<select v-model="budget.parameters.priority">
              <option value="standard">通常</option>
              <option value="high">重点</option>
              <option value="critical">最優先</option>
            </select></label
          >
          <label
            >予算額<input
              v-model.number="budget.amount"
              type="number"
              min="1"
              required
          /></label>
          <label
            >開始日<input v-model="budget.starts_on" type="date" required
          /></label>
          <label
            >終了日<input v-model="budget.ends_on" type="date" required
          /></label>
          <button class="primary" :disabled="busy || !online">
            予算枠を追加
          </button>
        </form>
      </div>
    </details>

    <article
      v-if="mode === 'procurement' && canManage"
      class="panel procurement-master"
    >
      <span class="eyebrow">SUPPLIER</span>
      <h2>新規仕入先を登録</h2>
      <div class="master-grid">
        <form @submit.prevent="createSupplier">
          <label
            >仕入先名<input v-model="supplier.name" maxlength="150" required
          /></label>
          <label
            >担当者名<input v-model="supplier.contact_name" maxlength="100"
          /></label>
          <label
            >連絡先<input
              v-model="supplier.contact_details"
              maxlength="500"
              placeholder="電話番号・メールアドレスなど"
          /></label>
          <label
            >住所<input v-model="supplier.address" maxlength="500"
          /></label>
          <label
            >備考<textarea v-model="supplier.notes" rows="2" maxlength="2000" />
          </label>
          <button class="primary" :disabled="busy || !online">
            仕入先を登録して選択
          </button>
        </form>
        <section class="supplier-list">
          <h3>登録済み仕入先</h3>
          <p v-if="suppliers.length === 0" class="empty-state">
            登録済みの仕入先はありません。
          </p>
          <ul v-else>
            <li v-for="item in suppliers" :key="item.id">
              <strong>{{ item.name }}</strong>
              <span>{{ item.contact_name || "担当者未設定" }}</span>
              <small>{{ item.contact_details || "連絡先未設定" }}</small>
            </li>
          </ul>
        </section>
      </div>
    </article>

    <div v-if="mode === 'procurement'" class="procurement-layout">
      <article class="panel procurement-form">
        <span class="eyebrow">PURCHASE REQUEST</span>
        <h2>機材導入を申請</h2>
        <form @submit.prevent="submitRequest">
          <div class="form-columns">
            <label
              >予算<select v-model="purchaseRequest.budget_id" required>
                <option :value="null">選択</option>
                <option v-for="item in budgets" :key="item.id" :value="item.id">
                  {{ item.name }}（残 {{ yen(item.remaining_amount) }}）
                </option>
              </select></label
            >
            <label
              >仕入先<select v-model="purchaseRequest.supplier_id">
                <option :value="null">未定</option>
                <option
                  v-for="item in suppliers"
                  :key="item.id"
                  :value="item.id"
                >
                  {{ item.name }}
                </option>
              </select></label
            >
          </div>
          <label
            >導入目的<textarea
              v-model="purchaseRequest.purpose"
              rows="3"
              required
            />
          </label>
          <label
            >希望日<input v-model="purchaseRequest.desired_date" type="date"
          /></label>
          <fieldset>
            <legend>導入予定個体</legend>
            <div
              v-for="(item, index) in purchaseRequest.planned_assets"
              :key="index"
              class="planned-row"
            >
              <b>個体 {{ index + 1 }}</b
              ><input v-model="item.name" required placeholder="機材名" /><input
                v-model="item.manufacturer"
                required
                placeholder="メーカー"
              /><input
                v-model="item.model_number"
                required
                placeholder="型番"
              /><input
                v-model.number="item.estimated_amount"
                type="number"
                min="0"
                required
                placeholder="見積額"
              /><button type="button" @click="removePlannedAsset(index)">
                削除
              </button>
            </div>
            <button type="button" @click="addPlannedAsset">
              ＋ 個体を追加
            </button>
          </fieldset>
          <button class="primary" :disabled="busy || !online">
            承認申請を提出
          </button>
        </form>
      </article>

      <article class="panel request-list">
        <span class="eyebrow">REQUESTS</span>
        <h2>申請・発注状況</h2>
        <div v-for="item in requests" :key="item.id" class="request-item">
          <div>
            <span class="status">{{ statusText(item.status) }}</span
            ><strong>#{{ item.id }} {{ item.purpose }}</strong
            ><small
              >{{ item.budget_name }} /
              {{ item.supplier_name ?? "仕入先未定" }}</small
            >
          </div>
          <b>{{ yen(item.estimated_amount) }}</b>
          <ul>
            <li v-for="asset in item.planned_assets" :key="asset.id">
              <span>{{ asset.name }} / {{ asset.model_number }}</span
              ><small
                >{{ statusText(asset.receipt_status) }}・{{
                  yen(asset.estimated_amount)
                }}</small
              >
            </li>
          </ul>
          <div
            v-if="canManage && item.status === 'submitted'"
            class="row-actions"
          >
            <button
              class="primary"
              :disabled="busy || !online"
              @click="decide(item, 'approved')"
            >
              承認</button
            ><button
              :disabled="busy || !online"
              @click="decide(item, 'rejected')"
            >
              却下
            </button>
          </div>
          <button
            v-if="
              canManage &&
              item.status === 'approved' &&
              !orders.some(
                (orderItem) => orderItem.purchase_request_id === item.id,
              )
            "
            :disabled="busy || !online"
            @click="order(item)"
          >
            発注を登録
          </button>
        </div>
        <p v-if="requests.length === 0" class="message">
          導入申請はありません。
        </p>
      </article>
    </div>

    <article
      v-if="mode === 'procurement' && canManage"
      class="panel receipt-form"
    >
      <span class="eyebrow">RECEIPT & INSPECTION</span>
      <h2>個体ごとの入荷・検品</h2>
      <form @submit.prevent="receive">
        <label
          >発注<select
            v-model="receipt.purchase_order_id"
            required
            @change="receipt.planned_asset_id = null"
          >
            <option :value="null">選択</option>
            <option
              v-for="item in orders.filter((orderItem) =>
                ['ordered', 'partially_received'].includes(orderItem.status),
              )"
              :key="item.id"
              :value="item.id"
            >
              #{{ item.id }} {{ item.supplier_name }} /
              {{ statusText(item.status) }}
            </option>
          </select></label
        >
        <label
          >入荷個体<select v-model="receipt.planned_asset_id" required>
            <option :value="null">選択</option>
            <option
              v-for="item in receivableAssets"
              :key="item.id"
              :value="item.id"
            >
              {{ item.name }} / {{ item.model_number }}
            </option>
          </select></label
        >
        <label
          >検品結果<select v-model="receipt.inspection_result">
            <option value="passed">合格・機材登録</option>
            <option value="failed">不合格</option>
          </select></label
        >
        <label
          >実購入額<input
            v-model.number="receipt.actual_amount"
            type="number"
            min="0"
            required
        /></label>
        <label v-if="receipt.inspection_result === 'passed'"
          >初期場所<select v-model="receipt.location_id" required>
            <option :value="null">選択</option>
            <option v-for="item in locations" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select></label
        >
        <label>製造番号<input v-model="receipt.serial_number" /></label>
        <button class="primary" :disabled="busy || !online">検品を確定</button>
      </form>
    </article>
  </section>
</template>
