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

  it('gives a size only for an id the window shows', () => {
    const shown = { entries: [{ id: 'hf:a' }] } as RadarModel
    expect([v.radarShows('hf:a', shown), v.radarShows('hf:b', shown), v.radarShows(5, shown), v.radarShows('hf:a', undefined)]).toEqual([true, false, false, false])
  })

  it('refuses a report for an id the window does not show, or with values outside the lists', () => {
    const m = { lead: { id: 'hf:a' }, entries: [{ id: 'hf:a' }] } as RadarModel
    expect(v.radarReport({ id: 'other', result: 'runs', runner: 'comfyui' }, m)).toBeUndefined()
    expect(v.radarReport({ id: 'hf:a', result: 'ok', runner: 'comfyui' }, m)).toBeUndefined()
    expect(v.radarReport({ id: 'hf:a', result: 'runs', runner: 'a1111' }, m)).toBeUndefined()
    expect(v.radarReport({ id: 'hf:a', result: 'runs', runner: 'comfyui' }, undefined)).toBeUndefined()
  })

  it('accepts a report without result or runner (live text) and keeps refusing wrong values', () => {
    const m = { lead: { id: 'hf:a' }, entries: [{ id: 'hf:a' }] } as RadarModel
    expect(v.radarReport({ id: 'hf:a' }, m)).toEqual({ id: 'hf:a' })
    expect(v.radarReport({ id: 'hf:a', result: 'runs' }, m)).toEqual({ id: 'hf:a', result: 'runs' })
    expect(v.radarReport({ id: 'hf:a', runner: 'x' }, m)).toBeUndefined()
    expect(v.radarReport({ id: 'hf:a', result: 'runs', runner: 'mflux' }, m)).toEqual({ id: 'hf:a', result: 'runs', runner: 'mflux' })
  })

  it('reports the stage the radar holds now, not the one the window opened with', () => {
    const shown = { lead: { id: 'hf:a' }, entries: [{ id: 'hf:a', stage: 'D', url: 'https://huggingface.co/a' }] } as RadarModel
    const now = [{ id: 'hf:a', stage: 'C', url: 'https://huggingface.co/a' }] as RadarModel['entries']
    expect(v.reportedEntry('hf:a', shown, now)?.stage).toBe('C')
    expect(v.reportedEntry('hf:a', shown, [])?.stage).toBe('D')  // gone from the radar: what the window shows
    expect(v.reportedEntry('hf:b', shown, now)).toBeUndefined()
  })

  it('opens GitHub only with result and runner chosen', () => {
    expect(v.radarReportComplete({ id: 'a' })).toBe(false)
    expect(v.radarReportComplete({ id: 'a', result: 'runs' })).toBe(false)
    expect(v.radarReportComplete({ id: 'a', result: 'runs', runner: 'mflux' })).toBe(true)
  })

  it('builds the report as the handler hands it out: the text always, the GitHub page only with result and runner', () => {
    const shown = { name: 'K', lead: { id: 'hf:a' }, entries: [{ id: 'hf:a', stage: 'D', url: 'https://huggingface.co/a' }] } as RadarModel
    const env = { mac: 'Mac mini M4 16 GB', macos: '26.2', version: '0.11.19' }
    const live = v.radarReportFor({ id: 'hf:a', result: 'runs' }, shown, [], env)!
    expect(live.text).toContain('Runner: [choose]')
    expect(live.text).toContain('Stage: D')
    expect(live.url).toBeUndefined()
    const full = v.radarReportFor({ id: 'hf:a', result: 'fails', runner: 'mflux' }, shown, [{ id: 'hf:a', stage: 'C', url: 'https://huggingface.co/a' }] as RadarModel['entries'], env)!
    expect(full.text).toContain('Stage: C')
    expect(full.text).toContain('VulKara: 0.11.19')
    expect(full.url).toMatch(/^https:\/\/github\.com\/.+\/issues\/new\?title=Radar%3A%20K&body=/)
    expect(v.radarReportFor({ id: 'hf:b', result: 'runs', runner: 'mflux' }, shown, [], env)).toBeUndefined()
    expect(v.radarReportFor({ id: 'hf:a' }, undefined, [], env)).toBeUndefined()
  })

  it('fetches a size only for an id the window shows', async () => {
    const shown = { entries: [{ id: 'hf:a' }] } as RadarModel
    const asked: string[] = []
    const radar = { size: async (id: string) => { asked.push(id); return { bytes: 1, kind: 'repo' as const } } }
    const f = async () => ({ ok: true })
    expect(await v.radarSize('hf:a', shown, radar, f)).toEqual({ bytes: 1, kind: 'repo' })
    expect(await v.radarSize('hf:b', shown, radar, f)).toBeUndefined()
    expect(await v.radarSize('hf:a', undefined, radar, f)).toBeUndefined()
    expect(asked).toEqual(['hf:a'])
  })

  it('drops a bad number and cuts a long note', () => {
    const m = { lead: { id: 'hf:a' }, entries: [{ id: 'hf:a' }] } as RadarModel
    const r = v.radarReport({ id: 'hf:a', result: 'fails', runner: 'mflux', seconds: -3, note: 'x'.repeat(10_000) }, m)!
    expect(r.seconds).toBeUndefined()
    expect(r.note!.length).toBe(300)
    expect(v.radarReport({ id: 'hf:a', result: 'runs', runner: 'mflux', seconds: NaN }, m)!.seconds).toBeUndefined()
    expect(v.radarReport({ id: 'hf:a', result: 'runs', runner: 'mflux', seconds: 12.34, note: '  ' }, m)).toEqual({ id: 'hf:a', result: 'runs', runner: 'mflux', seconds: 12.3 })
  })
})
