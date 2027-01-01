// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import type { WebContents } from 'electron'
import { attachZoomKeys, setZoomHover, zoomKeyOf, type ZoomInput } from './zoom_keys'

const key = (over: Partial<ZoomInput>): ZoomInput => ({ type: 'keyDown', key: '', code: '', meta: true, control: false, alt: false, ...over })

describe('zoomKeyOf', () => {
  it('maps plus, minus and zero', () => {
    expect(zoomKeyOf(key({ key: '+' }))).toBe('in')
    expect(zoomKeyOf(key({ key: '=' }))).toBe('in')
    expect(zoomKeyOf(key({ key: 'x', code: 'NumpadAdd' }))).toBe('in')
    expect(zoomKeyOf(key({ key: '-' }))).toBe('out')
    expect(zoomKeyOf(key({ key: 'x', code: 'NumpadSubtract' }))).toBe('out')
    expect(zoomKeyOf(key({ key: '0' }))).toBe('fit')
    expect(zoomKeyOf(key({ key: 'x', code: 'Numpad0' }))).toBe('fit')
  })
  it('ignores everything else', () => {
    expect(zoomKeyOf(key({ key: '+', meta: false }))).toBeUndefined()
    expect(zoomKeyOf(key({ key: '+', alt: true }))).toBeUndefined()
    expect(zoomKeyOf(key({ key: '+', control: true }))).toBeUndefined()
    expect(zoomKeyOf(key({ key: '+', type: 'keyUp' }))).toBeUndefined()
    expect(zoomKeyOf(key({ key: 'c' }))).toBeUndefined()
  })
})

function fakeWindow(id: number): { wc: WebContents; emitter: EventEmitter; send: ReturnType<typeof vi.fn> } {
  const emitter = new EventEmitter()
  const send = vi.fn()
  const wc = Object.assign(emitter, { id, send }) as unknown as WebContents
  attachZoomKeys(wc)
  return { wc, emitter, send }
}
const press = (emitter: EventEmitter, input: ZoomInput): { prevented: boolean } => {
  const state = { prevented: false }
  emitter.emit('before-input-event', { preventDefault: () => (state.prevented = true) }, input)
  return state
}

describe('attachZoomKeys', () => {
  it('takes the key only while the pointer is over a picture', () => {
    const a = fakeWindow(101)
    expect(press(a.emitter, key({ key: '+' })).prevented).toBe(false)
    expect(a.send).not.toHaveBeenCalled()
    setZoomHover(101, true)
    expect(press(a.emitter, key({ key: '+' })).prevented).toBe(true)
    expect(a.send).toHaveBeenCalledWith('zoom:key', 'in')
    expect(press(a.emitter, key({ key: 'c' })).prevented).toBe(false)
    setZoomHover(101, false)
    expect(press(a.emitter, key({ key: '0' })).prevented).toBe(false)
  })
  it('keeps the flag per window', () => {
    const a = fakeWindow(102)
    const b = fakeWindow(103)
    setZoomHover(102, true)
    expect(press(b.emitter, key({ key: '-' })).prevented).toBe(false)
    expect(b.send).not.toHaveBeenCalled()
    expect(press(a.emitter, key({ key: '-' })).prevented).toBe(true)
  })
  it.each(['blur', 'did-start-loading', 'destroyed'])('clears the flag on %s', (event) => {
    const a = fakeWindow(104)
    setZoomHover(104, true)
    a.emitter.emit(event)
    expect(press(a.emitter, key({ key: '+' })).prevented).toBe(false)
  })
})
