<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { useToast } from '@/composables/useToast'
import {
  getLocationGenreLabel,
  getLocationIcon,
  locationGenreOptions,
  locationIconOptions,
} from '@/features/locations/presentation'
import { itemService } from '@/services/itemService'
import type {
  Item,
  Location,
  LocationDeleteAction,
  LocationGenre,
  LocationIcon,
} from '@/types/item'

const locations = ref<Location[]>([])
const items = ref<Item[]>([])
const locationName = ref('')
const locationGenre = ref<LocationGenre>('other')
const locationIcon = ref<LocationIcon>('pin')
const isLoading = ref(true)
const isCreating = ref(false)
const isDeleting = ref(false)
const isSaving = ref(false)
const errorMessage = ref('')
const selectedLocation = ref<Location | null>(null)
const editingLocation = ref<Location | null>(null)
const editName = ref('')
const editGenre = ref<LocationGenre>('other')
const editIcon = ref<LocationIcon>('pin')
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
    const location = await itemService.createLocation({
      name: locationName.value,
      genre: locationGenre.value,
      icon: locationIcon.value,
    })
    locations.value = [...locations.value, location].sort((a, b) =>
      a.name.localeCompare(b.name, 'ja'),
    )
    locationName.value = ''
    locationGenre.value = 'other'
    locationIcon.value = 'pin'
    toast.success(`「${location.name}」を登録しました`)
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '場所を登録できませんでした。')
  } finally {
    isCreating.value = false
  }
}

const openEditDialog = (location: Location) => {
  editingLocation.value = location
  editName.value = location.name
  editGenre.value = location.genre
  editIcon.value = location.icon
}

const closeEditDialog = () => {
  if (!isSaving.value) editingLocation.value = null
}

const updateLocationMaster = async () => {
  const location = editingLocation.value
  if (!location) return
  isSaving.value = true
  try {
    const updated = await itemService.updateLocationMaster(location.id, {
      name: editName.value,
      genre: editGenre.value,
      icon: editIcon.value,
    })
    locations.value = locations.value
      .map((current) => (current.id === updated.id ? updated : current))
      .sort((a, b) => a.name.localeCompare(b.name, 'ja'))
    editingLocation.value = null
    toast.success(`「${updated.name}」を更新しました`)
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '場所を更新できませんでした。')
  } finally {
    isSaving.value = false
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
      <div class="eyebrow"><span /> LOCATIONS</div>
      <div class="page-heading page-heading--split">
        <div>
          <h1>場所を管理する</h1>
          <p>場所を登録し、品目の保管・設置場所を整理できます。</p>
        </div>
        <div class="page-heading__actions">
          <RouterLink class="button button--secondary" to="/items">品目を管理</RouterLink>
        </div>
      </div>

      <div class="location-layout">
        <form class="location-create-card" @submit.prevent="createLocation">
          <h2>新しい場所を登録</h2>
          <p>場所名、ジャンル、一覧で使用するアイコンを設定します。</p>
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
            <label>
              <span>ジャンル</span>
              <select v-model="locationGenre" :disabled="isCreating">
                <option
                  v-for="option in locationGenreOptions"
                  :key="option.value"
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
            </label>
            <fieldset class="icon-picker">
              <legend>アイコン</legend>
              <label v-for="option in locationIconOptions" :key="option.value">
                <input
                  v-model="locationIcon"
                  type="radio"
                  :value="option.value"
                  :disabled="isCreating"
                />
                <span aria-hidden="true">{{ option.symbol }}</span>
                <small>{{ option.label }}</small>
              </label>
            </fieldset>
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
              {{ getLocationIcon(location.icon) }}
            </div>
            <div class="location-card__body">
              <h2>{{ location.name }}</h2>
              <p>
                {{ getLocationGenreLabel(location.genre) }} ・
                {{ locationItemCounts.get(location.id) ?? 0 }} 件の品目に設定中
              </p>
            </div>
            <button
              class="icon-button"
              type="button"
              :aria-label="`${location.name}を編集`"
              @click="openEditDialog(location)"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="m4 20 4.2-1 10.6-10.6-3.2-3.2L5 15.8 4 20Zm9.8-13 3.2 3.2" />
              </svg>
            </button>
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
      v-if="editingLocation"
      class="modal-backdrop"
      role="presentation"
      @click.self="closeEditDialog"
    >
      <form
        class="modal location-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-location-title"
        @submit.prevent="updateLocationMaster"
      >
        <h2 id="edit-location-title">場所を編集する</h2>
        <p>場所名、ジャンル、表示アイコンを変更できます。</p>
        <label class="modal-field">
          <span>場所名</span>
          <input v-model="editName" type="text" maxlength="50" :disabled="isSaving" />
        </label>
        <label class="modal-field">
          <span>ジャンル</span>
          <select v-model="editGenre" :disabled="isSaving">
            <option
              v-for="option in locationGenreOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </label>
        <fieldset class="icon-picker icon-picker--modal">
          <legend>アイコン</legend>
          <label v-for="option in locationIconOptions" :key="option.value">
            <input v-model="editIcon" type="radio" :value="option.value" :disabled="isSaving" />
            <span aria-hidden="true">{{ option.symbol }}</span>
            <small>{{ option.label }}</small>
          </label>
        </fieldset>
        <div class="modal__actions">
          <button
            class="button button--ghost"
            type="button"
            :disabled="isSaving"
            @click="closeEditDialog"
          >
            キャンセル
          </button>
          <button
            class="button button--primary"
            type="submit"
            :disabled="isSaving || !editName.trim()"
          >
            {{ isSaving ? '保存中…' : '変更を保存' }}
          </button>
        </div>
      </form>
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
                {{ getLocationIcon(location.icon) }} {{ location.name }}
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
