// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest'

import router from '@/router'

describe('application navigation', () => {
  beforeEach(() => {
    window.scrollTo = () => undefined
  })

  it('uses the app launcher as the initial page', async () => {
    await router.push('/')
    await router.isReady()
    expect(router.currentRoute.value.name).toBe('apps')
    expect(router.currentRoute.value.meta.theme).toBe('suite')
  })

  it('assigns different themes to item and location masters', async () => {
    await router.push('/items')
    expect(router.currentRoute.value.meta.theme).toBe('items')

    await router.push('/locations')
    expect(router.currentRoute.value.meta.theme).toBe('locations')
  })
})
