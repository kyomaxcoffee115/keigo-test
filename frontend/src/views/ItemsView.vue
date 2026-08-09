<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import EmptyState from '@/components/EmptyState.vue'
import LoadingTable from '@/components/LoadingTable.vue'
import { itemService } from '@/services/itemService'
import type { Item } from '@/types/item'
import { formatDate, formatPrice } from '@/utils/formatters'

const items = ref<Item[]>([])
const isLoading = ref(true)
const errorMessage = ref('')

const loadItems = async () => {
  isLoading.value = true
  errorMessage.value = ''

  try {
    items.value = await itemService.getItems()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '品目一覧を取得できませんでした。'
  } finally {
    isLoading.value = false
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
          <p>登録済みの品目情報を確認できます。</p>
        </div>
        <RouterLink class="button button--primary page-heading__action" to="/register">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
          新しい品目を登録
        </RouterLink>
      </div>

      <div v-if="!isLoading && !errorMessage && items.length" class="list-summary">
        <span>登録品目</span>
        <strong>{{ items.length }}</strong>
        <span>件</span>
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

      <div v-else class="table-wrap">
        <table class="item-table">
          <caption class="visually-hidden">
            登録済み品目の一覧
          </caption>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">品目名</th>
              <th scope="col">金額</th>
              <th scope="col">コメント</th>
              <th scope="col">登録日時</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td data-label="ID">
                <span class="item-id">#{{ item.id }}</span>
              </td>
              <td data-label="品目名">
                <strong class="item-name">{{ item.name }}</strong>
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
    </div>
  </section>
</template>
