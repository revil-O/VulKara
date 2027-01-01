// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { DRAG_SLOP, dragOver, panMode, pastSlop } from './zoom_drag'

describe('dragging a zoomed picture', () => {
  it('Space or the middle button move it at once, on every page', () => {
    expect(panMode(0, true, false)).toBe('now')
    expect(panMode(1, false, false)).toBe('now')
    expect(panMode(1, false, true)).toBe('now')
  })
  it('the left button moves it only where the page allows it, and only after the slop (a click stays a click)', () => {
    expect(panMode(0, false, true)).toBe('slop')
    expect(panMode(0, false, false)).toBeUndefined()
    expect(panMode(2, false, true)).toBeUndefined()
  })
  it('counts as a drag only beyond the slop', () => {
    expect(pastSlop(DRAG_SLOP, 0)).toBe(false)
    expect(pastSlop(3, 3)).toBe(true)
    expect(pastSlop(-5, 0)).toBe(true)
  })
  it('ends when no button is pressed any more (the release was lost: ctrl-click menu, ⌘Tab)', () => {
    expect(dragOver({ buttons: 0 })).toBe(true)
    expect(dragOver({ buttons: 1 })).toBe(false)
    expect(dragOver({ buttons: 4 })).toBe(false)
  })
})
