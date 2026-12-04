// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it, vi } from 'vitest'
import type { RadarModel, ViewerPayload } from '@shared/api'

let nextId = 1
vi.mock('electron', () => ({
  app: { isPackaged: true },
  nativeTheme: { shouldUseDarkColors: true },
  shell: { openExternal: vi.fn() },
  BrowserWindow: class {
    webContents = { id: nextId++, setWindowOpenHandler: vi.fn(), on: vi.fn() }
    once = vi.fn()
    on = vi.fn()
    getPosition = (): number[] => [0, 0]
    setPosition = vi.fn()
    loadURL = vi.fn(async () => undefined)
  },
}))
vi.mock('./pages', () => ({ PAGE_URL: 'app://x/', PRELOAD: 'p.js' }))

const v = await import('./viewer')
const sender = (id: number) => ({ id }) as never
const model = { key: 'k', name: 'K' } as RadarModel
const picture = { items: [], index: 0 } as ViewerPayload

describe('secondary windows', () => {
  it('gives a radar window its model and a viewer window its list, never the other', () => {
    v.openViewer(picture)
    v.openRadarInfo(model)
    expect(v.viewerPayload(sender(1))).toBe(picture)
    expect(v.radarInfoPayload(sender(1))).toBeUndefined()
    expect(v.radarInfoPayload(sender(2))).toBe(model)
    expect(v.viewerPayload(sender(2))).toBeUndefined()
    expect([v.isViewer(sender(1)), v.isViewer(sender(2)), v.isRadarInfo(sender(1)), v.isRadarInfo(sender(2)), v.isRadarInfo(sender(9))])
      .toEqual([true, false, false, true, false])
  })

  it('takes a radar action only as check or import of an entry the window shows', () => {
    const shown = { entries: [{ id: 'hf:a' }] } as RadarModel
    expect(v.radarAction({ type: 'check', id: 'hf:a' }, shown)).toEqual({ type: 'check', id: 'hf:a' })
    expect(v.radarAction({ type: 'import', id: 'hf:a', extra: 1 }, shown)).toEqual({ type: 'import', id: 'hf:a' })
    for (const bad of [{ type: 'remove', id: 'hf:a' }, { type: 'check' }, { type: 'check', id: 5 }, { type: 'check', id: '' }, null, 'check',
      { type: 'check', id: 'hf:other' }]) {
      expect(v.radarAction(bad, shown)).toBeUndefined()
    }
    expect(v.radarAction({ type: 'check', id: 'hf:a' }, undefined)).toBeUndefined()
  })
})
