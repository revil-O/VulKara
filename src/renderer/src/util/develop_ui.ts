// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The Develop page without the page: which controls a photo gets, how their values read, and the crop frame's
// arithmetic (all in parts of the picture's width and height, y from the top, as the helper crops).
import type { DevelopSettings } from '@shared/develop'
import type { Handoff } from '../stores/handoff'

/** what a photo offers (the helper's info().can) */
export interface Can {
  noise: boolean
  sharpness: boolean
  detail: boolean
  moire: boolean
  lensCorrection: boolean
  highlightRecovery: boolean
  localToneMap: boolean
}

export type Group = 'light' | 'colour' | 'detail' | 'lens'
type NumberKey = 'exposure' | 'temperature' | 'tint' | 'contrast' | 'highlights' | 'shadows' | 'vibrance' | 'saturation'
  | 'noiseLuminance' | 'noiseColor' | 'sharpness' | 'detail' | 'moire'
export type Control =
  | { kind: 'slider'; key: NumberKey; group: Group; min: number; max: number; step: number; need?: keyof Can }
  | { kind: 'toggle'; key: 'lensCorrection' | 'highlightRecovery'; group: Group; need: keyof Can }

const slider = (key: NumberKey, group: Group, min: number, max: number, step: number, need?: keyof Can): Control =>
  ({ kind: 'slider', key, group, min, max, step, need })

// ranges inside cleanSettings' limits; temperature stops at 12000 K, past that no daylight photo needs it
const CONTROLS: Control[] = [
  slider('exposure', 'light', -5, 5, 0.05),
  slider('contrast', 'light', -1, 1, 0.01),
  slider('highlights', 'light', -1, 1, 0.01),
  slider('shadows', 'light', -1, 1, 0.01),
  { kind: 'toggle', key: 'highlightRecovery', group: 'light', need: 'highlightRecovery' },
  slider('temperature', 'colour', 2000, 12000, 50),
  slider('tint', 'colour', -150, 150, 1),
  slider('vibrance', 'colour', -1, 1, 0.01),
  slider('saturation', 'colour', -1, 1, 0.01),
  slider('noiseLuminance', 'detail', 0, 1, 0.01, 'noise'),
  slider('noiseColor', 'detail', 0, 1, 0.01, 'noise'),
  slider('sharpness', 'detail', 0, 1, 0.01, 'sharpness'),
  slider('detail', 'detail', 0, 1, 0.01, 'detail'),
  slider('moire', 'detail', 0, 1, 0.01, 'moire'),
  { kind: 'toggle', key: 'lensCorrection', group: 'lens', need: 'lensCorrection' },
]

/**
 * The controls of a photo: one that needs something the photo does not offer is left out. A slider of that kind also
 * needs a starting value from the photo (a HEIC has luminance noise reduction, but no colour noise reduction).
 */
export function controlsFor(can: Can, defaults: Record<string, unknown>): Control[] {
  return CONTROLS.filter((c) => !c.need || (can[c.need] && (c.kind === 'toggle' || defaults[c.key] !== undefined)))
}

/** A slider's value as shown: exposure in EV, temperature in K, the rest from -100 to 100 (or 0 to 100). */
export function shown(key: NumberKey, v: number, num: (value: number, digits: number) => string): string {
  const sign = v > 0 && !['temperature', 'noiseLuminance', 'noiseColor', 'sharpness', 'detail', 'moire'].includes(key) ? '+' : ''
  if (key === 'exposure') return `${sign}${num(v, 2)} EV`
  if (key === 'temperature') return `${num(v, 0)} K`
  if (key === 'tint') return `${sign}${num(v, 0)}`
  return `${sign}${num(Math.round(v * 100), 0)}`
}

export type Crop = NonNullable<DevelopSettings['crop']>
export const FULL: Crop = { x: 0, y: 0, w: 1, h: 1 }
export const RATIOS = ['free', '1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16'] as const
export type Ratio = (typeof RATIOS)[number]

/** A ratio as a shape in parts of the picture (w / h of the frame in parts); undefined for a free frame. */
export function partsRatio(ratio: Ratio, w: number, h: number): number | undefined {
  if (ratio === 'free' || !w || !h) return undefined
  const [a, b] = ratio.split(':').map(Number)
  return a / b / (w / h)
}

/** The largest frame of a ratio in the middle of a w × h picture. */
export function cropForRatio(ratio: Ratio, w: number, h: number): Crop {
  const r = partsRatio(ratio, w, h)
  if (r === undefined) return { ...FULL }
  const cw = Math.min(1, r), ch = Math.min(1, 1 / r)
  return { x: (1 - cw) / 2, y: (1 - ch) / 2, w: cw, h: ch }
}

const MIN = 0.05
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** A pointer way in pixels as shares of the picture's shown box; under a zoom scale the box is the scaled size, so the share holds. */
export function dragShares(px: number, py: number, box: { width: number; height: number }): { dx: number; dy: number } | undefined {
  return box.width && box.height ? { dx: px / box.width, dy: py / box.height } : undefined
}

/**
 * The frame dragged by (dx, dy) in parts of the picture: 'move' shifts it, a corner resizes it with the opposite
 * corner held. ratio (partsRatio) keeps its shape; the frame never leaves the picture.
 */
export function dragCrop(c: Crop, handle: 'move' | 'nw' | 'ne' | 'sw' | 'se', dx: number, dy: number, ratio?: number): Crop {
  if (handle === 'move') return { ...c, x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h) }
  const west = handle.includes('w'), north = handle.includes('n')
  const fx = west ? c.x + c.w : c.x, fy = north ? c.y + c.h : c.y
  const maxW = west ? fx : 1 - fx, maxH = north ? fy : 1 - fy
  let w = clamp(west ? fx - (c.x + dx) : c.x + c.w + dx - fx, MIN, maxW)
  let h = clamp(north ? fy - (c.y + dy) : c.y + c.h + dy - fy, MIN, maxH)
  if (ratio) {
    h = w / ratio
    if (h > maxH) {
      h = maxH
      w = h * ratio
    }
  }
  return { x: west ? fx - w : fx, y: north ? fy - h : fy, w, h }
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Arrow keys nudge the frame by 1 % of the picture (0.2 % with Alt); Shift resizes it instead of moving it. */
export function nudgeCrop(c: Crop, key: string, mods: { shift: boolean; alt: boolean }, ratio: number | null): Crop | null {
  const dir = ARROWS[key]
  if (!dir) return null
  const step = mods.alt ? 0.002 : 0.01
  // a fixed ratio takes the width from dx only, so ↑/↓ turn into the matching width step
  const dx = dir[0] * step || (mods.shift && ratio ? dir[1] * step * ratio : 0)
  return dragCrop(c, mods.shift ? 'se' : 'move', dx, dir[1] * step, ratio ?? undefined)
}

/** What a key does in the list of pictures: select, remove or toggle the picture at index; null = not ours (also with ⌘ ⌃ ⌥, or a repeating remove key). offList: focus is not on the list. */
export function listKey(key: string, mods: { meta: boolean; ctrl: boolean; alt: boolean; repeat: boolean }, index: number, count: number, offList: boolean): { select?: number; remove?: number; toggle?: number } | null {
  if (offList || count < 1 || mods.meta || mods.ctrl || mods.alt) return null
  if (key === 'ArrowUp') return { select: Math.max(0, index - 1) }
  if (key === 'ArrowDown') return { select: Math.min(count - 1, index + 1) }
  if (key === 'Home') return { select: 0 }
  if (key === 'End') return { select: count - 1 }
  if (key === 'Delete' || key === 'Backspace') return mods.repeat ? null : { remove: index }
  if (key === ' ') return { toggle: index }
  return null
}

/** The row the list keys act on: the focused select button's (id develop-photo-<i>), else the open one. */
export const listRow = (focusId: string | undefined, chosen: number): number => {
  const m = /^develop-photo-(\d+)$/.exec(focusId ?? '')
  return m ? Number(m[1]) : chosen
}

/** The list keys count on the page body and on a photo's select button; checkbox and delete button keep their own keys. */
export const listFocusable = (onBody: boolean, onPick: boolean): boolean => onBody || onPick

/** The row to focus after row i was removed from count rows: the next one (now at i), the last one falls back to the previous; null = list empty. */
export const rowAfterRemove = (i: number, count: number): number | null => (count > 1 ? Math.min(i, count - 2) : null)

/** aria-labelledby of a row's checkbox or delete button: its own label first, then the file name. */
export const rowLabel = (own: 'mark' | 'remove', i: number): string => `develop-${own}-${i} develop-file-${i}`

/** A note as a key; the template translates it. */
export type DevelopNote = { key: string; args?: Record<string, string | number> }

const fileName = (p: string): string => p.split(/[\\/]/).pop() ?? p

/** Export results sorted: saved files, failures by file name, left = names of the photos a stop left without a result (of paths, the photos sent); askFirst when going on would leave some out. */
export function exportSummary(results: { path: string; out?: string; error?: string }[], paths = results.map((r) => r.path)): { saved: string[]; failed: { name: string; error: string }[]; left: string[]; canGoOn: boolean; askFirst: boolean } {
  const saved = results.filter((r) => !r.error && r.out).map((r) => r.out as string)
  const failed = results.filter((r) => r.error).map((r) => ({ name: fileName(r.path), error: r.error as string }))
  const done = new Set(results.map((r) => r.path))
  const left = paths.filter((p) => !done.has(p)).map(fileName)
  return { saved, failed, left, canGoOn: saved.length > 0, askFirst: saved.length > 0 && (failed.length > 0 || left.length > 0) }
}

/** The last export's result after a photo is removed: an emptied list drops it, so Undo brings back the photo, never the old result. */
export const keptExport = <T>(result: T, photosLeft: number): T | null => (photosLeft ? result : null)

/** Old preview files nothing shows any more (list pictures, the open picture, "Before"). */
export function leftOver(old: (string | undefined)[], photos: { thumbFile?: string }[], previewFile: string, beforeFile: string): string[] {
  const keep = new Set([...photos.map((p) => p.thumbFile), previewFile, beforeFile])
  return old.filter((f): f is string => !!f && !keep.has(f))
}

/** A frame that covers (nearly) the whole picture is no crop at all. */
export const isFull = (c: Crop | undefined): boolean => !c || (c.x < 1e-3 && c.y < 1e-3 && c.w > 0.999 && c.h > 0.999)

/** What the Develop page hands on: Restore also exports its results, Enhance keeps them in the history. */
export const handoffFor = (page: 'restore' | 'enhance', batch: string[]): Handoff =>
  page === 'restore' ? { batch, exportBatch: true } : { batch }
