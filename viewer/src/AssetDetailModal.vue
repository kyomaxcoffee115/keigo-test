<script setup lang="ts">
import QRCode from "qrcode";
import { onMounted, ref } from "vue";

import { apiRequest } from "./api.js";
import { statusLabel } from "./presentation.js";

interface AssetDetail {
  id: number;
  asset_code: string;
  name: string;
  manufacturer: string;
  model_number: string;
  serial_number: string | null;
  status: string;
  location_name: string | null;
  category_name: string | null;
  notes: string;
  parent: { asset_code: string; name: string; status: string } | null;
  children: Array<{ asset_code: string; name: string; status: string }>;
  timeline: Array<{
    movement_type: string;
    reason: string;
    created_at: string;
  }>;
}
const props = defineProps<{ assetCode: string }>();
const emit = defineEmits<{ close: []; openAsset: [assetCode: string] }>();
const asset = ref<AssetDetail | null>(null);
const qrImage = ref("");
const error = ref("");
const offline = ref(!navigator.onLine);
onMounted(async () => {
  try {
    asset.value = await apiRequest<AssetDetail>(
      `/api/v1/assets/by-code/${encodeURIComponent(props.assetCode)}`,
    );
    qrImage.value = await QRCode.toDataURL(
      `${location.origin}/?asset=${asset.value.asset_code}`,
      { width: 220, margin: 1 },
    );
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : "機材を取得できませんでした。";
  }
});
</script>

<template>
  <div
    class="modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="機材詳細"
  >
    <section class="modal detail-modal">
      <div class="modal-head">
        <div>
          <span class="eyebrow">ASSET DETAIL</span>
          <h2>{{ asset?.asset_code ?? assetCode }}</h2>
        </div>
        <button @click="emit('close')">閉じる</button>
      </div>
      <p v-if="error" class="notice notice--error">{{ error }}</p>
      <p v-if="offline" class="notice">
        オフラインキャッシュを表示中です。更新操作はできません。
      </p>
      <div v-if="asset" class="detail-grid">
        <div>
          <span class="status" :class="`status--${asset.status}`">{{
            statusLabel(asset.status)
          }}</span>
          <h3>{{ asset.name }}</h3>
          <p>{{ asset.manufacturer }} / {{ asset.model_number }}</p>
          <dl>
            <dt>現在地</dt>
            <dd>{{ asset.location_name ?? "社外持出中・未設定" }}</dd>
            <dt>カテゴリ</dt>
            <dd>{{ asset.category_name ?? "未分類" }}</dd>
            <dt>製造番号</dt>
            <dd>{{ asset.serial_number ?? "未登録" }}</dd>
          </dl>
        </div>
        <img
          class="detail-qr"
          :src="qrImage"
          :alt="`${asset.asset_code}のQRコード`"
        />
      </div>
      <div v-if="asset?.parent" class="asset-family">
        <span class="eyebrow">PARENT ASSET</span>
        <h3>所属セット</h3>
        <button
          type="button"
          @click="emit('openAsset', asset.parent!.asset_code)"
        >
          <code>{{ asset.parent.asset_code }}</code>
          <strong>{{ asset.parent.name }}</strong>
          <span>{{ statusLabel(asset.parent.status) }}</span>
        </button>
      </div>
      <div v-if="asset?.children.length">
        <span class="eyebrow">CHILD ASSETS</span>
        <h3>セット付属品（{{ asset.children.length }}点）</h3>
        <div class="asset-family-list">
          <button
            v-for="child in asset.children"
            :key="child.asset_code"
            type="button"
            @click="emit('openAsset', child.asset_code)"
          >
            <code>{{ child.asset_code }}</code
            ><strong>{{ child.name }}</strong
            ><span>{{ statusLabel(child.status) }}</span>
          </button>
        </div>
      </div>
      <div v-if="asset?.timeline.length">
        <h3>移動履歴</h3>
        <ul>
          <li v-for="(event, index) in asset.timeline" :key="index">
            {{ new Date(event.created_at).toLocaleString("ja-JP") }} ·
            {{ event.movement_type }} · {{ event.reason }}
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>
