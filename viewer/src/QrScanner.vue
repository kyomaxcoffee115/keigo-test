<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { assetCodeFromQr } from "./qr.js";

const emit = defineEmits<{ scanned: [assetCode: string]; close: [] }>();
const readerId = "cinegu-qr-reader";
const running = ref(false);
const error = ref("");
let scanner: import("html5-qrcode").Html5Qrcode | null = null;

const stop = async () => {
  if (scanner?.isScanning) await scanner.stop().catch(() => undefined);
  scanner?.clear();
  scanner = null;
  running.value = false;
};
const start = async () => {
  error.value = "";
  try {
    const { Html5Qrcode } = await import("html5-qrcode");
    scanner = new Html5Qrcode(readerId);
    await scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 240, height: 240 } },
      async (text) => {
        const code = assetCodeFromQr(text);
        if (!code) {
          error.value = "CINEGUの機材QRではありません。";
          return;
        }
        await stop();
        emit("scanned", code);
      },
      () => undefined,
    );
    running.value = true;
  } catch {
    error.value =
      "カメラを開始できません。権限またはHTTPS接続を確認してください。";
    await stop();
  }
};
const close = async () => {
  await stop();
  emit("close");
};
onBeforeUnmount(stop);
</script>

<template>
  <div
    class="modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="QRコード読取"
  >
    <section class="modal scanner-modal">
      <div class="modal-head">
        <div>
          <span class="eyebrow">QR SCANNER</span>
          <h2>機材QRを読み取る</h2>
        </div>
        <button @click="close">閉じる</button>
      </div>
      <div :id="readerId" class="qr-reader" />
      <p v-if="error" class="notice notice--error">{{ error }}</p>
      <button v-if="!running" class="primary" @click="start">
        カメラを開始
      </button>
      <small
        >カメラが使えないPCでは、機材一覧の検索欄へ機材IDを入力できます。</small
      >
    </section>
  </div>
</template>
