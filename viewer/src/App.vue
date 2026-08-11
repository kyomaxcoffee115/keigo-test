<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  roleIcon,
  roleLabel as roleName,
  statusLabel,
} from "./presentation.js";
import type { AppId } from "./appCatalog.js";
import AppCatalogView from "./AppCatalogView.vue";
import AssetDetailModal from "./AssetDetailModal.vue";
import AssetManagementPanel from "./AssetManagementPanel.vue";
import LabelPrintView from "./LabelPrintView.vue";
import MaintenancePanel from "./MaintenancePanel.vue";
import OperationsPanel from "./OperationsPanel.vue";
import AdminPanel from "./AdminPanel.vue";
import ReportsPanel from "./ReportsPanel.vue";
import QrScanner from "./QrScanner.vue";
import ProcurementPanel from "./ProcurementPanel.vue";
import ReservationPanel from "./ReservationPanel.vue";
import SideMenu from "./SideMenu.vue";
import WorkflowPanel from "./WorkflowPanel.vue";
import UserProfilePanel from "./UserProfilePanel.vue";
import { categoryArtwork } from "./categoryArt.js";
import CheckoutPanel from "./CheckoutPanel.vue";
import ReturnPanel from "./ReturnPanel.vue";
import PlatformConsole from "./PlatformConsole.vue";

interface Asset {
  id: number;
  asset_code: string;
  name: string;
  manufacturer: string;
  model_number: string;
  category_name: string | null;
  status: string;
  location_name: string | null;
  parent_asset_code: string | null;
  parent_asset_name: string | null;
  child_count: number;
}
interface AssetPage {
  items: Asset[];
  total: number;
  page: number;
  total_pages: number;
}
interface Category {
  id: number;
  name: string;
}
interface SavedSearch {
  id: number;
  name: string;
  filters: { query: string; status: string; category_id?: string };
}
interface AuthenticatedUser {
  id: number;
  user_id: string;
  display_name: string;
  roles: string[];
  permissions: string[];
  email?: string | null;
  tenant?: {
    tenant_code: string;
    name: string;
    status: string;
    trial_expires_at: string | null;
  };
  departments: Array<{
    id: number;
    department_code: string;
    name: string;
    unit_type: string;
    is_primary: boolean;
  }>;
}

const assets = ref<Asset[]>([]);
const query = ref("");
const assetStatus = ref("");
const assetCategoryId = ref("");
const assetSort = ref("asset_code_asc");
const assetPageSize = ref(30);
const assetPage = ref(1);
const assetTotal = ref(0);
const assetTotalPages = ref(1);
const assetView = ref<"cards" | "list">("cards");
const categories = ref<Category[]>([]);
const savedSearches = ref<SavedSearch[]>([]);
const selectedSavedSearchId = ref<number | null>(null);
const loading = ref(false);
const error = ref("");
const user = ref<AuthenticatedUser | null>(null);
const loginEmail = ref("");
const loginPassword = ref("");
const loginError = ref("");
const signUpMode = ref(false);
const signUp = ref({
  tenant_name: "",
  tenant_code: "",
  display_name: "",
  email: "",
  password: "",
});
const signUpMessage = ref("");
const verificationToken = ref("");
const invitationPassword = ref("");
const online = ref(navigator.onLine);
const activeView = ref<AppId>("apps");
const scannerOpen = ref(false);
const detailAssetCode = ref("");
const labelAssetIds = ref<number[]>([]);
const selectedAssetIds = ref<number[]>([]);
const profileOpen = ref(false);
const platformMode =
  new URLSearchParams(window.location.search).get("platform") === "1";
const currentRoleLabel = computed(() =>
  user.value ? roleName(user.value.roles) : "未ログイン",
);

const request = async <T,>(path: string): Promise<T> => {
  const response = await fetch(path, { credentials: "include" });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "ログインしてください。"
        : "データを取得できませんでした。",
    );
  return response.json() as Promise<T>;
};
const primeOfflineData = async () => {
  try {
    await fetch("/api/v1/my-reservations", { credentials: "include" });
  } catch {
    // 通信断中はService Workerのキャッシュだけを利用する。
  }
};
const openRequestedQr = async () => {
  const parameters = new URLSearchParams(window.location.search);
  const tenant = parameters.get("tenant");
  const token = parameters.get("asset_token");
  if (!tenant || !token) return false;
  const asset = await request<{ asset_code: string }>(
    `/api/v1/assets/by-qr/${encodeURIComponent(tenant)}/${encodeURIComponent(token)}`,
  );
  showAsset(asset.asset_code);
  return true;
};
const loadSavedSearches = async () => {
  savedSearches.value = (
    await request<{ items: SavedSearch[] }>("/api/v1/saved-searches")
  ).items;
};
const loadCategories = async () => {
  categories.value = (
    await request<{ items: Category[] }>("/api/v1/categories")
  ).items;
};
const login = async () => {
  loginError.value = "";
  try {
    const response = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        email: loginEmail.value,
        password: loginPassword.value,
      }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      throw new Error(
        body.error?.message ??
          (response.status >= 500
            ? "APIサーバーに接続できません。Backendの起動を確認してください。"
            : "ログインできませんでした。"),
      );
    }
    user.value = ((await response.json()) as { user: AuthenticatedUser }).user;
    activeView.value = "apps";
    loginPassword.value = "";
    await Promise.all([load(), loadSavedSearches(), loadCategories()]);
    await primeOfflineData();
    if (await openRequestedQr()) return;
    const requestedAsset = new URLSearchParams(window.location.search)
      .get("asset")
      ?.toUpperCase();
    if (requestedAsset) showAsset(requestedAsset);
  } catch (cause) {
    loginError.value =
      cause instanceof TypeError
        ? "APIサーバーに接続できません。Backendの起動を確認してください。"
        : cause instanceof Error
          ? cause.message
          : "ログインできませんでした。";
  }
};
const submitSignUp = async () => {
  loginError.value = "";
  signUpMessage.value = "";
  try {
    const response = await fetch("/api/v1/public/tenants/sign-up", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(signUp.value),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      throw new Error(
        body.error?.message ?? "企業登録を開始できませんでした。",
      );
    }
    signUpMessage.value =
      "認証メールを送信しました。24時間以内にメールのリンクを開いてください。";
  } catch (cause) {
    loginError.value =
      cause instanceof Error
        ? cause.message
        : "企業登録を開始できませんでした。";
  }
};
const confirmEmail = async () => {
  const response = await fetch("/api/v1/public/email-verifications/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token: verificationToken.value,
      password: invitationPassword.value || undefined,
    }),
  });
  signUpMessage.value = response.ok
    ? "メールアドレスを確認しました。ログインしてください。"
    : "認証リンクが無効・期限切れ、またはパスワードが正しくありません。";
  if (response.ok) {
    verificationToken.value = "";
    history.replaceState({}, "", window.location.pathname);
  }
};
const logout = async () => {
  await fetch("/api/v1/auth/logout", {
    method: "POST",
    credentials: "include",
  });
  navigator.serviceWorker?.controller?.postMessage({
    type: "CLEAR_PRIVATE_CACHE",
  });
  user.value = null;
  profileOpen.value = false;
  activeView.value = "apps";
  assets.value = [];
  error.value = "";
};
const load = async (requestedPage = assetPage.value) => {
  loading.value = true;
  error.value = "";
  try {
    assetPage.value = requestedPage;
    const page = await request<AssetPage>(
      `/api/v1/assets?query=${encodeURIComponent(query.value)}&status=${encodeURIComponent(assetStatus.value)}&category_id=${encodeURIComponent(assetCategoryId.value)}&sort=${encodeURIComponent(assetSort.value)}&page=${assetPage.value}&page_size=${assetPageSize.value}`,
    );
    assets.value = page.items;
    assetTotal.value = page.total;
    assetPage.value = page.page;
    assetTotalPages.value = page.total_pages;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "通信エラーです。";
  } finally {
    loading.value = false;
  }
};
const saveSearch = async () => {
  const name = window.prompt("保存する検索条件の名前を入力してください。");
  if (!name) return;
  try {
    const response = await fetch("/api/v1/saved-searches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        name,
        filters: {
          query: query.value,
          status: assetStatus.value,
          category_id: assetCategoryId.value,
        },
      }),
    });
    if (!response.ok) throw new Error("検索条件を保存できませんでした。");
    await loadSavedSearches();
  } catch (cause) {
    error.value =
      cause instanceof Error
        ? cause.message
        : "検索条件を保存できませんでした。";
  }
};
const applySavedSearch = async (id: number | null) => {
  const item = savedSearches.value.find((search) => search.id === id);
  if (!item) return;
  query.value = item.filters.query;
  assetStatus.value = item.filters.status;
  assetCategoryId.value = item.filters.category_id ?? "";
  await load(1);
};
const applyAssetFilters = () => load(1);
const setAssetPageSize = () => load(1);
const onSavedSearchChange = async (event: Event) => {
  const value = Number((event.target as HTMLSelectElement).value);
  selectedSavedSearchId.value = value || null;
  await applySavedSearch(selectedSavedSearchId.value);
};
const deleteSavedSearch = async (id: number) => {
  if (!window.confirm("この保存検索を削除しますか？")) return;
  try {
    const response = await fetch(`/api/v1/saved-searches/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!response.ok) throw new Error("保存検索を削除できませんでした。");
    await loadSavedSearches();
    selectedSavedSearchId.value = null;
  } catch (cause) {
    error.value =
      cause instanceof Error
        ? cause.message
        : "保存検索を削除できませんでした。";
  }
};
const showAsset = (assetCode: string) => {
  detailAssetCode.value = assetCode;
  scannerOpen.value = false;
  const url = new URL(window.location.href);
  url.searchParams.set("asset", assetCode);
  history.replaceState(null, "", url);
};
const closeAsset = () => {
  detailAssetCode.value = "";
  const url = new URL(window.location.href);
  url.searchParams.delete("asset");
  history.replaceState(null, "", url);
};
const openLabels = () => {
  if (selectedAssetIds.value.length === 0) {
    error.value = "ラベルを印刷する機材を選択してください。";
    return;
  }
  labelAssetIds.value = [...selectedAssetIds.value];
};
onMounted(async () => {
  verificationToken.value =
    new URLSearchParams(window.location.search).get("verify") ?? "";
  window.addEventListener("online", () => {
    online.value = true;
  });
  window.addEventListener("offline", () => {
    online.value = false;
  });
  try {
    user.value = (
      await request<{ user: AuthenticatedUser }>("/api/v1/auth/me")
    ).user;
    await Promise.all([load(), loadSavedSearches(), loadCategories()]);
    await primeOfflineData();
    if (await openRequestedQr()) return;
    const assetCode = new URLSearchParams(window.location.search)
      .get("asset")
      ?.toUpperCase();
    if (assetCode) showAsset(assetCode);
  } catch {
    error.value = "ログイン後に機材一覧を利用できます。";
  }
});
</script>

<template>
  <PlatformConsole v-if="platformMode" />
  <main v-else class="app-shell">
    <section v-if="!user" class="login-panel">
      <span class="eyebrow">CINEGU EQUIPMENT CONTROL</span>
      <h1>機材個体管理</h1>
      <p>個体ID・QR・場所・状態を、撮影現場から確実に管理します。</p>
      <form v-if="verificationToken" @submit.prevent="confirmEmail">
        <h2>招待を有効化</h2>
        <p>メールアドレスを確認し、ご自身のパスワードを設定してください。</p>
        <label
          >新しいパスワード<input
            v-model="invitationPassword"
            type="password"
            autocomplete="new-password"
            required
            minlength="12"
        /></label>
        <p v-if="signUpMessage" class="message">{{ signUpMessage }}</p>
        <button class="primary" type="submit">利用を開始</button>
      </form>
      <form v-else-if="!signUpMode" @submit.prevent="login">
        <label
          >メールアドレス<input
            v-model="loginEmail"
            type="email"
            autocomplete="email"
            required
            minlength="3"
        /></label>
        <label
          >パスワード<input
            v-model="loginPassword"
            type="password"
            autocomplete="current-password"
            required
            minlength="12"
        /></label>
        <p v-if="loginError" class="message error">{{ loginError }}</p>
        <button class="primary" type="submit" :disabled="!online">
          ログイン
        </button>
      </form>
      <form v-else @submit.prevent="submitSignUp">
        <label
          >会社名<input v-model="signUp.tenant_name" required maxlength="120"
        /></label>
        <label
          >企業コード<input
            v-model="signUp.tenant_code"
            required
            pattern="[a-z0-9-]{2,31}"
            placeholder="example-company"
        /></label>
        <label
          >管理者表示名<input
            v-model="signUp.display_name"
            required
            maxlength="50"
        /></label>
        <label
          >管理者メール<input v-model="signUp.email" type="email" required
        /></label>
        <label
          >パスワード<input
            v-model="signUp.password"
            type="password"
            autocomplete="new-password"
            required
            minlength="12"
        /></label>
        <p v-if="signUpMessage" class="message">{{ signUpMessage }}</p>
        <p v-if="loginError" class="message error">{{ loginError }}</p>
        <button class="primary" type="submit" :disabled="!online">
          14日間無料で開始
        </button>
      </form>
      <p v-if="!signUpMode && signUpMessage" class="message">
        {{ signUpMessage }}
      </p>
      <button
        type="button"
        class="secondary"
        @click="
          signUpMode = !signUpMode;
          loginError = '';
        "
      >
        {{ signUpMode ? "ログインへ戻る" : "会社を新規登録" }}
      </button>
      <small
        >既存ユーザーは企業管理者から届く招待メールを利用してください。</small
      >
    </section>
    <div v-if="user" class="workspace-shell">
      <SideMenu
        :active-app="activeView"
        :roles="user.roles"
        :permissions="user.permissions"
        @select="activeView = $event"
      />
      <section class="workspace-main">
        <header class="topbar">
          <div>
            <span class="eyebrow">CINEGU EQUIPMENT CONTROL</span>
            <h1>機材個体管理</h1>
          </div>
          <div class="account">
            <span :class="{ offline: !online }">{{
              online ? "ONLINE" : "OFFLINE"
            }}</span>
            <button
              type="button"
              class="account-profile"
              aria-label="自分のユーザー情報を開く"
              @click="profileOpen = true"
            >
              <span class="role-avatar role-avatar--small" aria-hidden="true">{{
                roleIcon(user.roles)
              }}</span>
              <span
                ><strong>{{ user.display_name }}</strong
                ><small>{{ currentRoleLabel }}</small></span
              >
            </button>
            <button type="button" class="logout" @click="logout">
              ログアウト
            </button>
          </div>
        </header>
        <AppCatalogView
          v-if="activeView === 'apps'"
          :roles="user.roles"
          :permissions="user.permissions"
          @select="activeView = $event"
        />
        <section v-if="user && activeView === 'assets'" class="hero">
          <div>
            <p>個体ID・QR・場所・状態を、撮影現場から確実に管理。</p>
            <h2>今日の機材状況</h2>
          </div>
          <div class="hero-actions">
            <button type="button" :disabled="!online" @click="load">
              再読み込み</button
            ><button
              class="primary"
              type="button"
              :disabled="!online"
              @click="scannerOpen = true"
            >
              QRを読み取る
            </button>
          </div>
        </section>
        <section v-if="user && activeView === 'assets'" class="panel">
          <div class="panel-head">
            <div>
              <span class="eyebrow">ASSETS</span>
              <h2>機材一覧</h2>
            </div>
            <form @submit.prevent="applyAssetFilters">
              <input
                v-model="query"
                type="search"
                placeholder="機材ID・名称・メーカー・型番で検索"
              /><select v-model="assetStatus" aria-label="機材状態で絞り込み">
                <option value="">すべての状態</option>
                <option value="available">利用可能</option>
                <option value="checked_out">持出中</option>
                <option value="maintenance">修理・点検中</option>
                <option value="damaged">破損</option>
                <option value="lost">紛失</option></select
              ><select
                v-model="assetCategoryId"
                aria-label="カテゴリで絞り込み"
              >
                <option value="">すべてのカテゴリ</option>
                <option
                  v-for="category in categories"
                  :key="category.id"
                  :value="category.id"
                >
                  {{ category.name }}
                </option>
              </select>
              ><button type="submit">検索</button>
            </form>
            <div class="saved-searches">
              <select
                v-model="selectedSavedSearchId"
                aria-label="保存検索を選択"
                @change="onSavedSearchChange"
              >
                <option value="">保存検索を呼び出す</option>
                <option
                  v-for="item in savedSearches"
                  :key="item.id"
                  :value="item.id"
                >
                  {{ item.name }}
                </option>
              </select>
              <button type="button" :disabled="!online" @click="saveSearch">
                条件を保存
              </button>
              <button
                v-if="selectedSavedSearchId"
                type="button"
                :disabled="!online"
                @click="deleteSavedSearch(selectedSavedSearchId)"
              >
                削除
              </button>
            </div>
          </div>
          <div class="asset-list-options">
            <div class="view-switch" aria-label="一覧表示形式">
              <button
                type="button"
                :class="{ active: assetView === 'cards' }"
                :aria-pressed="assetView === 'cards'"
                @click="assetView = 'cards'"
              >
                カード
              </button>
              <button
                type="button"
                :class="{ active: assetView === 'list' }"
                :aria-pressed="assetView === 'list'"
                @click="assetView = 'list'"
              >
                リスト
              </button>
            </div>
            <label
              >並び順
              <select v-model="assetSort" @change="applyAssetFilters">
                <option value="asset_code_asc">機材ID（昇順）</option>
                <option value="asset_code_desc">機材ID（降順）</option>
                <option value="name_asc">名称（昇順）</option>
                <option value="name_desc">名称（降順）</option>
                <option value="category_asc">カテゴリ順</option>
                <option value="location_asc">場所順</option>
                <option value="status_asc">状態順</option>
              </select></label
            ><label
              >表示数
              <select v-model.number="assetPageSize" @change="setAssetPageSize">
                <option :value="12">12件</option>
                <option :value="30">30件</option>
                <option :value="50">50件</option>
                <option :value="100">100件</option>
              </select></label
            ><span>{{ assetTotal }}件中 {{ assets.length }}件を表示</span>
          </div>
          <div class="selection-actions">
            <span>{{ selectedAssetIds.length }}件選択中</span
            ><button
              type="button"
              :disabled="selectedAssetIds.length === 0"
              @click="openLabels"
            >
              ラベル印刷
            </button>
          </div>
          <p v-if="error" class="message error">{{ error }}</p>
          <p v-else-if="loading" class="message">読み込み中…</p>
          <p v-else-if="assets.length === 0" class="message">
            表示する機材がありません。
          </p>
          <div v-else-if="assetView === 'cards'" class="asset-grid">
            <article
              v-for="asset in assets"
              :key="asset.id"
              class="asset-card"
              @dblclick="showAsset(asset.asset_code)"
            >
              <span
                class="asset-card__watermark"
                aria-hidden="true"
                :style="{
                  backgroundImage: `url('${categoryArtwork(asset.category_name)}')`,
                }"
              ></span>
              <div>
                <label
                  class="asset-select"
                  :aria-label="`${asset.asset_code}を選択`"
                  ><input
                    v-model="selectedAssetIds"
                    type="checkbox"
                    :value="asset.id" /></label
                ><button
                  class="asset-code"
                  type="button"
                  @click="showAsset(asset.asset_code)"
                >
                  {{ asset.asset_code }}</button
                ><span class="status" :class="`status--${asset.status}`">{{
                  statusLabel(asset.status)
                }}</span>
              </div>
              <h3>{{ asset.name }}</h3>
              <p>{{ asset.manufacturer }} / {{ asset.model_number }}</p>
              <p v-if="asset.parent_asset_code" class="asset-relation">
                ↳ {{ asset.parent_asset_code }}
                {{ asset.parent_asset_name }} の付属品
              </p>
              <p
                v-else-if="asset.child_count"
                class="asset-relation asset-relation--parent"
              >
                セット親機材 · 付属品 {{ asset.child_count }}点
              </p>
              <footer>{{ asset.location_name ?? "場所未設定" }}</footer>
            </article>
          </div>
          <div v-else class="asset-table-wrap">
            <table class="asset-table">
              <thead>
                <tr>
                  <th scope="col">選択</th>
                  <th scope="col">機材ID</th>
                  <th scope="col">名称</th>
                  <th scope="col">カテゴリ</th>
                  <th scope="col">状態</th>
                  <th scope="col">場所・親子関係</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="asset in assets" :key="asset.id">
                  <td>
                    <input
                      v-model="selectedAssetIds"
                      type="checkbox"
                      :value="asset.id"
                      :aria-label="`${asset.asset_code}を選択`"
                    />
                  </td>
                  <td>
                    <button
                      class="asset-code"
                      type="button"
                      @click="showAsset(asset.asset_code)"
                    >
                      {{ asset.asset_code }}
                    </button>
                  </td>
                  <td>
                    <strong>{{ asset.name }}</strong
                    ><small
                      >{{ asset.manufacturer }} /
                      {{ asset.model_number }}</small
                    >
                  </td>
                  <td>{{ asset.category_name ?? "未分類" }}</td>
                  <td>
                    <span class="status" :class="`status--${asset.status}`">{{
                      statusLabel(asset.status)
                    }}</span>
                  </td>
                  <td>
                    {{ asset.location_name ?? "場所未設定" }}
                    <small v-if="asset.parent_asset_code"
                      >付属品: {{ asset.parent_asset_code }}</small
                    ><small v-else-if="asset.child_count"
                      >付属品 {{ asset.child_count }}点</small
                    >
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <nav
            v-if="assetTotalPages > 1"
            class="pagination"
            aria-label="機材一覧のページ"
          >
            <button
              type="button"
              :disabled="assetPage <= 1 || loading"
              @click="load(assetPage - 1)"
            >
              前へ
            </button>
            <span>{{ assetPage }} / {{ assetTotalPages }} ページ</span>
            <button
              type="button"
              :disabled="assetPage >= assetTotalPages || loading"
              @click="load(assetPage + 1)"
            >
              次へ
            </button>
          </nav>
        </section>
        <AssetManagementPanel
          v-if="activeView === 'asset_management'"
          :online="online"
          @saved="load"
        />
        <ReservationPanel
          v-if="activeView === 'reservations'"
          :online="online"
        />
        <CheckoutPanel
          v-if="user && activeView === 'checkouts'"
          :online="online"
        />
        <ReturnPanel v-if="user && activeView === 'returns'" :online="online" />
        <WorkflowPanel
          v-if="user && activeView === 'stocktakes'"
          :online="online"
          mode="stocktake"
        />
        <ProcurementPanel
          v-if="activeView === 'procurement'"
          :online="online"
          :permissions="user.permissions"
          mode="procurement"
        />
        <ProcurementPanel
          v-if="activeView === 'budgets'"
          :online="online"
          :permissions="user.permissions"
          mode="budgets"
        />
        <MaintenancePanel
          v-if="activeView === 'maintenance'"
          :online="online"
          :roles="user.roles"
        />
        <OperationsPanel
          v-if="activeView === 'operations'"
          :online="online"
          :roles="user.roles"
        />
        <AdminPanel v-if="activeView === 'admin'" :online="online" />
        <ReportsPanel
          v-if="activeView === 'reports'"
          :online="online"
          :roles="user.roles"
        />
      </section>
    </div>
    <QrScanner
      v-if="scannerOpen"
      @scanned="showAsset"
      @close="scannerOpen = false"
    />
    <AssetDetailModal
      v-if="detailAssetCode"
      :key="detailAssetCode"
      :asset-code="detailAssetCode"
      @close="closeAsset"
      @open-asset="showAsset"
    />
    <LabelPrintView
      v-if="labelAssetIds.length"
      :asset-ids="labelAssetIds"
      @close="labelAssetIds = []"
    />
    <UserProfilePanel
      v-if="user && profileOpen"
      :user="user"
      :online="online"
      @close="profileOpen = false"
      @updated="user = $event"
      @password-changed="logout"
    />
  </main>
</template>
