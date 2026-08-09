<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { useToast } from '@/composables/useToast'
import { getLocationIcon } from '@/features/locations/presentation'
import {
  type ItemFormErrors,
  type ItemFormValues,
  validateItemForm,
} from '@/features/items/validation'
import { itemService } from '@/services/itemService'
import type { Location } from '@/types/item'

const toast = useToast()

const form = reactive<ItemFormValues>({
  name: '',
  price: '',
  comment: '',
})
const errors = reactive<ItemFormErrors>({})
const submitError = ref('')
const isSubmitting = ref(false)
const locations = ref<Location[]>([])
const selectedLocationId = ref('')
const nameLength = computed(() => form.name.length)
const commentLength = computed(() => form.comment.length)

const clearErrors = () => {
  errors.name = undefined
  errors.price = undefined
  errors.comment = undefined
  submitError.value = ''
}

const validateField = (field: keyof ItemFormValues) => {
  const validationErrors = validateItemForm(form)
  errors[field] = validationErrors[field]
}

const focusFirstInvalidField = (validationErrors: ItemFormErrors) => {
  const field = (['name', 'price', 'comment'] as const).find((key) => validationErrors[key])
  if (field) document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${field}`)?.focus()
}

const submit = async () => {
  clearErrors()
  const validationErrors = validateItemForm(form)
  Object.assign(errors, validationErrors)

  if (Object.keys(validationErrors).length > 0) {
    focusFirstInvalidField(validationErrors)
    return
  }

  isSubmitting.value = true

  try {
    const item = await itemService.createItem({
      name: form.name.trim(),
      price: Number(form.price),
      comment: form.comment.trim(),
      locationId: selectedLocationId.value === '' ? null : Number(selectedLocationId.value),
    })
    toast.success(`「${item.name}」を登録しました`)
    form.name = ''
    form.price = ''
    form.comment = ''
    document.querySelector<HTMLInputElement>('#name')?.focus()
  } catch (error) {
    submitError.value = error instanceof Error ? error.message : '品目を登録できませんでした。'
    toast.error('登録に失敗しました')
  } finally {
    isSubmitting.value = false
  }
}

onMounted(async () => {
  try {
    locations.value = await itemService.getLocations()
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '場所一覧を取得できませんでした。')
  }
})
</script>

<template>
  <section class="page-section page-section--form">
    <div class="content-width content-width--form">
      <RouterLink class="back-link" to="/items">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m14 6-6 6 6 6" /></svg>
        品目一覧へ戻る
      </RouterLink>

      <div class="form-layout">
        <div class="form-intro">
          <div class="eyebrow"><span /> NEW ITEM</div>
          <h1>品目を登録する</h1>
          <p>登録後もこの画面に留まるため、続けて複数の品目を登録できます。</p>
          <div class="form-intro__note">
            <span aria-hidden="true">i</span>
            <p><strong>入力について</strong><br />「必須」の付いた項目は入力が必要です。</p>
          </div>
        </div>

        <form class="item-form" novalidate @submit.prevent="submit">
          <div v-if="submitError" class="form-alert" role="alert">
            <strong>登録できませんでした</strong>
            <span>{{ submitError }}</span>
          </div>

          <div class="field-group" :class="{ 'has-error': errors.name }">
            <div class="field-label-row">
              <label for="name">品目名 <span class="required-badge">必須</span></label>
              <span class="character-count" :class="{ 'is-over': nameLength > 100 }">
                {{ nameLength }} / 100
              </span>
            </div>
            <input
              id="name"
              v-model="form.name"
              name="name"
              type="text"
              autocomplete="off"
              maxlength="101"
              placeholder="例：ワイヤレスマウス WM-01"
              :aria-invalid="Boolean(errors.name)"
              :aria-describedby="errors.name ? 'name-error' : 'name-help'"
              @blur="validateField('name')"
              @input="errors.name && validateField('name')"
            />
            <p v-if="errors.name" id="name-error" class="field-error">
              {{ errors.name }}
            </p>
            <p v-else id="name-help" class="field-help">品目を識別できる名称を入力してください。</p>
          </div>

          <div class="field-group" :class="{ 'has-error': errors.price }">
            <div class="field-label-row">
              <label for="price">金額 <span class="required-badge">必須</span></label>
            </div>
            <div class="price-input">
              <span aria-hidden="true">¥</span>
              <input
                id="price"
                v-model="form.price"
                name="price"
                type="number"
                inputmode="numeric"
                min="0"
                step="1"
                placeholder="0"
                :aria-invalid="Boolean(errors.price)"
                :aria-describedby="errors.price ? 'price-error' : 'price-help'"
                @blur="validateField('price')"
                @input="errors.price && validateField('price')"
              />
              <span class="price-input__unit">円</span>
            </div>
            <p v-if="errors.price" id="price-error" class="field-error">
              {{ errors.price }}
            </p>
            <p v-else id="price-help" class="field-help">0以上の整数で入力してください。</p>
          </div>

          <div class="field-group" :class="{ 'has-error': errors.comment }">
            <div class="field-label-row">
              <label for="comment">コメント <span class="optional-badge">任意</span></label>
              <span class="character-count" :class="{ 'is-over': commentLength > 500 }">
                {{ commentLength }} / 500
              </span>
            </div>
            <textarea
              id="comment"
              v-model="form.comment"
              name="comment"
              rows="5"
              maxlength="501"
              placeholder="品目についての備考や説明を入力してください"
              :aria-invalid="Boolean(errors.comment)"
              :aria-describedby="errors.comment ? 'comment-error' : 'comment-help'"
              @blur="validateField('comment')"
              @input="errors.comment && validateField('comment')"
            />
            <p v-if="errors.comment" id="comment-error" class="field-error">
              {{ errors.comment }}
            </p>
            <p v-else id="comment-help" class="field-help">改行を含めて500文字まで入力できます。</p>
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <label for="location">場所 <span class="optional-badge">任意</span></label>
              <RouterLink class="inline-link" to="/locations">場所を管理</RouterLink>
            </div>
            <select id="location" v-model="selectedLocationId" class="form-select" name="location">
              <option value="">未設定</option>
              <option v-for="location in locations" :key="location.id" :value="String(location.id)">
                {{ getLocationIcon(location.icon) }} {{ location.name }}
              </option>
            </select>
            <p class="field-help">場所は登録後にも品目一覧から変更できます。</p>
          </div>

          <div class="form-actions">
            <RouterLink class="button button--ghost" to="/items"> キャンセル </RouterLink>
            <button class="button button--primary" type="submit" :disabled="isSubmitting">
              <span v-if="isSubmitting" class="button-spinner" aria-hidden="true" />
              <svg v-else aria-hidden="true" viewBox="0 0 24 24">
                <path d="M5 12.5 9.2 17 19 7" />
              </svg>
              {{ isSubmitting ? '登録しています…' : '登録して続ける' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>
