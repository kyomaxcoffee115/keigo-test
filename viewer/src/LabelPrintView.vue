<script setup lang="ts">
import QRCode from "qrcode";
import { onMounted, ref } from "vue";

import { apiPost } from "./api.js";

interface LabelItem {
  id: number;
  asset_code: string;
  name: string;
  short_name: string;
  qr_url: string;
}
const props = defineProps<{ assetIds: number[] }>();
const emit = defineEmits<{ close: [] }>();
const labels = ref<Array<LabelItem & { qr_image: string }>>([]);
const error = ref("");
const loading = ref(true);

onMounted(async () => {
  try {
    const result = await fetch(
      `/api/v1/labels/preview?asset_ids=${props.assetIds.join(",")}`,
      { credentials: "include" },
    );
    if (!result.ok) throw new Error("ラベル情報を取得できませんでした。");
    const body = (await result.json()) as { items: LabelItem[] };
    labels.value = await Promise.all(
      body.items.map(async (item) => ({
        ...item,
        qr_image: await QRCode.toDataURL(item.qr_url, {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 240,
        }),
      })),
    );
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : "ラベルを作成できませんでした。";
  } finally {
    loading.value = false;
  }
});
const printLabels = async () => {
  try {
    await apiPost("/api/v1/labels/print", { asset_ids: props.assetIds });
    window.print();
  } catch (cause) {
    error.value =
      cause instanceof Error
        ? cause.message
        : "印刷履歴を保存できませんでした。";
  }
};
</script>

<template>
  <div
    class="modal-backdrop label-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="ラベル印刷プレビュー"
  >
    <section class="modal label-modal">
      <div class="modal-head no-print">
        <div>
          <span class="eyebrow">LABEL PREVIEW</span>
          <h2>A4ラベル印刷</h2>
        </div>
        <div>
          <button @click="emit('close')">閉じる</button
          ><button
            class="primary"
            :disabled="loading || labels.length === 0"
            @click="printLabels"
          >
            印刷する
          </button>
        </div>
      </div>
      <p v-if="loading">ラベルを生成しています…</p>
      <p v-if="error" class="notice notice--error">{{ error }}</p>
      <div class="label-sheet">
        <article
          v-for="label in labels"
          :key="label.id"
          class="equipment-label"
        >
          <div>
            <strong>CINEGU</strong><span>{{ label.asset_code }}</span>
            <p>{{ label.short_name || label.name }}</p>
          </div>
          <img :src="label.qr_image" :alt="`${label.asset_code}のQRコード`" />
        </article>
      </div>
    </section>
  </div>
</template>
