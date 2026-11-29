// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { controlsFor, cropForRatio, dragCrop, shown, type Can } from './develop_ui'

const none: Can = { noise: false, sharpness: false, detail: false, moire: false, lensCorrection: false, highlightRecovery: false, localToneMap: false }
const all: Can = { noise: true, sharpness: true, detail: true, moire: true, lensCorrection: true, highlightRecovery: true, localToneMap: true }
const rawDefaults = { temperature: 5200, tint: 3, noiseLuminance: 0.3, noiseColor: 0.5, sharpness: 0.4, detail: 0.2, moire: 0, lensCorrection: true, highlightRecovery: false }
const keys = (can: Can, defaults: Record<string, unknown> = rawDefaults): string[] => controlsFor(can, defaults).map((c) => c.key)
const fixed = (v: number, d: number): string => v.toFixed(d)

describe('the controls of the Develop page', () => {
  it('leave out noise, sharpness, lens correction and highlight recovery when the photo does not offer them', () => {
    const k = keys(none)
    for (const off of ['noiseLuminance', 'noiseColor', 'sharpness', 'detail', 'moire', 'lensCorrection', 'highlightRecovery']) expect(k).not.toContain(off)
    for (const on of ['exposure', 'contrast', 'highlights', 'shadows', 'temperature', 'tint', 'vibrance', 'saturation']) expect(k).toContain(on)
  })

  it('show everything a RAW photo offers', () => {
    expect(keys(all)).toEqual(expect.arrayContaining(['noiseLuminance', 'noiseColor', 'sharpness', 'detail', 'moire', 'lensCorrection', 'highlightRecovery']))
  })

  it('show a noise slider only when the photo has a value for it (HEIC: luminance only)', () => {
    const k = keys({ ...none, noise: true, sharpness: true }, { temperature: 6500, tint: 0, noiseLuminance: 0, sharpness: 0 })
    expect(k).toContain('noiseLuminance')
    expect(k).not.toContain('noiseColor')
    expect(k).toContain('sharpness')
  })

  it('show values the way people read them', () => {
    expect(shown('exposure', 0.5, fixed)).toBe('+0.50 EV')
    expect(shown('exposure', -1, fixed)).toBe('-1.00 EV')
    expect(shown('temperature', 5200, fixed)).toBe('5200 K')
    expect(shown('contrast', 0.25, fixed)).toBe('+25')
    expect(shown('sharpness', 0.4, fixed)).toBe('40')
    expect(shown('tint', 0, fixed)).toBe('0')
  })
})

describe('the crop frame', () => {
  it('is the largest frame of a ratio in the middle of the picture', () => {
    // 6000 × 4000 is 3:2 already: the whole picture
    expect(cropForRatio('3:2', 6000, 4000)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    const sq = cropForRatio('1:1', 6000, 4000)
    expect(sq.w).toBeCloseTo(4000 / 6000)
    expect(sq.h).toBe(1)
    expect(sq.x).toBeCloseTo((1 - 4000 / 6000) / 2)
    const wide = cropForRatio('16:9', 4000, 4000)
    expect(wide.w).toBe(1)
    expect(wide.h).toBeCloseTo(9 / 16)
    expect(wide.y).toBeCloseTo((1 - 9 / 16) / 2)
    expect(cropForRatio('free', 6000, 4000)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })

  it('moves inside the picture and resizes from a corner, keeping the ratio when asked', () => {
    const c = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 }
    expect(dragCrop(c, 'move', 0.9, -0.9)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 })
    const free = dragCrop(c, 'se', 0.1, -0.2)
    expect(free.x).toBe(0.2)
    expect(free.w).toBeCloseTo(0.6)
    expect(free.h).toBeCloseTo(0.3)
    // ratio 1:1 on a 3:2 picture: in parts of width and height the frame is 2:3
    const kept = dragCrop(c, 'nw', -0.1, 0, (1 / 1) / (3 / 2))
    expect(kept.w / kept.h).toBeCloseTo(2 / 3)
    expect(kept.x + kept.w).toBeCloseTo(0.7)
    expect(kept.y + kept.h).toBeCloseTo(0.7)
    expect(kept.y).toBeGreaterThanOrEqual(0)
  })
})
