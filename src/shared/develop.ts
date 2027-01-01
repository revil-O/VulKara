// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt

// The photos the Develop page takes: camera RAW and HEIC (JPEG/PNG go straight to Restore/Enhance).
export const DEVELOP_EXT = ['dng', 'nef', 'nrw', 'cr2', 'cr3', 'arw', 'srf', 'sr2', 'raf', 'rw2', 'orf', 'pef', 'srw', '3fr', 'iiq', 'erf', 'mos', 'x3f', 'heic', 'heif']
export const DEVELOP_PHOTO = new RegExp(`\\.(${DEVELOP_EXT.join('|')})$`, 'i')

// undefined on an optional field means: the camera default of that photo
export type Crop = { x: number; y: number; w: number; h: number }

export interface DevelopSettings {
  format: 1
  exposure: number
  temperature?: number
  tint?: number
  contrast: number
  highlights: number
  shadows: number
  vibrance: number
  saturation: number
  noiseLuminance?: number
  noiseColor?: number
  sharpness?: number
  detail?: number
  moire?: number
  lensCorrection?: boolean
  highlightRecovery?: boolean
  crop?: Crop
  rotate: 0 | 90 | 180 | 270
  straighten: number
  preset?: string
}

export const DEFAULT_SETTINGS: DevelopSettings = {
  format: 1,
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  vibrance: 0,
  saturation: 0,
  rotate: 0,
  straighten: 0,
}

/** The visible part (shares of the shown picture) as a crop of the upright photo, for a sharper picture of just that part. */
export function detailCrop(crop: Crop | undefined, v: Crop): Crop {
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 }
  const x = c.x + v.x * c.w
  const y = c.y + v.y * c.h
  // rounding can put the far edge a hair past 1, and cleanSettings drops such a crop (the whole picture would show)
  return { x, y, w: Math.min(v.w * c.w, 1 - x), h: Math.min(v.h * c.h, 1 - y) }
}

/** The longest side of a detail picture: a whole number from 256 to 4096. */
export function detailSide(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 256 || raw > 4096) throw new Error('develop:detail: maxSide must be a whole number from 256 to 4096')
  return raw
}

// Geometry belongs to one photo, so it only travels when asked.
export function applyTo(src: DevelopSettings, dst: DevelopSettings, withGeometry: boolean): DevelopSettings {
  const out = { ...src }
  if (!withGeometry) {
    out.crop = dst.crop
    out.rotate = dst.rotate
    out.straighten = dst.straighten
  }
  return out
}

const num = (v: unknown, lo: number, hi: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined

// Settings come from the page and from files on disk: take only known fields, inside their limits.
export function cleanSettings(raw: unknown): DevelopSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out: DevelopSettings = { ...DEFAULT_SETTINGS }
  const required: [keyof DevelopSettings, number, number][] = [
    ['exposure', -5, 5], ['contrast', -1, 1], ['highlights', -1, 1], ['shadows', -1, 1],
    ['vibrance', -1, 1], ['saturation', -1, 1], ['straighten', -45, 45],
  ]
  for (const [k, lo, hi] of required) (out as unknown as Record<string, number>)[k] = num(r[k], lo, hi) ?? 0
  const optional: [keyof DevelopSettings, number, number][] = [
    ['temperature', 2000, 50000], ['tint', -150, 150], ['noiseLuminance', 0, 1], ['noiseColor', 0, 1],
    ['sharpness', 0, 1], ['detail', 0, 1], ['moire', 0, 1],
  ]
  for (const [k, lo, hi] of optional) {
    const v = num(r[k], lo, hi)
    if (v !== undefined) (out as unknown as Record<string, number>)[k] = v
  }
  if (typeof r.lensCorrection === 'boolean') out.lensCorrection = r.lensCorrection
  if (typeof r.highlightRecovery === 'boolean') out.highlightRecovery = r.highlightRecovery
  if (r.rotate === 90 || r.rotate === 180 || r.rotate === 270) out.rotate = r.rotate
  if (typeof r.preset === 'string') out.preset = r.preset.slice(0, 100)
  const c = r.crop as Record<string, unknown> | undefined
  if (c && typeof c === 'object') {
    const { x, y, w, h } = c
    if ([x, y, w, h].every((n) => typeof n === 'number' && Number.isFinite(n))) {
      const [cx, cy, cw, ch] = [x, y, w, h] as number[]
      if (cx >= 0 && cy >= 0 && cw > 0 && ch > 0 && cx + cw <= 1 && cy + ch <= 1) out.crop = { x: cx, y: cy, w: cw, h: ch }
    }
  }
  return out
}
