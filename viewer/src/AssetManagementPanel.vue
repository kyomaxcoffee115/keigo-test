<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";

import { apiPost, apiRequest } from "./api.js";
import QrScanner from "./QrScanner.vue";

defineProps<{ online: boolean }>();
const emit = defineEmits<{ saved: [] }>();
interface Location {
  id: number;
  name: string;
  location_code: string;
}
interface AssetDetail {
  id: number;
  asset_code: string;
  name: string;
  short_name: string;
  manufacturer: string;
  model_number: string;
  serial_number: string | null;
  location_id: number;
  notes: string;
  version: number;
  parent?: { asset_code: string; name: string } | null;
}
interface AssetOption {
  id: number;
  asset_code: string;
  name: string;
  manufacturer: string;
  model_number: string;
}

const locations = ref<Location[]>([]);
const assets = ref<AssetOption[]>([]);
const mode = ref<"create" | "edit">("create");
const editCode = ref("");
const parentCode = ref("");
const childCode = ref("");
const createParentCode = ref("");
const scannerTarget = ref<"edit" | "create_parent" | "parent" | "child" | null>(
  null,
);
const busy = ref(false);
const message = ref("");
const error = ref("");
const selectedParent = computed(() =>
  assets.value.find(
    (asset) => asset.asset_code === createParentCode.value.trim().toUpperCase(),
  ),
);
const form = reactive({
  id: 0,
  asset_code: "",
  name: "",
  short_name: "",
  manufacturer: "",
  model_number: "",
  serial_number: "",
  location_id: null as number | null,
  notes: "",
  version: 1,
  change_reason: "",
});

const clear = () =>
  Object.assign(form, {
    id: 0,
    asset_code: "",
    name: "",
    short_name: "",
    manufacturer: "",
    model_number: "",
    serial_number: "",
    location_id: null,
    notes: "",
    version: 1,
    change_reason: "",
  });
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
const loadAsset = () =>
  run(async () => {
    const asset = await apiRequest<AssetDetail>(
      `/api/v1/assets/by-code/${editCode.value.trim().toUpperCase()}`,
    );
    Object.assign(form, {
      ...asset,
      serial_number: asset.serial_number ?? "",
      change_reason: "",
    });
    parentCode.value = asset.parent?.asset_code ?? "";
    childCode.value = asset.asset_code;
    mode.value = "edit";
  });
const save = () =>
  run(async () => {
    if (!form.location_id) throw new Error("現在地を選択してください。");
    const body = {
      name: form.name,
      short_name: form.short_name,
      manufacturer: form.manufacturer,
      model_number: form.model_number,
      serial_number: form.serial_number || null,
      location_id: form.location_id,
      notes: form.notes,
    };
    if (mode.value === "create") {
      const created = await apiPost<AssetDetail>("/api/v1/assets", body);
      if (createParentCode.value) {
        const parent = await apiRequest<AssetDetail>(
          `/api/v1/assets/by-code/${createParentCode.value.trim().toUpperCase()}`,
        );
        await apiPost("/api/v1/asset-relations", {
          parent_asset_id: parent.id,
          child_asset_id: created.id,
        });
      }
      message.value = `${created.asset_code}を登録しました。`;
      createParentCode.value = "";
      clear();
    } else {
      const updated = await apiRequest<AssetDetail>(
        `/api/v1/assets/${form.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...body,
            version: form.version,
            change_reason: form.change_reason,
          }),
        },
      );
      Object.assign(form, {
        ...updated,
        serial_number: updated.serial_number ?? "",
        change_reason: "",
      });
      message.value = `${updated.asset_code}を更新しました。`;
    }
    emit("saved");
  });
const createRelation = () =>
  run(async () => {
    const [parent, child] = await Promise.all([
      apiRequest<AssetDetail>(
        `/api/v1/assets/by-code/${parentCode.value.trim().toUpperCase()}`,
      ),
      apiRequest<AssetDetail>(
        `/api/v1/assets/by-code/${childCode.value.trim().toUpperCase()}`,
      ),
    ]);
    await apiPost("/api/v1/asset-relations", {
      parent_asset_id: parent.id,
      child_asset_id: child.id,
    });
    message.value = `${child.asset_code}を${parent.asset_code}の付属品に設定しました。`;
    parentCode.value = "";
    childCode.value = "";
  });
const applyScan = (assetCode: string) => {
  if (scannerTarget.value === "edit") {
    editCode.value = assetCode;
    void loadAsset();
  } else if (scannerTarget.value === "create_parent") {
    createParentCode.value = assetCode;
  } else if (scannerTarget.value === "parent") {
    parentCode.value = assetCode;
  } else if (scannerTarget.value === "child") {
    childCode.value = assetCode;
  }
  scannerTarget.value = null;
};
onMounted(async () => {
  const [locationRows, assetPage] = await Promise.all([
    apiRequest<Location[]>("/api/v1/locations"),
    apiRequest<{ items: AssetOption[] }>("/api/v1/assets?page_size=100"),
  ]);
  locations.value = locationRows;
  assets.value = assetPage.items;
});
</script>

<template>
  <section class="management-view">
    <div class="catalog-heading">
      <span class="eyebrow">ASSET SETTINGS</span>
      <h2>機材登録・編集</h2>
      <p>数量ではなく、機材個体を一つずつ登録します。</p>
    </div>
    <p v-if="error" class="notice notice--error">{{ error }}</p>
    <p v-if="message" class="notice notice--success">{{ message }}</p>
    <div class="management-grid">
      <article class="panel management-form">
        <div class="form-tabs">
          <button
            :class="{ active: mode === 'create' }"
            @click="
              mode = 'create';
              clear();
            "
          >
            新規登録</button
          ><button :class="{ active: mode === 'edit' }" @click="mode = 'edit'">
            既存機材を編集
          </button>
        </div>
        <div v-if="mode === 'edit'" class="inline-form">
          <input
            v-model="editCode"
            list="asset-options"
            placeholder="機材ID・名称から選択"
          /><button @click="loadAsset">読み込む</button
          ><button type="button" @click="scannerTarget = 'edit'">QR読取</button>
        </div>
        <form @submit.prevent="save">
          <label
            >名称<input v-model="form.name" required maxlength="100"
          /></label>
          <div class="form-columns">
            <label
              >メーカー<input
                v-model="form.manufacturer"
                required
                maxlength="100" /></label
            ><label
              >型番<input v-model="form.model_number" required maxlength="100"
            /></label>
          </div>
          <div class="form-columns">
            <label
              >短縮名称<input v-model="form.short_name" maxlength="40" /></label
            ><label
              >製造番号<input v-model="form.serial_number" maxlength="100"
            /></label>
          </div>
          <label
            >現在地<select v-model="form.location_id" required>
              <option :value="null">選択してください</option>
              <option
                v-for="location in locations"
                :key="location.id"
                :value="location.id"
              >
                {{ location.location_code }} / {{ location.name }}
              </option>
            </select></label
          ><label
            >備考<textarea
              v-model="form.notes"
              rows="4"
              maxlength="2000"
            /></label
          ><label v-if="mode === 'edit'"
            >変更理由<input
              v-model="form.change_reason"
              required
              maxlength="300" /></label
          ><label v-if="mode === 'create'"
            >所属する親機材（任意）
            <div class="input-with-action">
              <input
                v-model="createParentCode"
                list="asset-options"
                placeholder="機材IDまたは名称で候補を選択"
              /><button type="button" @click="scannerTarget = 'create_parent'">
                QR読取
              </button>
            </div>
            <small v-if="selectedParent"
              >{{ selectedParent.name }} / {{ selectedParent.manufacturer }}
              {{ selectedParent.model_number }}</small
            ><small v-else
              >空欄なら単独機材です。付属品にも独立した機材IDが発行されます。</small
            ></label
          ><button class="primary" :disabled="busy || !online">
            {{ mode === "create" ? "個体IDを発行して登録" : "変更を保存" }}
          </button>
        </form>
      </article>
      <article class="panel relation-form">
        <span class="eyebrow">PARENT / ACCESSORY</span>
        <h2>親子機材設定</h2>
        <p>
          付属品にも独立した機材IDが必要です。循環や二重所属は自動的に拒否されます。
        </p>
        <p>
          セット本体を「親」、単独IDを持つ同梱物を「子」として、候補またはQRから選択します。
        </p>
        <label
          >親機材
          <div class="input-with-action">
            <input
              v-model="parentCode"
              list="asset-options"
              placeholder="ID・名称・型番で選択"
            /><button type="button" @click="scannerTarget = 'parent'">
              QR読取
            </button>
          </div></label
        ><label
          >子機材・付属品
          <div class="input-with-action">
            <input
              v-model="childCode"
              list="asset-options"
              placeholder="ID・名称・型番で選択"
            /><button type="button" @click="scannerTarget = 'child'">
              QR読取
            </button>
          </div></label
        ><button
          class="primary"
          :disabled="busy || !online"
          @click="createRelation"
        >
          付属品として設定
        </button>
      </article>
    </div>
    <datalist id="asset-options">
      <option v-for="asset in assets" :key="asset.id" :value="asset.asset_code">
        {{ asset.name }} / {{ asset.manufacturer }} {{ asset.model_number }}
      </option>
    </datalist>
    <QrScanner
      v-if="scannerTarget"
      @scanned="applyScan"
      @close="scannerTarget = null"
    />
  </section>
</template>
