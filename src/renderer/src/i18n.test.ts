// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { engineNote, locale, todayOrDate } from './i18n'

describe('a job note', () => {
  it('is shown in the app language, line by line; lines the app does not know stay as they are', () => {
    locale.value = 'de'
    const note = engineNote('Faces refined: 3\nsomething new')
    expect(note.split('\n')).toEqual([expect.not.stringContaining('Faces refined'), 'something new'])
    expect(note).toContain('3')
    expect(engineNote('Length chosen by the model: 7.4 s')).toBe('Vom Modell gewählte Länge: 7,4 s')
    locale.value = 'en'
    expect(engineNote('Faces refined: 3')).toBe('Faces refined: 3')
  })
})

describe('a time in the report dialog', () => {
  it('says today for a time of today, the date for another day', () => {
    const now = new Date(2026, 11, 30, 12, 0).getTime()
    const today = todayOrDate(new Date(2026, 11, 30, 10, 41).getTime(), now)
    expect(today).toMatch(/^today /)
    expect(today).toMatch(/10:41/)
    expect(todayOrDate(new Date(2026, 11, 29, 10, 41).getTime(), now)).toMatch(/2026/)
  })
})
