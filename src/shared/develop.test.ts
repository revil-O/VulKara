// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, applyTo, cleanSettings, detailCrop, detailSide } from './develop'

describe('develop settings', () => {
  it('takes everything but the geometry to another photo, unless asked', () => {
    const a = { ...DEFAULT_SETTINGS, exposure: 0.7, crop: { x: 0.1, y: 0, w: 0.8, h: 1 }, rotate: 90 as const }
    expect(applyTo(a, DEFAULT_SETTINGS, false)).toMatchObject({ exposure: 0.7, crop: undefined, rotate: 0 })
    expect(applyTo(a, DEFAULT_SETTINGS, true)).toMatchObject({ exposure: 0.7, rotate: 90, crop: { x: 0.1 } })
  })

  it('cleans what comes from the page', () => {
    expect(cleanSettings({ exposure: 99, rotate: 45, evil: 1 })).toEqual({ ...DEFAULT_SETTINGS, exposure: 5, rotate: 0 })
  })

  it('clamps optional fields and keeps only a crop inside the picture', () => {
    expect(cleanSettings({ temperature: 10, tint: -999, sharpness: 2 })).toMatchObject({ temperature: 2000, tint: -150, sharpness: 1 })
    expect(cleanSettings({ crop: { x: 0.5, y: 0, w: 0.6, h: 1 } }).crop).toBeUndefined()
    expect(cleanSettings({ crop: { x: 0.1, y: 0, w: 0.5, h: 1 } }).crop).toEqual({ x: 0.1, y: 0, w: 0.5, h: 1 })
    expect(cleanSettings('x')).toEqual(DEFAULT_SETTINGS)
  })
})

describe('detail picture', () => {
  const v = { x: 0.5, y: 0.25, w: 0.5, h: 0.5 }
  it('is the visible part of the whole picture without a crop', () => {
    expect(detailCrop(undefined, v)).toEqual(v)
  })
  it('is the visible part inside the crop', () => {
    const r = detailCrop({ x: 0.2, y: 0.1, w: 0.6, h: 0.8 }, v)
    for (const [k, want] of Object.entries({ x: 0.5, y: 0.3, w: 0.3, h: 0.4 })) expect(r[k as 'x']).toBeCloseTo(want, 9)
  })
  it('gives the crop back when all of it is visible', () => {
    const c = { x: 0.2, y: 0.1, w: 0.6, h: 0.8 }
    expect(detailCrop(c, { x: 0, y: 0, w: 1, h: 1 })).toEqual(c)
  })
  it('stays inside the picture when panned to the edge of a crop at the edge', () => {
    // the plain sum is 1.0000000000000002 here, and cleanSettings would drop such a crop
    const r = detailCrop({ x: 0.032882186566978444, y: 0.032882186566978444, w: 0.9671178134330216, h: 0.9671178134330216 }, { x: 0.8380855141430599, y: 0.8380855141430599, w: 0.16191448585694018, h: 0.16191448585694018 })
    expect(r.x + r.w).toBeLessThanOrEqual(1)
    expect(r.y + r.h).toBeLessThanOrEqual(1)
  })
  it('takes only whole sides from 256 to 4096', () => {
    expect(detailSide(256)).toBe(256)
    expect(detailSide(4096)).toBe(4096)
    for (const bad of [255, 4097, 1000.5, NaN, '2000', undefined, null]) expect(() => detailSide(bad)).toThrow()
  })
})
