// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The large view of pictures and videos and the radar's model info: every one is a window of its own, so several can
// be open next to each other; back in the main window they all close (ipc.ts bindWindow). A viewer window gets the
// list it was opened from and may only ask for that list, save or reveal a file, and hand a picture back to the main
// window; a radar window gets its model and may only read its description and hand a check or import back.

import { app, BrowserWindow, nativeTheme, shell, type WebContents } from 'electron'
import { PAGE_URL, PRELOAD } from './pages'
import type { RadarAction, RadarEntry, RadarModel, RadarReportInput, ViewerPayload } from '@shared/api'
import { radarReportText, radarReportUrl } from '@shared/report'
import type { AboutFetch } from './model_radar'
import { attachZoomKeys } from './zoom_keys'

type Payload = { kind: 'viewer'; data: ViewerPayload } | { kind: 'radar'; data: RadarModel }
interface Look { route: string; width: number; height: number; minWidth: number; minHeight: number }
const payloads = new Map<number, Payload>()  // by the id of the window's page
const windows = new Set<BrowserWindow>()
const kindOf = (sender: WebContents): Payload['kind'] | undefined => payloads.get(sender.id)?.kind
export const isViewer = (sender: WebContents): boolean => kindOf(sender) === 'viewer'
export const isRadarInfo = (sender: WebContents): boolean => kindOf(sender) === 'radar'
// each kind of window gets only its own payload
export const viewerPayload = (sender: WebContents): ViewerPayload | undefined => { const p = payloads.get(sender.id); return p?.kind === 'viewer' ? p.data : undefined }
export const radarInfoPayload = (sender: WebContents): RadarModel | undefined => { const p = payloads.get(sender.id); return p?.kind === 'radar' ? p.data : undefined }

/** What a radar window may hand back: only a check or an import of one entry the window shows, nothing else. */
export function radarAction(a: unknown, shown: RadarModel | undefined): RadarAction | undefined {
  const { type, id } = (a ?? {}) as Partial<RadarAction>
  const ok = (type === 'check' || type === 'import') && typeof id === 'string' && !!id && !!shown?.entries?.some((e) => e.id === id)
  return ok ? { type, id } : undefined
}

/** Does the radar window show an entry with this id? (the size is fetched only for those) */
export const radarShows = (id: unknown, shown: RadarModel | undefined): id is string => typeof id === 'string' && !!shown?.entries?.some((e) => e.id === id)

/** The entry a report names: as the radar holds it now (a check while the window is open changes its stage), else as
 *  the window shows it; only an entry the window shows. */
export function reportedEntry(id: string, shown: RadarModel, stored: RadarEntry[]): RadarEntry | undefined {
  const e = shown.entries.find((x) => x.id === id)
  return e && (stored.find((x) => x.id === id) ?? e)
}

const NOTE_MAX = 300

/** A "runs / does not run" report: an entry the window shows, result and runner from the lists, a sane number, a short note.
 *  Result and runner may be missing (the live text); the caller opens GitHub only with both. */
export function radarReport(a: unknown, shown: RadarModel | undefined): RadarReportInput | undefined {
  const { id, result, runner, seconds, note } = (a ?? {}) as Partial<Record<keyof RadarReportInput, unknown>>
  if (typeof id !== 'string' || !shown?.entries?.some((e) => e.id === id)) return undefined
  if (result !== undefined && result !== 'runs' && result !== 'fails') return undefined
  if (runner !== undefined && runner !== 'vulkara' && runner !== 'comfyui' && runner !== 'mflux') return undefined
  const out: RadarReportInput = { id, ...(result ? { result } : {}), ...(runner ? { runner } : {}) }
  if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0) out.seconds = Math.round(seconds * 10) / 10
  const n = typeof note === 'string' ? note.trim().slice(0, NOTE_MAX).trim() : ''
  if (n) out.note = n
  return out
}

/** GitHub opens only for a report with both result and runner chosen. */
export const radarReportComplete = (r: RadarReportInput): boolean => !!r.result && !!r.runner

/** What radar:report hands out: the text main builds (live while the form is filled in) and, with result and runner
 *  chosen, the GitHub page to open; nothing for an entry the window does not show. */
export function radarReportFor(a: unknown, shown: RadarModel | undefined, stored: RadarEntry[], env: { mac: string; macos: string; version: string }): { text: string; url?: string } | undefined {
  const r = radarReport(a, shown)
  const entry = r && shown && reportedEntry(r.id, shown, stored)
  if (!r || !shown || !entry) return undefined
  const text = radarReportText({ ...r, model: shown.name, url: entry.url, stage: entry.stage, ...env })
  return radarReportComplete(r) ? { text, url: radarReportUrl(text, shown.name) } : { text }
}

/** What radar:size hands out: the size only of an entry the window shows. */
export const radarSize = <T>(id: unknown, shown: RadarModel | undefined, radar: { size: (id: string, fetch: AboutFetch) => Promise<T> }, fetch: AboutFetch): Promise<T> | undefined =>
  radarShows(id, shown) ? radar.size(id, fetch) : undefined

/** Tells the open radar info windows (a check changed the stored entries). */
export function sendToRadarInfo(channel: string, ...args: unknown[]): void {
  for (const w of windows) if (!w.isDestroyed() && kindOf(w.webContents) === 'radar') w.webContents.send(channel, ...args)
}

function openWindow(payload: Payload, look: Look, opener?: BrowserWindow): void {
  const offset = (windows.size % 6) * 28
  // over an app in full screen a new window would take a full screen space of its own (without a title bar to
  // close it): it opens as a window over the app instead, in the same space
  const overFullScreen = !!opener && !opener.isDestroyed() && opener.isFullScreen()
  const win = new BrowserWindow({
    width: look.width, height: look.height, minWidth: look.minWidth, minHeight: look.minHeight,
    ...(overFullScreen ? { parent: opener, fullscreenable: false } : {}),
    show: false,
    title: 'VulKara',
    titleBarStyle: 'hiddenInset',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0e0f12' : '#e9e7e2',
    webPreferences: { preload: PRELOAD, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
  })
  if (offset) {
    const [x, y] = win.getPosition()
    win.setPosition(x + offset, y + offset)
  }
  attachZoomKeys(win.webContents)
  const id = win.webContents.id
  payloads.set(id, payload)
  windows.add(win)
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => {
    payloads.delete(id)
    windows.delete(win)
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  void win.loadURL(PAGE_URL + '#/' + look.route)
}

export const openViewer = (payload: ViewerPayload, opener?: BrowserWindow): void =>
  openWindow({ kind: 'viewer', data: payload }, { route: 'viewer', width: 1180, height: 820, minWidth: 640, minHeight: 420 }, opener)
export const openRadarInfo = (model: RadarModel, opener?: BrowserWindow): void =>
  openWindow({ kind: 'radar', data: model }, { route: 'radar-info', width: 760, height: 720, minWidth: 560, minHeight: 420 }, opener)

export function closeViewers(): void {
  for (const win of [...windows]) win.close()
}
