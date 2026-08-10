<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { avatarEmoji, statusLabel } from "./presentation.js";
import type { AppId } from "./appCatalog.js";
import AppCatalogView from "./AppCatalogView.vue";
import AssetDetailModal from "./AssetDetailModal.vue";
import AssetManagementPanel from "./AssetManagementPanel.vue";
import LabelPrintView from "./LabelPrintView.vue";
import MaintenancePanel from "./MaintenancePanel.vue";
import OperationsPanel from "./OperationsPanel.vue";
import AdminPanel from "./AdminPanel.vue";
import QrScanner from "./QrScanner.vue";
import ProcurementPanel from "./ProcurementPanel.vue";
import ReservationPanel from "./ReservationPanel.vue";
import SideMenu from "./SideMenu.vue";
import WorkflowPanel from "./WorkflowPanel.vue";

interface Asset {
  id: number;
  asset_code: string;
  name: string;
  manufacturer: string;
  model_number: string;
  status: string;
  location_name: string | null;
}
interface AssetPage {
  items: Asset[];
  total: number;
}

const assets = ref<Asset[]>([]);
const query = ref("");
const loading = ref(false);
const error = ref("");
const user = ref<{
  display_name: string;
  roles: string[];
  avatar_key: string;
} | null>(null);
const loginUserId = ref("");
const loginPassword = ref("");
const loginError = ref("");
const online = ref(navigator.onLine);
const activeView = ref<AppId>("apps");
const scannerOpen = ref(false);
const detailAssetCode = ref("");
const labelAssetIds = ref<number[]>([]);
const selectedAssetIds = ref<number[]>([]);
const roleLabel = computed(() =>
  user.value?.roles.includes("admin")
    ? "管理者"
    : user.value
      ? "利用者"
      : "未ログイン",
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
const login = async () => {
  loginError.value = "";
  try {
    const response = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        user_id: loginUserId.value,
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
    user.value = (
      (await response.json()) as {
        user: { display_name: string; roles: string[]; avatar_key: string };
      }
    ).user;
    activeView.value = "apps";
    loginPassword.value = "";
    await load();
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
const logout = async () => {
  await fetch("/api/v1/auth/logout", {
    method: "POST",
    credentials: "include",
  });
  user.value = null;
  activeView.value = "apps";
  assets.value = [];
  error.value = "";
};
const load = async () => {
  loading.value = true;
  error.value = "";
  try {
    const page = await request<AssetPage>(
      `/api/v1/assets?query=${encodeURIComponent(query.value)}`,
    );
    assets.value = page.items;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "通信エラーです。";
  } finally {
    loading.value = false;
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
  window.addEventListener("online", () => {
    online.value = true;
  });
  window.addEventListener("offline", () => {
    online.value = false;
  });
  try {
    user.value = (
      await request<{
        user: { display_name: string; roles: string[]; avatar_key: string };
      }>("/api/v1/auth/me")
    ).user;
    await load();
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
  <main class="app-shell">
    <section v-if="!user" class="login-panel">
      <span class="eyebrow">CINEGU EQUIPMENT CONTROL</span>
      <h1>機材個体管理</h1>
      <p>個体ID・QR・場所・状態を、撮影現場から確実に管理します。</p>
      <form @submit.prevent="login">
        <label
          >ユーザーID<input
            v-model="loginUserId"
            autocomplete="username"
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
      <small
        >初期管理者は管理用CLIで作成します。一般ユーザーの自己登録はありません。</small
      >
    </section>
    <div v-if="user" class="workspace-shell">
      <SideMenu
        :active-app="activeView"
        :roles="user.roles"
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
            }}</span
            ><strong>{{
              user
                ? `${avatarEmoji(user.avatar_key)} ${user.display_name}`
                : "ログインが必要です"
            }}</strong
            ><small>{{ roleLabel }}</small
            ><button type="button" class="logout" @click="logout">
              ログアウト
            </button>
          </div>
        </header>
        <AppCatalogView
          v-if="activeView === 'apps'"
          :roles="user.roles"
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
            <form @submit.prevent="load">
              <input
                v-model="query"
                type="search"
                placeholder="機材ID・名称・メーカー・型番で検索"
              /><button type="submit">検索</button>
            </form>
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
          <div v-else class="asset-grid">
            <article
              v-for="asset in assets"
              :key="asset.id"
              class="asset-card"
              @dblclick="showAsset(asset.asset_code)"
            >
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
              <footer>{{ asset.location_name ?? "場所未設定" }}</footer>
            </article>
          </div>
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
        <WorkflowPanel
          v-if="user && activeView === 'workflows'"
          :online="online"
        />
        <ProcurementPanel
          v-if="activeView === 'procurement'"
          :online="online"
          :roles="user.roles"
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
      </section>
    </div>
    <QrScanner
      v-if="scannerOpen"
      @scanned="showAsset"
      @close="scannerOpen = false"
    />
    <AssetDetailModal
      v-if="detailAssetCode"
      :asset-code="detailAssetCode"
      @close="closeAsset"
    />
    <LabelPrintView
      v-if="labelAssetIds.length"
      :asset-ids="labelAssetIds"
      @close="labelAssetIds = []"
    />
  </main>
</template>
