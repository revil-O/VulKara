// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useImportsStore } from './imports'
import { locale } from '../i18n'

describe('imports store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('fetches the list again when the app language changes, so titles are in the new language', async () => {
    let title = 'M (imported again)'
    vi.stubGlobal('window', { vk: { imports: { list: async () => [{ id: '1', title, request: { source: 'hf', ref: 'o/m' }, state: 'done', stage: '', percent: 100 }], onChange: () => () => {} }, assets: { onChange: () => () => {} } } })
    const store = useImportsStore()
    await store.start()
    expect(store.jobs[0].title).toBe('M (imported again)')
    title = 'M (erneut importiert)'
    locale.value = 'de'
    await nextTick()
    await nextTick()
    expect(store.jobs[0].title).toBe('M (erneut importiert)')
    locale.value = 'en'
    await nextTick()
    vi.unstubAllGlobals()
  })
})
