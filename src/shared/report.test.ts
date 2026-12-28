// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { ISSUE_BODY, issueReport, issueUrl, radarReportText, radarReportUrl, reportText } from './report'

describe('problem report', () => {
  it('puts the log into a code block under the header', () => {
    expect(reportText('VulKara 1.0 · macOS 26.0', 'a\nb\n')).toBe('VulKara 1.0 · macOS 26.0\n\n```text\na\nb\n```\n')
    // a log with a fence of its own gets a longer one
    expect(reportText('h', 'x ``` y')).toBe('h\n\n````text\nx ``` y\n````\n')
  })

  it('keeps the newest lines that fit an issue', () => {
    const log = Array.from({ length: 1000 }, (_x, i) => `line ${i} ${'x'.repeat(90)}`).join('\n')
    const { text, dropped } = issueReport('header', log, 20_000)
    expect(text.length).toBeLessThanOrEqual(20_000)
    expect(dropped).toBeGreaterThan(0)
    expect(text).toContain(`… ${dropped} earlier lines left out`)
    expect(text).toContain('line 999 ')
    expect(text).not.toContain(`line ${dropped - 1} `)
    expect(issueReport('header', 'short')).toEqual({ text: reportText('header', 'short'), dropped: 0 })
  })

  it('opens the new-issue page of the repository with a title and body, never the log', () => {
    const url = new URL(issueUrl('https://github.com/owner/App'))
    expect(url.origin + url.pathname).toBe('https://github.com/owner/App/issues/new')
    expect(url.searchParams.get('title')).toBe('Problem: ')
    expect(url.searchParams.get('body')).toBe(ISSUE_BODY)
    expect(issueUrl()).toMatch(/^https:\/\/github\.com\/revil-O\/VulKara\/issues\/new\?title=/)
  })
})

describe('radar report', () => {
  const base = { id: 'x', result: 'runs' as const, runner: 'comfyui' as const, model: 'Comfy-Tatami', url: 'https://huggingface.co/Comfy-Org/Comfy-Tatami', stage: 'D', mac: 'Mac mini (2024), M4, 16 GB', macos: '27.0', version: '0.11.18' }
  it('builds the radar report with only the chosen fields', () => {
    const text = radarReportText(base)
    expect(text).toContain('Result: runs')
    expect(text).toContain('Runner: ComfyUI')
    expect(text).not.toContain('Seconds')
    expect(text).not.toContain('Note')
  })
  it('shows [choose] for a missing result or runner', () => {
    const text = radarReportText({ ...base, result: undefined, runner: undefined })
    expect(text).toContain('Result: [choose]')
    expect(text).toContain('Runner: [choose]')
  })
  it('adds seconds and note when given', () => {
    const text = radarReportText({ ...base, seconds: 12.5, note: 'ok' })
    expect(text).toContain('Seconds per picture: 12.5')
    expect(text).toContain('Note: `ok`')
  })
  it('puts the remote title and the note in code spans so @user and links stay inert', () => {
    const text = radarReportText({ ...base, model: 'Evil @x [a](b)', note: 'hi @y `code`' })
    expect(text).toContain('Model: `Evil @x [a](b)`')
    expect(text).toContain('Note: `hi @y code`')
  })
  it('keeps a blank line in the title, the note or the source from ending the code span', () => {
    const text = radarReportText({ ...base, model: 'A\n\n@x', note: 'n\n\n[l](https://e)', url: 'https://h/a\n\n@z' })
    expect(text).toContain('Model: `A @x`')
    expect(text).toContain('Note: `n [l](https://e)`')
    expect(text).toContain('Source: https://h/a@z\n')
  })
  it('keeps a note with & # newlines and umlauts intact in the URL', () => {
    const text = radarReportText({ ...base, note: 'a & b #1\nÄrger' })
    const u = new URL(radarReportUrl(text, 'Comfy-Tatami'))
    expect(u.searchParams.get('body')).toBe(text)
    expect(u.searchParams.get('title')).toBe('Radar: Comfy-Tatami')
  })
})
