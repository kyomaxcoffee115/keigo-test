// @vitest-environment jsdom

import { createApp, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import App from '@/App.vue'
import router from '@/router'
import { itemService } from '@/services/itemService'

const waitForRegistration = () => new Promise<void>((resolve) => window.setTimeout(resolve, 500))

describe('register flow', () => {
  beforeEach(async () => {
    localStorage.clear()
    window.scrollTo = () => undefined
    await router.push('/register')
    await router.isReady()
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('registers a valid item, clears the form, and stays on the registration page', async () => {
    const mountPoint = document.createElement('div')
    document.body.append(mountPoint)
    createApp(App).use(router).mount(mountPoint)
    await nextTick()

    const nameInput = document.querySelector<HTMLInputElement>('#name')
    const priceInput = document.querySelector<HTMLInputElement>('#price')
    const form = document.querySelector<HTMLFormElement>('form.item-form')
    expect(nameInput).not.toBeNull()
    expect(priceInput).not.toBeNull()
    expect(form).not.toBeNull()
    if (!nameInput || !priceInput || !form) return

    nameInput.value = '登録動作テスト'
    nameInput.dispatchEvent(new Event('input'))
    priceInput.value = '1234'
    priceInput.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit', { cancelable: true }))

    await waitForRegistration()

    expect(router.currentRoute.value.name).toBe('register')
    expect(nameInput.value).toBe('')
    expect(priceInput.value).toBe('')
    expect((await itemService.getItems()).some((item) => item.name === '登録動作テスト')).toBe(true)
  })
})
