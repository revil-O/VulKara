// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { alphaToMask, edgeChoices, geometryFields } from './enhance_geometry'

describe('enhance_geometry', () => {
  it('names the fields each built-in tool has', () => {
    expect(geometryFields('upright')).toEqual({ edges: true, angle: false, amount: false })
    expect(geometryFields('level')).toEqual({ edges: true, angle: true, amount: false })
    expect(geometryFields('lens')).toEqual({ edges: true, angle: false, amount: true })
    expect(geometryFields('denoise')).toEqual({ edges: false, angle: false, amount: false })
  })

  it('offers open edges only for a single picture', () => {
    expect(edgeChoices(false)).toEqual(['crop', 'fill', 'open'])
    expect(edgeChoices(true)).toEqual(['crop', 'fill'])
  })

  it('turns transparent pixels white and the rest black, all opaque', () => {
    const out = alphaToMask(new Uint8ClampedArray([0, 0, 0, 0, 9, 9, 9, 255]))
    expect([...out]).toEqual([255, 255, 255, 255, 0, 0, 0, 255])
  })

  it('treats a partly transparent pixel as to change too', () => {
    expect([...alphaToMask(new Uint8ClampedArray([5, 5, 5, 128]))]).toEqual([255, 255, 255, 255])
  })
})
