// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyZoomKey, onWindowFocus, registerZoom } from './zoom_keys'

const hover = vi.fn()
const onKey = vi.fn()
beforeEach(() => {
  hover.mockClear()
  ;(globalThis as { window?: unknown }).window = { vk: { zoom: { hover, onKey } } }
})
const target = () => ({ zoomBy: vi.fn(), fit: vi.fn() })

describe('zoom key registry', () => {
  it('gives the key only to the hovered target, by the button step', () => {
    const a = target()
    const b = target()
    const ra = registerZoom(a)
    registerZoom(b)
    applyZoomKey('in')
    expect(a.zoomBy).not.toHaveBeenCalled()
    ra.enter()
    expect(hover).toHaveBeenLastCalledWith(true)
    applyZoomKey('in')
    applyZoomKey('out')
    applyZoomKey('fit')
    expect(a.zoomBy).toHaveBeenNthCalledWith(1, 1.5)
    expect(a.zoomBy).toHaveBeenNthCalledWith(2, 1 / 1.5)
    expect(a.fit).toHaveBeenCalledTimes(1)
    expect(b.zoomBy).not.toHaveBeenCalled()
  })
  it('stops after leave and dispose, and ignores a leave of a target that is not hovered', () => {
    const a = target()
    const b = target()
    const ra = registerZoom(a)
    const rb = registerZoom(b)
    ra.enter()
    rb.enter()
    ra.leave() // a is no longer the hovered one: b stays
    applyZoomKey('fit')
    expect(b.fit).toHaveBeenCalledTimes(1)
    rb.dispose()
    expect(hover).toHaveBeenLastCalledWith(false)
    applyZoomKey('fit')
    expect(b.fit).toHaveBeenCalledTimes(1)
    expect(a.fit).not.toHaveBeenCalled()
  })
  it('tells the main process again when the window gets the focus back (it forgets the pointer on blur)', () => {
    const a = target()
    const ra = registerZoom(a)
    ra.enter()
    hover.mockClear()
    onWindowFocus()
    expect(hover).toHaveBeenCalledWith(true)
    ra.leave()
    hover.mockClear()
    onWindowFocus()
    expect(hover).not.toHaveBeenCalled()
  })
  it('lets go on leave (a deactivated page) so the window zooms again', () => {
    const a = target()
    const ra = registerZoom(a)
    ra.enter()
    ra.leave()
    expect(hover).toHaveBeenLastCalledWith(false)
    applyZoomKey('in')
    expect(a.zoomBy).not.toHaveBeenCalled()
  })
})
