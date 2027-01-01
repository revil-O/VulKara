// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { apiSizes, isTextToImage, modelDefaults } from './model_defaults'
import type { Asset } from './types'

const model = (meta: Record<string, unknown>): Asset => ({ meta: { kind: 'image', ...meta } }) as unknown as Asset

describe('apiSizes', () => {
  it('starts with the default size, has unique BxH entries', () => {
    const s = apiSizes(model({ defaults: { width: 1024, height: 1024 } }))
    expect(s[0]).toBe('1024x1024')
    expect(s.every((x) => /^\d+x\d+$/.test(x))).toBe(true)
    expect(new Set(s).size).toBe(s.length)
  })
  it('only uses the sides the model takes', () => {
    const s = apiSizes(model({ resolutions: [512, 768], defaults: { width: 512, height: 512 } }))
    for (const x of s) for (const side of x.split('x').map(Number)) expect([512, 768]).toContain(side)
  })
})

describe('isTextToImage', () => {
  it('accepts a plain image model only', () => {
    expect(isTextToImage(model({}))).toBe(true)
    expect(isTextToImage(model({ kind: 'video' }))).toBe(false)
    for (const f of ['inpaintOnly', 'unsupported', 'incomplete', 'foreignMac']) expect(isTextToImage(model({ [f]: true }))).toBe(false)
  })
})

describe('modelDefaults', () => {
  it('falls back without defaults', () => {
    expect(modelDefaults(model({}))).toEqual({ steps: 25, guidance: 7, width: 1024, height: 1024, sampler: 'Default', sigmaSchedule: 'Default' })
  })
})
