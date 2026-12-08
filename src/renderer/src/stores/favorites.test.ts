// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { readdirSync, readFileSync } from 'node:fs'
import { useFavoritesStore } from './favorites'

describe('errors of the favorites heart', () => {
  const alert = vi.fn()
  const favorite = vi.fn()
  beforeEach(() => {
    setActivePinia(createPinia())
    alert.mockClear()
    favorite.mockReset()
    vi.stubGlobal('alert', alert)
    vi.stubGlobal('window', { alert, vk: { history: { favorite, favorites: async () => [] } } })
  })

  it('a failing mark leaves the cleaned text in error and no alert', async () => {
    favorite.mockRejectedValueOnce(new Error("Error invoking remote method 'history:favorite': Error: disk full"))
    const f = useFavoritesStore()
    await f.toggle('j1', '/a.png')
    expect(f.error).toBe('disk full')
    expect(alert).not.toHaveBeenCalled()
  })

  it('the next successful mark clears the error', async () => {
    favorite.mockRejectedValueOnce(new Error('disk full')).mockResolvedValueOnce(undefined)
    const f = useFavoritesStore()
    await f.toggle('j1', '/a.png')
    await f.toggle('j1', '/a.png')
    expect(f.error).toBe('')
  })
})

describe('no browser dialogs in the renderer', () => {
  it('no alert( outside the tests', () => {
    const root = 'src/renderer/src'
    const hits = (readdirSync(root, { recursive: true }) as string[])
      .filter((f) => /\.(ts|vue)$/.test(f) && !f.endsWith('.test.ts'))
      .filter((f) => /(^|[^\w.])alert\(/.test(readFileSync(`${root}/${f}`, 'utf8')))
    expect(hits).toEqual([])
  })
})
