// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { closeReport, openReport, pickSession, plainRequest, reportOpen } from './report_open'
import type { LogSession } from '@shared/api'

const s = (id: string, start: number, extra: Partial<LogSession> = {}): LogSession =>
  ({ id, start, lines: 10, errors: 0, bytes: 100, current: false, ...extra })
// newest first, as the main process lists them
const SESSIONS = [s('now', 3000, { current: true }), s('crash', 2000, { errors: 3 }), s('old', 1000)]

describe('the session the report dialog preselects', () => {
  it('for a job: the newest session that started at or before the job', () => {
    expect(pickSession(SESSIONS, 2500)).toBe('crash')
    expect(pickSession(SESSIONS, 2000)).toBe('crash')
    expect(pickSession(SESSIONS, 1999)).toBe('old')
    expect(pickSession(SESSIONS, 3500)).toBe('now')
  })

  it('does not rely on the order of the list', () => {
    expect(pickSession([...SESSIONS].reverse(), 2500)).toBe('crash')
  })

  it('a job older than every kept session, or no job: the newest with errors before this one, else this one', () => {
    expect(pickSession(SESSIONS, 500)).toBe('crash')
    expect(pickSession(SESSIONS)).toBe('crash')
    expect(pickSession([s('now', 3000, { current: true, errors: 2 }), s('old', 1000)])).toBe('now')
    expect(pickSession([])).toBe('')
  })
})

describe('opening the report dialog from anywhere', () => {
  it('keeps the job it was opened for, and nothing once closed', () => {
    expect(reportOpen.value).toBeUndefined()
    openReport('job-7')
    expect(reportOpen.value).toEqual({ jobId: 'job-7' })
    openReport()
    expect(reportOpen.value).toEqual({ jobId: undefined })
    closeReport()
    expect(reportOpen.value).toBeUndefined()
  })
})

describe('the request the dialog sends to the main process', () => {
  it('is a plain object Electron can clone, also when it was kept in a ref', () => {
    const kept = reactive({ session: 's1', jobId: 'j1', description: 'black picture', steps: '' })
    expect(() => structuredClone(kept)).toThrow()
    const sent = plainRequest(kept)
    expect(structuredClone(sent)).toEqual({ session: 's1', jobId: 'j1', description: 'black picture', steps: '' })
    expect(plainRequest(reactive({ session: 's1', description: '', steps: '' }))).toEqual({ session: 's1', description: '', steps: '' })
  })
})
