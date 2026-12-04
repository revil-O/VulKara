// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import type { ScanPhoto } from '@shared/api'
import { corners, move, moveCorner, moveEdge, quadCorner, readingOrder, scanKind, withAngle, rotateTo, toQuad, toRect, turnRight } from './scan_frames'

const frame = (angle = 0, turn: ScanPhoto['turn'] = 0): ScanPhoto => ({ cx: 500, cy: 400, w: 300, h: 200, angle, turn })
const near = (a: [number, number], b: [number, number]): void => {
  expect(a[0]).toBeCloseTo(b[0], 2)
  expect(a[1]).toBeCloseTo(b[1], 2)
}

describe('the frames of the Scans page', () => {
  it('have their corners where the engine cuts (top left, top right, bottom right, bottom left)', () => {
    expect(corners(frame())).toEqual([[350, 300], [650, 300], [650, 500], [350, 500]])
    const [tl] = corners(frame(90 / 2))
    // turned clockwise on screen: the top left corner moves up and right of where it was
    near(tl, [500 - 150 * Math.SQRT1_2 + 100 * Math.SQRT1_2, 400 - 150 * Math.SQRT1_2 - 100 * Math.SQRT1_2])
  })

  it.each([0, 30])('keep the opposite corner when a corner is dragged (%s°)', (angle) => {
    const before = corners(frame(angle))
    const moved = moveCorner(frame(angle), 2, before[2][0] + 40, before[2][1] + 25)
    near(corners(moved)[0], before[0])
    expect(moved.angle).toBe(angle)
  })

  it('do not turn inside out when a corner is dragged past the opposite one', () => {
    const moved = moveCorner(frame(), 2, 100, 100)
    expect(moved.w).toBeGreaterThan(0)
    expect(moved.h).toBeGreaterThan(0)
    near(corners(moved)[0], [350, 300])
  })

  it('move only one side when an edge is dragged', () => {
    const moved = moveEdge(frame(), 1, 700, 999)
    expect(moved.w).toBeCloseTo(350)
    expect(moved.h).toBe(200)
    near(corners(moved)[0], [350, 300])
  })

  it('turn at most 45° each way and by quarter turns clockwise', () => {
    expect(rotateTo(frame(), 60).angle).toBe(45)
    expect(rotateTo(frame(), -50).angle).toBe(-45)
    expect(turnRight(frame(0, 270)).turn).toBe(0)
    expect(turnRight(frame(0, 90)).turn).toBe(180)
  })

  it('are numbered row by row from the top, then left to right (as the engine does)', () => {
    const a = { ...frame(), cx: 1800, cy: 700, w: 900, h: 700 }
    const b = { ...frame(), cx: 640, cy: 760, w: 900, h: 700 }
    const c = { ...frame(), cx: 700, cy: 2600, w: 900, h: 700 }
    expect(readingOrder([c, a, b])).toEqual([b, a, c])
  })

  describe('as quadrilaterals', () => {
    it('take a pulled corner outwards', () => {
      const q = toQuad(frame())
      const moved = quadCorner(q, 2, 700, 560)
      expect(moved.quad![2]).toEqual([700, 560])
      expect(moved.quad![0]).toEqual(q.quad![0])
    })

    it('refuse a corner pulled over the opposite side or into a dent', () => {
      const q = toQuad(frame())
      expect(quadCorner(q, 0, 700, 600)).toBe(q)
      expect(quadCorner(q, 0, 600, 450)).toBe(q)
    })

    it('come from a rectangle with its corners, and back to the same rectangle', () => {
      const r = frame(12, 90)
      const q = toQuad(r)
      expect(q.quad).toEqual(corners(r))
      expect(corners(q)).toEqual(corners(r))
      const back = toRect(q)
      expect(back.quad).toBeUndefined()
      expect(back.turn).toBe(90)
      for (const k of ['cx', 'cy', 'w', 'h'] as const) expect(Math.abs(back[k] - r[k])).toBeLessThan(0.5)
      expect(Math.abs(back.angle - r.angle)).toBeLessThan(0.1)
    })

    it('move with all four corners', () => {
      const q = toQuad(frame())
      const m = move(q, 5, -3)
      expect(m.quad).toEqual(q.quad!.map(([x, y]) => [x + 5, y - 3]))
      expect(m.cx).toBe(505)
    })

    it('keep the angle of the top edge, for the arrow and the checks', () => {
      const q = toQuad(frame(12))
      expect(q.angle).toBeCloseTo(12, 6)
      const m = quadCorner(q, 1, 700, 300)
      expect(m.angle).toBeCloseTo((Math.atan2(300 - q.quad![0][1], 700 - q.quad![0][0]) * 180) / Math.PI, 6)
      expect(Math.abs(withAngle({ ...frame(), quad: [[0, 0], [10, 100], [0, 110], [-10, 10]] }).angle)).toBeLessThanOrEqual(45)
      expect(withAngle(frame(7)).angle).toBe(7)
    })
  })

  it('search HEIC only as photographed pictures, PNG and JPEG as asked, nothing else', () => {
    expect(scanKind('/a/IMG.HEIC', false)).toBe('quads')
    expect(scanKind('/a/x.heif', true)).toBe('quads')
    expect(scanKind('/a/x.png', false)).toBe('flatbed')
    expect(scanKind('/a/x.jpeg', true)).toBe('quads')
    expect(scanKind('/a/x.webp', false)).toBeUndefined()
  })
})
