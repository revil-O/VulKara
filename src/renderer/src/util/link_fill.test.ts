// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { linkFill } from './link_fill'

describe('linkFill', () => {
  it('fills an empty form', () => {
    expect(linkFill({ ref: '', source: 'hf' }, 'a/b', false)).toBe('fill')
    expect(linkFill({ ref: '  ', source: 'file' }, 'a/b', false)).toBe('fill')
  })
  it('asks before replacing another entry', () => {
    expect(linkFill({ ref: 'c/d', source: 'hf' }, 'a/b', false)).toBe('ask')
    expect(linkFill({ ref: 'a/b', source: 'file' }, 'a/b', false)).toBe('ask')
  })
  it('leaves the same repository alone', () => {
    expect(linkFill({ ref: 'a/b', source: 'hf' }, 'a/b', false)).toBe('same')
  })
  it('refuses while an import runs, even for an empty form', () => {
    expect(linkFill({ ref: '', source: 'hf' }, 'a/b', true)).toBe('busy')
    expect(linkFill({ ref: 'a/b', source: 'hf' }, 'a/b', true)).toBe('busy')
  })
})
