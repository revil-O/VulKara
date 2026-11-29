// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, applyTo, cleanSettings } from './develop'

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
