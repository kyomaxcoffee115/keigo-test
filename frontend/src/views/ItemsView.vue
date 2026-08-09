<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import EmptyState from '@/components/EmptyState.vue'
import LoadingTable from '@/components/LoadingTable.vue'
import { useToast } from '@/composables/useToast'
import { sortItems, type SortDirection, type SortKey } from '@/features/items/itemList'
import { itemService } from '@/services/itemService'
import type { Item, Location } from '@/types/item'
import { formatDate, formatPrice } from '@/utils/formatters'

const items = ref<Item[]>([])
const locations = ref<Location[]>([])
const isLoading = ref(true)
const errorMessage = ref('')
const selectedLocationId = ref('all')
const sortKey = ref<SortKey>('createdAt')
const sortDirection = ref<SortDirection>('desc')
const updatingItemId = ref<number | null>(null)
const toast = useToast()

const locationNames = computed(
  () => new Map(locations.value.map((location) => [location.id, location.name])),
)
const visibleItems = computed(() => {
  const filteredItems =
    selectedLocationId.value === 'all'
      ? items.value
      : selectedLocationId.value === 'unset'
        ? items.value.filter((item) => item.locationId === null)
        : items.value.filter((item) => item.locationId === Number(selectedLocationId.value))
  return sortItems(filteredItems, locations.value, sortKey.value, sortDirection.value)
})

const getLocationName = (locationId: number | null) =>
  locationId === null ? '未設定' : (locationNames.value.get(locationId) ?? '未設定')

const loadItems = async () => {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const [loadedItems, loadedLocations] = await Promise.all([
      itemService.getItems(),
      itemService.getLocations(),
    ])
    items.value = loadedItems
    locations.value = loadedLocations
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '品目一覧を取得できませんでした。'
  } finally {
    isLoading.value = false
  }
}

const toggleFavorite = async (item: Item) => {
  updatingItemId.value = item.id
  try {
    const updatedItem = await itemService.setFavorite(item.id, !item.isFavorite)
    items.value = items.value.map((currentItem) =>
      currentItem.id === updatedItem.id ? updatedItem : currentItem,
    )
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
    items.value = items.value.map((currentItem) =>
      currentItem.id === updatedItem.id ? updatedItem : currentItem,
    )
    toast.success(`場所を「${getLocationName(locationId)}」に変更しました`)
  } catch (error) {
    select.value = item.locationId === null ? '' : String(item.locationId)
    toast.error(error instanceof Error ? error.message : '場所を変更できませんでした。')
  } finally {
    updatingItemId.value = null
  }
}

onMounted(loadItems)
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

      <div v-if="!isLoading && !errorMessage && items.length" class="list-summary">
        <span>表示中</span>
        <strong>{{ visibleItems.length }}</strong>
        <span>/ {{ items.length }} 件</span>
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

      <EmptyState v-else-if="items.length === 0" />

      <template v-else>
        <div class="list-controls" aria-label="一覧の表示設定">
          <label class="control-field">
            <span>場所で絞り込み</span>
            <select v-model="selectedLocationId">
              <option value="all">すべての場所</option>
              <option value="unset">未設定</option>
              <option v-for="location in locations" :key="location.id" :value="String(location.id)">
                {{ location.name }}
              </option>
            </select>
          </label>
          <label class="control-field">
            <span>並べ替え</span>
            <select v-model="sortKey">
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
        </div>

        <div v-if="visibleItems.length === 0" class="filtered-empty">
          <h2>該当する品目がありません</h2>
          <p>選択中の場所には品目が登録されていません。</p>
          <button class="text-button" type="button" @click="selectedLocationId = 'all'">
            絞り込みを解除する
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
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in visibleItems" :key="item.id">
                <td data-label="お気に入り">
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
                <td data-label="場所">
                  <select
                    class="location-select"
                    :value="item.locationId ?? ''"
                    :disabled="updatingItemId === item.id"
                    :aria-label="`${item.name}の場所`"
                    @change="changeItemLocation(item, $event)"
                  >
                    <option value="">未設定</option>
                    <option v-for="location in locations" :key="location.id" :value="location.id">
                      {{ location.name }}
                    </option>
                  </select>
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
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>
  </section>
</template>
