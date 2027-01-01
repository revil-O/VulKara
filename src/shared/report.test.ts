// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { ISSUE_MAX, ISSUE_URL_MAX, issueLog, issueReport, radarReportText, radarReportUrl, reportBody, reportFile, reportIssueUrl, reportText, type ReportParts } from './report'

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

describe('problem report 2', () => {
  const parts: ReportParts = {
    header: 'VulKara 0.11.19 · macOS 27.0', description: 'It crashes', steps: '1. Open\n2. Generate',
    environment: ['VulKara 0.11.19 · macOS 27.0 · Mac mini, M4, 16 GB', 'Free memory: 3 GB'],
    job: ['Page: Image', 'Prompt: **** (42 characters)'], log: 'line a\nline b\n',
  }
  const at = (t: string, h: string): number => { const i = t.indexOf(h); expect(i).toBeGreaterThanOrEqual(0); return i }

  it('lists the sections in order with English headings and the log fence last', () => {
    const t = reportFile(parts)
    const order = ['**What happened**', '**Steps to reproduce**', '**Environment**', '**Failed job**', '```text'].map((h) => at(t, h))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(t.startsWith('VulKara 0.11.19 · macOS 27.0\n\n')).toBe(true)
    expect(t).toContain('Free memory: 3 GB')
    expect(t.endsWith('```\n')).toBe(true)
  })
  it('gives (not given) for an empty description or steps and skips the job block without a job', () => {
    const t = reportFile({ ...parts, description: ' ', steps: '', job: undefined })
    expect(t).toContain('**What happened**\n(not given)')
    expect(t).toContain('**Steps to reproduce**\n(not given)')
    expect(t).not.toContain('**Failed job**')
  })
  it('reportFile keeps the whole log, reportBody keeps the newest lines that fit', () => {
    const log = Array.from({ length: 2000 }, (_x, i) => `line ${i} ${'x'.repeat(90)}`).join('\n')
    expect(reportFile({ ...parts, log })).toContain('line 0 ')
    const { text, dropped } = reportBody({ ...parts, log }, 20_000)
    expect(text.length).toBeLessThanOrEqual(20_000)
    expect(dropped).toBeGreaterThan(0)
    expect(text).toContain('line 1999 ')
    expect(reportBody(parts).dropped).toBe(0)
  })
  it('copies only the log for the issue, the page already holds the sections; both together within ISSUE_MAX', () => {
    const log = Array.from({ length: 2000 }, (_x, i) => `line ${i} ${'x'.repeat(90)}`).join('\n')
    const p = { ...parts, description: 'd'.repeat(10_000), log }
    const { text, dropped } = issueLog(p)
    expect(text.startsWith(`${p.header}\n\n\`\`\`text\n`)).toBe(true)
    expect(text).toContain('line 1999 ')
    expect(dropped).toBeGreaterThan(0)
    for (const s of ['**What happened**', '**Steps to reproduce**', '**Environment**', '**Failed job**']) expect(text).not.toContain(s)
    const body = new URL(reportIssueUrl(p)).searchParams.get('body') ?? ''
    expect(text.length + body.length).toBeLessThanOrEqual(ISSUE_MAX)
    expect(issueLog(parts)).toEqual({ text: '```text\nline a\nline b\n```\n'.replace(/^/, `${parts.header}\n\n`), dropped: 0 })
  })
  it('gives the log the room a short prefilled body leaves, not a flat ISSUE_URL_MAX', () => {
    const log = Array.from({ length: 2000 }, (_x, i) => `line ${i} ${'x'.repeat(90)}`).join('\n')
    const p = { ...parts, log }
    const body = new URL(reportIssueUrl(p)).searchParams.get('body') ?? ''
    const { text } = issueLog(p)
    expect(text.length).toBeGreaterThan(ISSUE_MAX - ISSUE_URL_MAX)
    expect(text.length + body.length).toBeLessThanOrEqual(ISSUE_MAX)
  })
  it('builds the issue link without the log, title from the description', () => {
    const u = new URL(reportIssueUrl({ ...parts, description: 'A & B #1\nÄrger' }, 'https://github.com/o/A'))
    expect(u.origin + u.pathname).toBe('https://github.com/o/A/issues/new')
    expect(u.searchParams.get('title')).toBe('Problem: A & B #1 Ärger')
    const body = u.searchParams.get('body') ?? ''
    expect(body).toContain('A & B #1\nÄrger')
    expect(body).toContain('Free memory: 3 GB')
    expect(body).toContain('**The log: press ⌘V here to paste it** (VulKara copied it with personal data replaced by ****), or attach the saved report file.')
    expect(body).not.toContain('line a')
    expect(u.searchParams.get('title')?.length).toBeLessThanOrEqual('Problem: '.length + 60)
  })
  it('keeps the link within 7,500 characters for a 10,000-character description and says so', () => {
    const url = reportIssueUrl({ ...parts, description: 'Ä&#\n'.repeat(2500) })
    expect(url.length).toBeLessThanOrEqual(7500)
    const body = new URL(url).searchParams.get('body') ?? ''
    expect(body).toContain('… (full text in the attached report)')
    expect(body).toContain('Free memory: 3 GB')
    expect(body).toContain('The log: press ⌘V here')
  })
  it('cuts steps, then job lines, when a job error of 50 lines is too much; never the environment', () => {
    const job = ['Page: Image', ...Array.from({ length: 50 }, (_x, i) => `Error: line ${i} ${'ö&'.repeat(40)}`)]
    const url = reportIssueUrl({ ...parts, description: 'd'.repeat(10_000), steps: 's'.repeat(10_000), job })
    expect(url.length).toBeLessThanOrEqual(7500)
    const body = new URL(url).searchParams.get('body') ?? ''
    expect(body).toContain('Free memory: 3 GB')
    expect(body).toContain('The log: press ⌘V here')
    expect(body).toContain('Page: Image')
    expect(body).not.toContain('Error: line 49 ')
    expect(body).toContain('… (more in the attached report)')
    expect(body.match(/… \(full text in the attached report\)/g)?.length).toBeGreaterThanOrEqual(1)
  })
  it('keeps a short description when the steps are what is too long', () => {
    const body = new URL(reportIssueUrl({ ...parts, steps: 's'.repeat(10_000) })).searchParams.get('body') ?? ''
    expect(body).toContain('It crashes')
    expect(body).not.toContain('… (full text in the attached report)\n\n**Steps')
    expect(body).toContain('… (full text in the attached report)')
  })
  it('keeps description and steps when only the job error is too long', () => {
    const job = ['Page: Image', ...Array.from({ length: 50 }, (_x, i) => `Error: line ${i} ${'ö&'.repeat(40)}`)]
    const url = reportIssueUrl({ ...parts, job })
    expect(url.length).toBeLessThanOrEqual(7500)
    const body = new URL(url).searchParams.get('body') ?? ''
    expect(body).toContain('It crashes')
    expect(body).toContain('1. Open\n2. Generate')
    expect(body).not.toContain('(full text in the attached report)')
    expect(body).toContain('… (more in the attached report)')
  })
  it('names the failed job\'s model at the top: in the title, as the first line of the body and of the file', () => {
    const job = ['Page: Image', 'Model: `FLUX.2 [klein] 4B` (flux2 / klein)', 'Prompt: **** (42 characters)']
    const u = new URL(reportIssueUrl({ ...parts, job }))
    expect(u.searchParams.get('title')).toBe('Problem (FLUX.2 [klein] 4B): It crashes')
    expect(u.searchParams.get('body')?.startsWith('Model: `FLUX.2 [klein] 4B` (flux2 / klein)\n\n**What happened**')).toBe(true)
    expect(reportFile({ ...parts, job }).startsWith(`Model: \`FLUX.2 [klein] 4B\` (flux2 / klein)\n\n${parts.header}\n\n`)).toBe(true)
    expect(reportBody({ ...parts, job }).text.startsWith('Model: `FLUX.2')).toBe(true)
  })
  it('keeps title and top as before without a model line', () => {
    expect(new URL(reportIssueUrl(parts)).searchParams.get('title')).toBe('Problem: It crashes')
    expect(new URL(reportIssueUrl(parts)).searchParams.get('body')?.startsWith('**What happened**')).toBe(true)
  })
  it('never splits a surrogate pair when cutting', () => {
    expect(() => reportIssueUrl({ ...parts, description: '😀'.repeat(5000) })).not.toThrow()
  })
})
