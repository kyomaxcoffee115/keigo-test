<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { apiRequest, AuthError } from '@/services/authService'
import { itemService } from '@/services/itemService'

const route = useRoute()
const page = computed(() => String(route.params.page))
const title = computed(
  () =>
    ({
      dashboard: 'ダッシュボード',
      inventory: '在庫管理',
      stocktakes: '棚卸管理',
      purchases: '発注管理',
      csv: 'CSV管理',
      admin: 'アカウント管理',
      audit: '操作履歴',
      backups: 'バックアップ',
    })[page.value] ?? '業務アプリ',
)
// 業務APIごとに異なるテーブル行を表示する汎用ビューのため、表示用データは動的に扱う。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const data = ref<any>([])
const error = ref('')
const locations = ref<Array<{ id: number; name: string }>>([])
const movement = ref({
  item_id: '',
  quantity: '',
  movement_type: 'receipt',
  from_location_id: '',
  to_location_id: '',
  reason: '',
})
const stocktakeLocationId = ref('')
const supplier = ref({ name: '', contact: '' })
const order = ref({ supplier_id: '', item_id: '', quantity: '', note: '' })
const selectedFile = ref<File | null>(null)
const importType = ref<'items' | 'inventory'>('items')
const preview = ref<Record<string, unknown> | null>(null)
const load = async () => {
  error.value = ''
  try {
    if (page.value === 'dashboard') data.value = await apiRequest('/api/dashboard')
    else if (page.value === 'inventory') data.value = await apiRequest('/api/inventory')
    else if (page.value === 'stocktakes') data.value = await apiRequest('/api/stocktakes')
    else if (page.value === 'purchases') data.value = await apiRequest('/api/purchase-orders')
    else if (page.value === 'admin') data.value = await apiRequest('/api/admin/users')
    else if (page.value === 'audit') data.value = await apiRequest('/api/audit-logs')
    else if (page.value === 'backups') data.value = await apiRequest('/api/admin/backups')
    else data.value = []
    locations.value = await itemService.getLocations()
  } catch (cause) {
    error.value =
      cause instanceof AuthError || cause instanceof Error
        ? cause.message
        : '読み込めませんでした。'
  }
}
const createMovement = async () => {
  try {
    await apiRequest('/api/stock-movements', {
      method: 'POST',
      body: JSON.stringify({
        ...movement.value,
        item_id: Number(movement.value.item_id),
        quantity: Number(movement.value.quantity),
        from_location_id: movement.value.from_location_id
          ? Number(movement.value.from_location_id)
          : null,
        to_location_id: movement.value.to_location_id
          ? Number(movement.value.to_location_id)
          : null,
      }),
    })
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '登録できませんでした。'
  }
}
const createStocktake = async () => {
  try {
    await apiRequest('/api/stocktakes', {
      method: 'POST',
      body: JSON.stringify({ location_id: Number(stocktakeLocationId.value) }),
    })
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '棚卸を開始できませんでした。'
  }
}
const createSupplier = async () => {
  try {
    await apiRequest('/api/suppliers', { method: 'POST', body: JSON.stringify(supplier.value) })
    supplier.value = { name: '', contact: '' }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '仕入先を登録できませんでした。'
  }
}
const createOrder = async () => {
  try {
    await apiRequest('/api/purchase-orders', {
      method: 'POST',
      body: JSON.stringify({
        supplier_id: Number(order.value.supplier_id),
        note: order.value.note,
        lines: [{ item_id: Number(order.value.item_id), quantity: Number(order.value.quantity) }],
      }),
    })
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '発注を作成できませんでした。'
  }
}
const createBackup = async () => {
  try {
    await apiRequest('/api/admin/backups', { method: 'POST' })
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'バックアップを作成できませんでした。'
  }
}
const selectFile = (event: Event) => {
  selectedFile.value = (event.target as HTMLInputElement).files?.[0] ?? null
}
const previewCsv = async () => {
  if (!selectedFile.value) return
  const form = new FormData()
  form.append('file', selectedFile.value)
  try {
    preview.value = await apiRequest(`/api/csv/imports/${importType.value}/preview`, {
      method: 'POST',
      body: form,
      headers: {},
    })
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '確認できませんでした。'
  }
}
const commitCsv = async () => {
  if (!preview.value?.import_id) return
  try {
    await apiRequest(`/api/csv/imports/${preview.value.import_id}/commit`, { method: 'POST' })
    preview.value = null
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '確定できませんでした。'
  }
}
const updateUser = async (user: Record<string, unknown>) => {
  try {
    await apiRequest(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: user.status, role: user.role }),
    })
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '更新できませんでした。'
  }
}
onMounted(load)
</script>
<template>
  <!-- eslint-disable vue/multiline-html-element-content-newline -->
  <section class="page-section">
    <div class="content-width">
      <div class="page-heading">
        <div class="eyebrow"><span /> OPERATIONS</div>
        <h1>{{ title }}</h1>
        <p>シネ求の業務データを安全に確認・管理します。</p>
      </div>
      <p v-if="error" class="form-error">{{ error }}</p>
      <div v-if="page === 'dashboard' && !Array.isArray(data)" class="stat-grid">
        <article v-for="(value, key) in data" :key="String(key)" class="stat-card">
          <small>{{ key }}</small
          ><strong v-if="typeof value !== 'object'">{{ value }}</strong
          ><span v-else>最新の操作を確認できます</span>
        </article>
      </div>
      <template v-else-if="page === 'inventory'"
        ><form class="form-card compact-form" @submit.prevent="createMovement">
          <h2>在庫を記録</h2>
          <label>品目ID<input v-model="movement.item_id" inputmode="numeric" required /></label
          ><label>数量<input v-model="movement.quantity" inputmode="numeric" required /></label
          ><label
            >種別<select v-model="movement.movement_type">
              <option value="receipt">入庫</option>
              <option value="issue">出庫</option>
              <option value="transfer">移動</option>
              <option value="adjustment">調整</option>
            </select></label
          ><label
            >移動元<select v-model="movement.from_location_id">
              <option value="">指定なし</option>
              <option v-for="location in locations" :key="location.id" :value="location.id">
                {{ location.name }}
              </option>
            </select></label
          ><label
            >移動先<select v-model="movement.to_location_id">
              <option value="">指定なし</option>
              <option v-for="location in locations" :key="location.id" :value="location.id">
                {{ location.name }}
              </option>
            </select></label
          ><label>理由<input v-model="movement.reason" /></label
          ><button class="button button--primary">記録する</button>
        </form>
        <table class="data-table">
          <thead>
            <tr>
              <th>品目</th>
              <th>場所</th>
              <th>数量</th>
              <th>更新</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in data" :key="`${row.item_id}-${row.location_id}`">
              <td>#{{ row.item_id }} {{ row.item_name }}</td>
              <td>{{ row.location_icon }} {{ row.location_name }}</td>
              <td>{{ row.quantity }}</td>
              <td>{{ row.updated_at }}</td>
            </tr>
          </tbody>
        </table></template
      >
      <template v-else-if="page === 'stocktakes'"
        ><form class="form-card compact-form" @submit.prevent="createStocktake">
          <h2>棚卸を開始</h2>
          <label
            >場所<select v-model="stocktakeLocationId" required>
              <option value="">選択してください</option>
              <option v-for="location in locations" :key="location.id" :value="location.id">
                {{ location.name }}
              </option>
            </select></label
          ><button class="button button--primary">開始する</button>
        </form>
        <table class="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>場所</th>
              <th>状態</th>
              <th>開始日</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in data" :key="row.id">
              <td>{{ row.id }}</td>
              <td>{{ row.location_name }}</td>
              <td>{{ row.status }}</td>
              <td>{{ row.created_at }}</td>
            </tr>
          </tbody>
        </table></template
      >
      <template v-else-if="page === 'purchases'"
        ><form class="form-card compact-form" @submit.prevent="createSupplier">
          <h2>仕入先を登録</h2>
          <label>仕入先名<input v-model="supplier.name" required /></label
          ><label>連絡先<input v-model="supplier.contact" /></label
          ><button class="button">登録</button>
        </form>
        <form class="form-card compact-form" @submit.prevent="createOrder">
          <h2>発注を作成</h2>
          <label>仕入先ID<input v-model="order.supplier_id" required /></label
          ><label>品目ID<input v-model="order.item_id" required /></label
          ><label>数量<input v-model="order.quantity" required /></label
          ><label>メモ<input v-model="order.note" /></label
          ><button class="button button--primary">下書き作成</button>
        </form>
        <table class="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>仕入先</th>
              <th>状態</th>
              <th>作成日</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in data" :key="row.id">
              <td>{{ row.id }}</td>
              <td>{{ row.supplier_name }}</td>
              <td>{{ row.status }}</td>
              <td>{{ row.created_at }}</td>
            </tr>
          </tbody>
        </table></template
      >
      <template v-else-if="page === 'csv'"
        ><div class="form-card">
          <h2>CSV入出力</h2>
          <p>
            <a href="/api/csv/exports/items">品目マスターを出力</a>
            <a href="/api/csv/exports/inventory">場所別在庫を出力</a>
          </p>
          <label
            >種類<select v-model="importType">
              <option value="items">品目マスター</option>
              <option value="inventory">場所別在庫</option>
            </select></label
          ><input type="file" accept=".csv,text/csv" @change="selectFile" /><button
            class="button button--primary"
            @click="previewCsv"
          >
            プレビュー
          </button>
          <div v-if="preview">
            <p>新規 {{ preview.create_count }}件 / 更新 {{ preview.update_count }}件</p>
            <ul v-if="Array.isArray(preview.errors)">
              <li v-for="message in preview.errors" :key="String(message)">{{ message }}</li>
            </ul>
            <button v-if="preview.valid" class="button button--primary" @click="commitCsv">
              この内容で確定
            </button>
          </div>
        </div></template
      >
      <template v-else-if="page === 'admin'"
        ><table class="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>表示名</th>
              <th>状態</th>
              <th>権限</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="user in data" :key="String(user.id)">
              <td>{{ user.user_id }}</td>
              <td>{{ user.display_name }}</td>
              <td>
                <select v-model="user.status">
                  <option value="pending">承認待ち</option>
                  <option value="active">有効</option>
                  <option value="suspended">停止</option>
                  <option value="rejected">却下</option>
                </select>
              </td>
              <td>
                <select v-model="user.role">
                  <option value="viewer">閲覧者</option>
                  <option value="operator">担当者</option>
                  <option value="admin">管理者</option>
                </select>
              </td>
              <td><button class="button" @click="updateUser(user)">保存</button></td>
            </tr>
          </tbody>
        </table></template
      >
      <template v-else-if="page === 'backups'"
        ><button class="button button--primary" @click="createBackup">
          今すぐバックアップを作成
        </button>
        <table class="data-table">
          <thead>
            <tr>
              <th>ファイル</th>
              <th>サイズ</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="backup in data" :key="backup.name">
              <td>{{ backup.name }}</td>
              <td>{{ backup.size }}</td>
              <td><a :href="`/api/admin/backups/${backup.name}/download`">ダウンロード</a></td>
            </tr>
          </tbody>
        </table></template
      >
      <template v-else
        ><table class="data-table">
          <thead>
            <tr>
              <th v-for="key in Object.keys(data[0] ?? {})" :key="key">{{ key }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in data" :key="index">
              <td v-for="(value, key) in row" :key="String(key)">
                {{ typeof value === 'object' ? JSON.stringify(value) : value }}
              </td>
            </tr>
          </tbody>
        </table></template
      >
    </div>
  </section>
</template>
