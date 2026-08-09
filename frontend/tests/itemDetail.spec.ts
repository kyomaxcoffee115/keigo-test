// @vitest-environment jsdom

import { createApp, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import App from '@/App.vue'
import router from '@/router'

const waitForItems = () => new Promise<void>((resolve) => window.setTimeout(resolve, 500))

describe('item detail', () => {
  let app: ReturnType<typeof createApp> | undefined

  beforeEach(async () => {
    localStorage.clear()
    window.scrollTo = () => undefined
    await router.push('/items')
    await router.isReady()
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
    document.body.innerHTML = ''
  })

  it('shows the complete comment when an item row is clicked', async () => {
    const mountPoint = document.createElement('div')
    document.body.append(mountPoint)
    app = createApp(App)
    app.use(router).mount(mountPoint)
    await nextTick()
    await waitForItems()

    const row = document.querySelector<HTMLElement>('.item-row')
    expect(row).not.toBeNull()
    row?.click()
    await nextTick()

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog?.textContent).toContain('ノートパソコン A-100')
    expect(dialog?.textContent).toContain('第10世代CPU搭載、練習用サンプル')
  })
})
