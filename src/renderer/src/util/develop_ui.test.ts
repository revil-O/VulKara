// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { controlsFor, cropForRatio, dragCrop, dragShares, exportSummary, keptExport, leftOver, listFocusable, listKey, listRow, rowAfterRemove, rowLabel, nudgeCrop, shown, type Can } from './develop_ui'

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

describe('listKey', () => {
  const m = { meta: false, ctrl: false, alt: false, repeat: false }
  it('moves the selection and stays at the ends', () => {
    expect(listKey('ArrowDown', m, 1, 3, false)).toEqual({ select: 2 })
    expect(listKey('ArrowDown', m, 2, 3, false)).toEqual({ select: 2 })
    expect(listKey('ArrowUp', m, 0, 3, false)).toEqual({ select: 0 })
    expect(listKey('Home', m, 2, 3, false)).toEqual({ select: 0 })
    expect(listKey('End', m, 0, 3, false)).toEqual({ select: 2 })
  })
  it('removes and toggles', () => {
    expect(listKey('Delete', m, 1, 3, false)).toEqual({ remove: 1 })
    expect(listKey('Backspace', m, 1, 3, false)).toEqual({ remove: 1 })
    expect(listKey(' ', m, 1, 3, false)).toEqual({ toggle: 1 })
  })
  it('ignores keys with command, control or option, and a repeating remove', () => {
    for (const k of ['meta', 'ctrl', 'alt']) {
      expect(listKey('Backspace', { ...m, [k]: true }, 1, 3, false)).toBeNull()
      expect(listKey('ArrowUp', { ...m, [k]: true }, 1, 3, false)).toBeNull()
    }
    expect(listKey('Delete', { ...m, repeat: true }, 1, 3, false)).toBeNull()
    expect(listKey('ArrowDown', { ...m, repeat: true }, 1, 3, false)).toEqual({ select: 2 })
  })
  it('ignores keys while another control has focus (offList)', () => {
    expect(listKey('ArrowDown', m, 1, 3, true)).toBeNull()
    expect(listKey(' ', m, 1, 3, true)).toBeNull()
  })
  it('ignores keys in a field, an empty list and other keys', () => {
    expect(listKey('Delete', m, 1, 3, true)).toBeNull()
    expect(listKey('ArrowDown', m, 0, 0, false)).toBeNull()
    expect(listKey('a', m, 0, 3, false)).toBeNull()
  })
})

describe('listRow', () => {
  it('takes the row of the focused select button, not the open one', () => {
    expect(listRow('develop-photo-3', 0)).toBe(3)
    expect(listRow('develop-photo-0', 2)).toBe(0)
  })
  it('falls back to the open row on the page body or another element', () => {
    expect(listRow('', 2)).toBe(2)
    expect(listRow(undefined, 1)).toBe(1)
    expect(listRow('develop-mark-3', 1)).toBe(1)
  })
})

describe('nudgeCrop', () => {
  const c = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 }
  const m = { shift: false, alt: false }
  it('moves by 0.01, 0.002 with Alt, and stays in the picture', () => {
    expect(nudgeCrop(c, 'ArrowRight', m, null)!.x).toBeCloseTo(0.21)
    expect(nudgeCrop(c, 'ArrowLeft', { ...m, alt: true }, null)!.x).toBeCloseTo(0.198)
    expect(nudgeCrop({ ...c, x: 0.5 }, 'ArrowRight', m, null)!.x).toBeCloseTo(0.5)
  })
  it('resizes with Shift', () => {
    expect(nudgeCrop(c, 'ArrowRight', { ...m, shift: true }, null)!.w).toBeCloseTo(0.51)
  })
  it('shrinks with Shift+ArrowLeft', () => {
    const r = nudgeCrop(c, 'ArrowLeft', { ...m, shift: true }, null)!
    expect(r.w).toBeCloseTo(0.49)
    expect(r.x).toBe(0.2)
  })
  it('keeps the ratio with Shift, also with ArrowUp', () => {
    const r = 2 / 3
    const fixed = { x: 0.2, y: 0.2, w: 0.4, h: 0.6 }
    const wider = nudgeCrop(fixed, 'ArrowRight', { ...m, shift: true }, r)!
    const lower = nudgeCrop(fixed, 'ArrowUp', { ...m, shift: true }, r)!
    expect(wider.w / wider.h).toBeCloseTo(r)
    expect(lower.w / lower.h).toBeCloseTo(r)
    expect(lower.h).toBeCloseTo(0.59)
  })
  it('stops at the minimum size', () => {
    expect(nudgeCrop({ x: 0.2, y: 0.2, w: 0.05, h: 0.05 }, 'ArrowLeft', { ...m, shift: true }, null)!.w).toBeCloseTo(0.05)
  })
  it('ignores other keys', () => expect(nudgeCrop(c, 'a', m, null)).toBeNull())
})

describe('exportSummary', () => {
  it('reports all ok, mixed and all failed', () => {
    expect(exportSummary([{ path: '/a/x.jpg', out: '/o/x.jpg' }])).toMatchObject({ saved: ['/o/x.jpg'], failed: [], canGoOn: true, askFirst: false })
    expect(exportSummary([{ path: '/a/x.jpg', out: '/o/x.jpg' }, { path: '/a/y.jpg', error: 'bad' }])).toMatchObject({ failed: [{ name: 'y.jpg', error: 'bad' }], canGoOn: true, askFirst: true })
    expect(exportSummary([{ path: '/a/y.jpg', error: 'bad' }])).toMatchObject({ saved: [], canGoOn: false, askFirst: false })
  })
  it('asks first when a stop left photos out and names every one of them', () => {
    // a stop: x saved, y was being developed (no result, not a failure), z never started
    expect(exportSummary([{ path: '/a/x.jpg', out: '/o/x.jpg' }], ['/a/x.jpg', '/a/y.cr3', '/b/z.nef']))
      .toMatchObject({ canGoOn: true, askFirst: true, failed: [], left: ['y.cr3', 'z.nef'] })
    expect(exportSummary([{ path: '/a/x.jpg', out: '/o/x.jpg' }], ['/a/x.jpg'])).toMatchObject({ askFirst: false, left: [] })
  })
})

describe('keptExport', () => {
  it('drops the last export result once the list is empty, so Undo cannot bring it back', () => {
    const r = { saved: 4, failed: [{ name: 'a.cr3', error: 'bad' }] }
    expect(keptExport(r, 2)).toBe(r)
    expect(keptExport(r, 0)).toBeNull()
  })
})

describe('leftOver', () => {
  it('keeps list pictures, the open picture and Before', () => {
    expect(leftOver(['a', 'b', 'c', 'd', 'e', undefined], [{ thumbFile: 'a' }, {}], 'b', 'c')).toEqual(['d', 'e'])
    expect(leftOver(['a'], [], '', '')).toEqual(['a'])
  })
})

describe('list focus', () => {
  it('the list keys count on the page body and on a photo button, not on checkbox, delete button or others', () => {
    expect(listFocusable(true, false)).toBe(true)
    expect(listFocusable(false, true)).toBe(true)
    expect(listFocusable(false, false)).toBe(false)
  })
  it('after a delete the focus goes to the next row, the last one to the previous, an empty list to nothing', () => {
    expect(rowAfterRemove(0, 3)).toBe(0)
    expect(rowAfterRemove(1, 3)).toBe(1)
    expect(rowAfterRemove(2, 3)).toBe(1)
    expect(rowAfterRemove(0, 1)).toBeNull()
  })
})

describe('rowLabel', () => {
  it('names own label first, then the file name of the same row', () => {
    expect(rowLabel('mark', 2)).toBe('develop-mark-2 develop-file-2')
    expect(rowLabel('remove', 0)).toBe('develop-remove-0 develop-file-0')
  })
})

describe('the crop drag when the picture is zoomed in', () => {
  // zoomed to 200 %, the picture's box is twice its natural size, so the same pointer way is half the share
  const natural = { width: 400, height: 300 }
  const zoomed = { width: 800, height: 600 }

  it('turns the pointer way into shares of the shown picture', () => {
    expect(dragShares(40, 30, natural)).toEqual({ dx: 0.1, dy: 0.1 })
    expect(dragShares(40, 30, zoomed)).toEqual({ dx: 0.05, dy: 0.05 })
  })

  it('moves the frame by the same part of the picture as the pointer covers of it', () => {
    const d = dragShares(80, 60, zoomed)!
    const c = dragCrop({ x: 0.2, y: 0.2, w: 0.4, h: 0.4 }, 'move', d.dx, d.dy)
    expect(c.x).toBeCloseTo(0.3)
    expect(c.y).toBeCloseTo(0.3)
  })

  it('gives nothing for a box without size', () => {
    expect(dragShares(10, 10, { width: 0, height: 0 })).toBeUndefined()
  })
})
