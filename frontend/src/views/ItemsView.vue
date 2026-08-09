<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import EmptyState from '@/components/EmptyState.vue'
import LoadingTable from '@/components/LoadingTable.vue'
import { useToast } from '@/composables/useToast'
import { type SortDirection, type SortKey } from '@/features/items/itemList'
import { readSortPreference, writeSortPreference } from '@/features/items/sortPreference'
import { getLocationIcon } from '@/features/locations/presentation'
import { itemService } from '@/services/itemService'
import type { Item, Location } from '@/types/item'
import { formatDate, formatPrice } from '@/utils/formatters'

const items = ref<Item[]>([])
const locations = ref<Location[]>([])
const isLoading = ref(true)
const errorMessage = ref('')
const selectedLocationId = ref('all')
const favoriteOnly = ref(false)
const searchDraft = ref('')
const searchQuery = ref('')
const initialSortPreference = readSortPreference()
const sortKey = ref<SortKey>(initialSortPreference.key)
const sortDirection = ref<SortDirection>(initialSortPreference.direction)
const page = ref(1)
const pageSize = ref<10 | 30>(10)
const total = ref(0)
const totalPages = ref(1)
const updatingItemId = ref<number | null>(null)
const deletingItemId = ref<number | null>(null)
const selectedItem = ref<Item | null>(null)
const toast = useToast()
let latestLoadId = 0

const locationNames = computed(
  () => new Map(locations.value.map((location) => [location.id, location.name])),
)
const isFiltered = computed(
  () => selectedLocationId.value !== 'all' || favoriteOnly.value || Boolean(searchQuery.value),
)
const firstVisibleItem = computed(() =>
  total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1,
)
const lastVisibleItem = computed(() => Math.min(page.value * pageSize.value, total.value))

const getLocationName = (locationId: number | null) =>
  locationId === null ? '未設定' : (locationNames.value.get(locationId) ?? '未設定')

const openItemDetail = (item: Item) => {
  selectedItem.value = item
}

const closeItemDetail = () => {
  selectedItem.value = null
}

const handleRowKeydown = (item: Item, event: KeyboardEvent) => {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  openItemDetail(item)
}

const handleEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeItemDetail()
}

const loadItems = async () => {
  const loadId = ++latestLoadId
  isLoading.value = true
  errorMessage.value = ''

  try {
    const locationId =
      selectedLocationId.value === 'all'
        ? undefined
        : selectedLocationId.value === 'unset'
          ? ('unset' as const)
          : Number(selectedLocationId.value)
    const [loadedItems, loadedLocations] = await Promise.all([
      itemService.getItemPage({
        sort: sortKey.value,
        order: sortDirection.value,
        favorite: favoriteOnly.value,
        search: searchQuery.value,
        page: page.value,
        pageSize: pageSize.value,
        ...(locationId === undefined ? {} : { locationId }),
      }),
      locations.value.length === 0 ? itemService.getLocations() : Promise.resolve(locations.value),
    ])
    if (loadId !== latestLoadId) return
    if (page.value > loadedItems.totalPages) {
      page.value = loadedItems.totalPages
      return
    }
    items.value = loadedItems.items
    total.value = loadedItems.total
    totalPages.value = loadedItems.totalPages
    locations.value = loadedLocations
  } catch (error) {
    if (loadId !== latestLoadId) return
    errorMessage.value = error instanceof Error ? error.message : '品目一覧を取得できませんでした。'
  } finally {
    if (loadId === latestLoadId) isLoading.value = false
  }
}

const toggleFavorite = async (item: Item) => {
  updatingItemId.value = item.id
  try {
    const updatedItem = await itemService.setFavorite(item.id, !item.isFavorite)
    if (favoriteOnly.value && !updatedItem.isFavorite) await loadItems()
    else {
      items.value = items.value.map((currentItem) =>
        currentItem.id === updatedItem.id ? updatedItem : currentItem,
      )
    }
    toast.success(updatedItem.isFavorite ? 'お気に入りに登録しました' : 'お気に入りを解除しました')
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'お気に入りを変更できませんでした。')
  } finally {
    updatingItemId.value = null
  }
}

const changeItemLocation = async (item: Item, event: Event) => {
  const select = event.target as HTMLSelectElement
  const locationId = select.value === '' ? null : Number(select.value)
  updatingItemId.value = item.id
  try {
    const updatedItem = await itemService.updateLocation(item.id, locationId)
    const remainsVisible =
      selectedLocationId.value === 'all' ||
      (selectedLocationId.value === 'unset' && locationId === null) ||
      Number(selectedLocationId.value) === locationId
    if (remainsVisible) {
      items.value = items.value.map((currentItem) =>
        currentItem.id === updatedItem.id ? updatedItem : currentItem,
      )
    } else await loadItems()
    toast.success(`場所を「${getLocationName(locationId)}」に変更しました`)
  } catch (error) {
    select.value = item.locationId === null ? '' : String(item.locationId)
    toast.error(error instanceof Error ? error.message : '場所を変更できませんでした。')
  } finally {
    updatingItemId.value = null
  }
}

const deleteItem = async (item: Item) => {
  if (!window.confirm(`「${item.name}」を削除しますか？この操作は元に戻せません。`)) return
  deletingItemId.value = item.id
  try {
    await itemService.deleteItem(item.id)
    toast.success(`「${item.name}」を削除しました`)
    await loadItems()
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '品目を削除できませんでした。')
  } finally {
    deletingItemId.value = null
  }
}

const applySearch = () => {
  searchQuery.value = searchDraft.value.trim()
  if (page.value === 1) void loadItems()
  else page.value = 1
}

const clearFilters = () => {
  selectedLocationId.value = 'all'
  favoriteOnly.value = false
  searchDraft.value = ''
  searchQuery.value = ''
  if (page.value === 1) void loadItems()
  else page.value = 1
}

const resetPage = () => {
  if (page.value === 1) void loadItems()
  else page.value = 1
}

watch([selectedLocationId, favoriteOnly, sortKey, sortDirection, pageSize], resetPage)
watch([sortKey, sortDirection], ([key, direction]) => {
  writeSortPreference({ key, direction })
})
watch(page, loadItems)
onMounted(() => {
  window.addEventListener('keydown', handleEscape)
  void loadItems()
})
onBeforeUnmount(() => window.removeEventListener('keydown', handleEscape))
</script>

<template>
  <section class="page-section page-section--list">
    <div class="content-width">
      <div class="eyebrow"><span /> INVENTORY</div>
      <div class="page-heading page-heading--split">
        <div>
          <h1>品目一覧</h1>
          <p>登録済みの品目情報を確認・整理できます。</p>
        </div>
        <div class="page-heading__actions">
          <RouterLink class="button button--secondary" to="/locations">場所を管理</RouterLink>
          <RouterLink class="button button--primary" to="/register">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
            新しい品目を登録
          </RouterLink>
        </div>
      </div>

      <div v-if="!isLoading && !errorMessage && total" class="list-summary">
        <span>表示中</span>
        <strong>{{ firstVisibleItem }}〜{{ lastVisibleItem }}</strong>
        <span>/ {{ total }} 件</span>
      </div>

      <LoadingTable v-if="isLoading" />

      <div v-else-if="errorMessage" class="error-state" role="alert">
        <span class="error-state__icon" aria-hidden="true">!</span>
        <div>
          <h2>品目一覧を読み込めませんでした</h2>
          <p>{{ errorMessage }}</p>
        </div>
        <button class="button button--secondary" type="button" @click="loadItems">
          再読み込み
        </button>
      </div>

      <EmptyState v-else-if="total === 0 && !isFiltered" />

      <template v-else>
        <div class="list-controls" aria-label="一覧の表示設定">
          <form class="item-search" role="search" @submit.prevent="applySearch">
            <label for="item-search">品目を検索</label>
            <div>
              <input
                id="item-search"
                v-model="searchDraft"
                type="search"
                maxlength="100"
                placeholder="品目名・コメント"
              />
              <button type="submit">検索</button>
            </div>
          </form>
          <label class="control-field">
            <span>場所で絞り込み</span>
            <select v-model="selectedLocationId">
              <option value="all">すべての場所</option>
              <option value="unset">未設定</option>
              <option v-for="location in locations" :key="location.id" :value="String(location.id)">
                {{ getLocationIcon(location.icon) }} {{ location.name }}
              </option>
            </select>
          </label>
          <label class="favorite-filter">
            <input v-model="favoriteOnly" type="checkbox" />
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path
                d="m12 3 2.78 5.63L21 9.54l-4.5 4.39 1.06 6.2L12 17.2l-5.56 2.93 1.06-6.2L3 9.54l6.22-.91L12 3Z"
              />
            </svg>
            お気に入りのみ
          </label>
          <label class="control-field">
            <span>並べ替え</span>
            <select v-model="sortKey">
              <option value="id">ID</option>
              <option value="createdAt">登録日時</option>
              <option value="name">品目名</option>
              <option value="price">金額</option>
              <option value="location">場所</option>
            </select>
          </label>
          <button
            class="sort-direction"
            type="button"
            :aria-label="sortDirection === 'asc' ? '昇順。降順へ切り替え' : '降順。昇順へ切り替え'"
            @click="sortDirection = sortDirection === 'asc' ? 'desc' : 'asc'"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path v-if="sortDirection === 'asc'" d="m8 11 4-4 4 4M12 7v10" />
              <path v-else d="m8 13 4 4 4-4M12 17V7" />
            </svg>
            {{ sortDirection === 'asc' ? '昇順' : '降順' }}
          </button>
          <label class="control-field control-field--compact">
            <span>1ページの件数</span>
            <select v-model="pageSize">
              <option :value="10">10件</option>
              <option :value="30">30件</option>
            </select>
          </label>
        </div>

        <div v-if="items.length === 0" class="filtered-empty">
          <h2>該当する品目がありません</h2>
          <p>検索条件や絞り込み条件を変更してください。</p>
          <button class="text-button" type="button" @click="clearFilters">
            条件をすべて解除する
          </button>
        </div>

        <div v-else class="table-wrap table-wrap--wide">
          <table class="item-table item-table--enhanced">
            <caption class="visually-hidden">
              登録済み品目の一覧
            </caption>
            <thead>
              <tr>
                <th scope="col"><span class="visually-hidden">お気に入り</span></th>
                <th scope="col">ID</th>
                <th scope="col">品目名</th>
                <th scope="col">場所</th>
                <th scope="col">金額</th>
                <th scope="col">コメント</th>
                <th scope="col">登録日時</th>
                <th scope="col"><span class="visually-hidden">操作</span></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in items"
                :key="item.id"
                class="item-row"
                tabindex="0"
                :aria-label="`${item.name}の詳細を表示`"
                @click="openItemDetail(item)"
                @keydown="handleRowKeydown(item, $event)"
              >
                <td data-label="お気に入り" @click.stop>
                  <button
                    class="favorite-button"
                    :class="{ 'is-favorite': item.isFavorite }"
                    type="button"
                    :disabled="updatingItemId === item.id"
                    :aria-label="
                      item.isFavorite
                        ? `${item.name}をお気に入りから解除`
                        : `${item.name}をお気に入りに登録`
                    "
                    @click="toggleFavorite(item)"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <path
                        d="m12 3 2.78 5.63L21 9.54l-4.5 4.39 1.06 6.2L12 17.2l-5.56 2.93 1.06-6.2L3 9.54l6.22-.91L12 3Z"
                      />
                    </svg>
                  </button>
                </td>
                <td data-label="ID">
                  <span class="item-id">#{{ item.id }}</span>
                </td>
                <td data-label="品目名">
                  <strong class="item-name">{{ item.name }}</strong>
                </td>
                <td data-label="場所" @click.stop>
                  <div class="location-select-wrap">
                    <select
                      class="location-select"
                      :value="item.locationId ?? ''"
                      :disabled="updatingItemId === item.id"
                      :aria-label="`${item.name}の場所`"
                      @change="changeItemLocation(item, $event)"
                    >
                      <option value="">未設定</option>
                      <option v-for="location in locations" :key="location.id" :value="location.id">
                        {{ getLocationIcon(location.icon) }} {{ location.name }}
                      </option>
                    </select>
                  </div>
                </td>
                <td data-label="金額">
                  <span class="item-price">{{ formatPrice(item.price) }}</span>
                </td>
                <td data-label="コメント">
                  <span v-if="item.comment" class="item-comment">{{ item.comment }}</span>
                  <span v-else class="item-empty">—</span>
                </td>
                <td data-label="登録日時">
                  <time :datetime="item.createdAt">{{ formatDate(item.createdAt) }}</time>
                </td>
                <td data-label="操作" @click.stop>
                  <button
                    class="delete-item-button"
                    type="button"
                    :disabled="deletingItemId === item.id"
                    :aria-label="`${item.name}を削除`"
                    @click="deleteItem(item)"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <path d="M4 7h16M10 11v6m4-6v6M9 7l1-3h4l1 3m-9 0 1 14h10l1-14" />
                    </svg>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <nav v-if="totalPages > 1" class="pagination" aria-label="品目一覧のページ">
          <button type="button" :disabled="page === 1" @click="page -= 1">前のページ</button>
          <span
            ><strong>{{ page }}</strong> / {{ totalPages }} ページ</span
          >
          <button type="button" :disabled="page === totalPages" @click="page += 1">
            次のページ
          </button>
        </nav>
      </template>
    </div>

    <div
      v-if="selectedItem"
      class="modal-backdrop"
      role="presentation"
      @click.self="closeItemDetail"
    >
      <section
        class="modal item-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-detail-title"
      >
        <div class="item-detail-modal__header">
          <div>
            <span class="item-id">#{{ selectedItem.id }}</span>
            <h2 id="item-detail-title">{{ selectedItem.name }}</h2>
          </div>
          <button
            class="modal-close"
            type="button"
            aria-label="詳細を閉じる"
            @click="closeItemDetail"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <dl class="item-detail-list">
          <div>
            <dt>金額</dt>
            <dd>{{ formatPrice(selectedItem.price) }}</dd>
          </div>
          <div>
            <dt>場所</dt>
            <dd>
              <span v-if="selectedItem.locationId" aria-hidden="true">
                {{
                  getLocationIcon(
                    locations.find((location) => location.id === selectedItem?.locationId)?.icon ??
                      'pin',
                  )
                }}
              </span>
              {{ getLocationName(selectedItem.locationId) }}
            </dd>
          </div>
          <div>
            <dt>お気に入り</dt>
            <dd>{{ selectedItem.isFavorite ? '登録済み' : '未登録' }}</dd>
          </div>
          <div>
            <dt>登録日時</dt>
            <dd>
              <time :datetime="selectedItem.createdAt">{{
                formatDate(selectedItem.createdAt)
              }}</time>
            </dd>
          </div>
          <div class="item-detail-list__comment">
            <dt>コメント</dt>
            <dd>{{ selectedItem.comment || 'コメントはありません。' }}</dd>
          </div>
        </dl>
        <div class="modal__actions">
          <button class="button button--primary" type="button" @click="closeItemDetail">
            閉じる
          </button>
        </div>
      </section>
    </div>
  </section>
</template>
