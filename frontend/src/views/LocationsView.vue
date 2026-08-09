<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { useToast } from '@/composables/useToast'
import { itemService } from '@/services/itemService'
import type { Item, Location, LocationDeleteAction } from '@/types/item'

const locations = ref<Location[]>([])
const items = ref<Item[]>([])
const locationName = ref('')
const isLoading = ref(true)
const isCreating = ref(false)
const isDeleting = ref(false)
const errorMessage = ref('')
const selectedLocation = ref<Location | null>(null)
const deleteAction = ref<LocationDeleteAction['type']>('unset')
const moveTargetId = ref('')
const toast = useToast()

const locationItemCounts = computed(() => {
  const counts = new Map<number, number>()
  items.value.forEach((item) => {
    if (item.locationId !== null)
      counts.set(item.locationId, (counts.get(item.locationId) ?? 0) + 1)
  })
  return counts
})

const otherLocations = computed(() =>
  locations.value.filter((location) => location.id !== selectedLocation.value?.id),
)

const loadData = async () => {
  isLoading.value = true
  errorMessage.value = ''
  try {
    const [loadedLocations, loadedItems] = await Promise.all([
      itemService.getLocations(),
      itemService.getItems(),
    ])
    locations.value = loadedLocations
    items.value = loadedItems
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '場所一覧を取得できませんでした。'
  } finally {
    isLoading.value = false
  }
}

const createLocation = async () => {
  isCreating.value = true
  try {
    const location = await itemService.createLocation(locationName.value)
    locations.value = [...locations.value, location].sort((a, b) =>
      a.name.localeCompare(b.name, 'ja'),
    )
    locationName.value = ''
    toast.success(`「${location.name}」を登録しました`)
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '場所を登録できませんでした。')
  } finally {
    isCreating.value = false
  }
}

const openDeleteDialog = (location: Location) => {
  selectedLocation.value = location
  deleteAction.value = 'unset'
  moveTargetId.value = ''
}

const closeDeleteDialog = () => {
  if (!isDeleting.value) selectedLocation.value = null
}

const deleteLocation = async () => {
  const location = selectedLocation.value
  if (!location) return
  if (deleteAction.value === 'move' && moveTargetId.value === '') {
    toast.error('移動先の場所を選択してください。')
    return
  }

  isDeleting.value = true
  try {
    const action: LocationDeleteAction =
      deleteAction.value === 'move'
        ? { type: 'move', targetLocationId: Number(moveTargetId.value) }
        : { type: 'unset' }
    const affectedItemCount = await itemService.deleteLocation(location.id, action)
    locations.value = locations.value.filter((current) => current.id !== location.id)
    items.value = items.value.map((item) =>
      item.locationId === location.id
        ? { ...item, locationId: action.type === 'move' ? action.targetLocationId : null }
        : item,
    )
    selectedLocation.value = null
    toast.success(
      affectedItemCount > 0
        ? `「${location.name}」を削除し、${affectedItemCount}件の品目を更新しました`
        : `「${location.name}」を削除しました`,
    )
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '場所を削除できませんでした。')
  } finally {
    isDeleting.value = false
  }
}

onMounted(loadData)
</script>

<template>
  <section class="page-section page-section--locations">
    <div class="content-width content-width--locations">
      <RouterLink class="back-link" to="/">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m14 6-6 6 6 6" /></svg>
        品目一覧へ戻る
      </RouterLink>

      <div class="eyebrow"><span /> LOCATIONS</div>
      <div class="page-heading">
        <h1>場所を管理する</h1>
        <p>場所を登録し、品目の保管・設置場所を整理できます。</p>
      </div>

      <div class="location-layout">
        <form class="location-create-card" @submit.prevent="createLocation">
          <h2>新しい場所を登録</h2>
          <p>場所名は50文字まで入力できます。</p>
          <label class="visually-hidden" for="location-name">場所名</label>
          <div class="location-create-card__input">
            <input
              id="location-name"
              v-model="locationName"
              type="text"
              maxlength="50"
              placeholder="例：会議室 A"
              :disabled="isCreating"
            />
            <button
              class="button button--primary"
              type="submit"
              :disabled="isCreating || !locationName.trim()"
            >
              {{ isCreating ? '登録中…' : '登録する' }}
            </button>
          </div>
        </form>

        <div v-if="isLoading" class="location-loading" aria-busy="true">場所を読み込み中です…</div>
        <div v-else-if="errorMessage" class="error-state" role="alert">
          <span class="error-state__icon" aria-hidden="true">!</span>
          <div>
            <h2>場所を読み込めませんでした</h2>
            <p>{{ errorMessage }}</p>
          </div>
          <button class="button button--secondary" type="button" @click="loadData">
            再読み込み
          </button>
        </div>
        <div v-else-if="locations.length === 0" class="filtered-empty">
          <h2>登録された場所がありません</h2>
          <p>上のフォームから最初の場所を登録してください。</p>
        </div>
        <div v-else class="location-list">
          <article v-for="location in locations" :key="location.id" class="location-card">
            <div class="location-card__marker" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 21s7-5.1 7-12a7 7 0 1 0-14 0c0 6.9 7 12 7 12Z" />
                <circle cx="12" cy="9" r="2.2" />
              </svg>
            </div>
            <div class="location-card__body">
              <h2>{{ location.name }}</h2>
              <p>{{ locationItemCounts.get(location.id) ?? 0 }} 件の品目に設定中</p>
            </div>
            <button
              class="icon-button icon-button--danger"
              type="button"
              :aria-label="`${location.name}を削除`"
              @click="openDeleteDialog(location)"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M4 7h16M10 11v6m4-6v6M9 7l1-3h4l1 3m-9 0 1 14h10l1-14" />
              </svg>
            </button>
          </article>
        </div>
      </div>
    </div>

    <div
      v-if="selectedLocation"
      class="modal-backdrop"
      role="presentation"
      @click.self="closeDeleteDialog"
    >
      <section
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-location-title"
      >
        <div class="modal__icon modal__icon--danger" aria-hidden="true">!</div>
        <h2 id="delete-location-title">「{{ selectedLocation.name }}」を削除しますか？</h2>
        <p>この場所が設定されている品目の扱いを選択してください。</p>
        <div class="delete-options">
          <label class="radio-option">
            <input v-model="deleteAction" type="radio" value="unset" />
            <span
              ><strong>未設定に変更する</strong
              ><small>該当する品目の場所を未設定にします。</small></span
            >
          </label>
          <label class="radio-option">
            <input v-model="deleteAction" type="radio" value="move" />
            <span
              ><strong>別の場所へ一括移動する</strong
              ><small>該当する品目を選択した場所へ移動します。</small></span
            >
          </label>
          <label v-if="deleteAction === 'move'" class="move-target">
            <span>移動先の場所</span>
            <select v-model="moveTargetId">
              <option value="" disabled>移動先を選択</option>
              <option
                v-for="location in otherLocations"
                :key="location.id"
                :value="String(location.id)"
              >
                {{ location.name }}
              </option>
            </select>
          </label>
        </div>
        <div class="modal__actions">
          <button
            class="button button--ghost"
            type="button"
            :disabled="isDeleting"
            @click="closeDeleteDialog"
          >
            キャンセル
          </button>
          <button
            class="button button--danger"
            type="button"
            :disabled="isDeleting"
            @click="deleteLocation"
          >
            {{ isDeleting ? '削除中…' : '削除する' }}
          </button>
        </div>
      </section>
    </div>
  </section>
</template>
