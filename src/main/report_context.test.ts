// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { QueuedJob } from '@shared/api'
import { ISSUE_MAX, ISSUE_URL_MAX, issueLog, linkParts, reportBody, reportFile, reportIssueUrl, type ReportParts } from '@shared/report'
import { hiddenSummary, redact } from './log_redact'
import { type EnvSource, environmentLines, jobBlock, jobLines, redactUserParts, reportFileName, reportHeader, reportInput, saveReport, shownParts } from './report_context'

const GB = 1024 ** 3
const env = (over: Partial<EnvSource> = {}): EnvSource => ({
  version: '0.11.19', macos: '26.1', mac: 'Mac mini (2024) · Apple M4 · 16 GB',
  totalGb: 16, usedGb: 9.25, swapGb: 1.5, modelsFreeBytes: 120.4 * GB,
  runtimes: [
    { name: 'Diffusers', packages: [['diffusers', '0.36.0'], ['torch', '2.9.1'], ['transformers', '4.57.1']] },
    { name: 'MLX', packages: [['mflux', '0.24.0'], ['mlx', undefined]] },
    { name: 'ComfyUI' },
  ],
  settings: { language: 'de', ssdStreaming: 'auto', comfyStreaming: true, stepCache: 'off', allowExplicit: false },
  ...over,
})

describe('environmentLines', () => {
  it('names the app, the Mac, memory, disk, runtimes and settings, one line each', () => {
    expect(environmentLines(env())).toEqual([
      'VulKara 0.11.19 · macOS 26.1 · Mac mini (2024) · Apple M4 · 16 GB',
      'Memory: 6.8 GB free of 16 GB, swap in use 1.5 GB',
      'Free on the models disk: 120.4 GB',
      'Diffusers: diffusers 0.36.0, torch 2.9.1, transformers 4.57.1',
      'MLX: mflux 0.24.0, mlx unknown',
      'ComfyUI: not installed',
      'Settings: language de, SSD streaming auto, ComfyUI streaming on, step cache off, allow explicit off',
    ])
  })

  it('says unknown when the models disk can not be read', () => {
    expect(environmentLines(env({ modelsFreeBytes: undefined }))).toContain('Free on the models disk: unknown')
  })
})

const job = { id: 'j1', page: 'generate', prompt: 'x'.repeat(42), modelId: 'm', modelDir: '/Users/bob/models/m', width: 1024, height: 768, steps: 9, guidance: 3.5, seed: 11, sampler: 'euler', sigmaSchedule: 'karras' }
const failed = (over: Partial<QueuedJob> = {}, j: Partial<QueuedJob['job']> = {}): QueuedJob => ({
  job: { ...job, ...j }, state: 'failed', progress: -1, status: '', results: [], addedAt: 0,
  startedAt: new Date(2026, 11, 30, 10, 5, 0).getTime(), finishedAt: new Date(2026, 11, 30, 10, 6, 30).getTime(),
  error: 'could not read /Users/bob/Secret/x.png', ...over,
})
const meta = { family: 'flux', arch: 'flux-dev', runtime: 'mlx' as const, kind: 'image' as const }

describe('jobLines', () => {
  it('shows the prompt only as its length, counts LoRAs and redacts the error', () => {
    const lines = jobLines(failed({}, { loras: [{ path: '/a', scale: 1 }, { path: '/b', scale: 0.5 }] }), 'FLUX.1 dev', meta, { home: '/Users/bob', user: 'bob' })
    expect(lines).toContain('Prompt: **** (42 characters)')
    expect(lines).toContain('LoRAs: 2')
    expect(lines).toContain('Model: `FLUX.1 dev` (flux / flux-dev)')
    expect(lines).toContain('Page: generate')
    expect(lines).toContain('Size: 1024×768, steps 9, guidance 3.5, sampler euler, schedule karras, seed 11')
    expect(lines).toContain('Runtime: mlx')
    expect(lines).toContain('Started 2026-12-30 10:05:00, ended 2026-12-30 10:06:30')
    const all = lines.join('\n')
    expect(all).not.toContain('bob')
    expect(all).not.toContain('Secret')
    expect(all).not.toContain('xxxx')
    expect(all).toMatch(/^Error: /m)
  })

  it('has video fields only for a video job', () => {
    expect(jobLines(failed(), 'FLUX.1 dev', meta).some((l) => l.startsWith('Video'))).toBe(false)
    const video = jobLines(failed({}, { videoSeconds: 5, videoFps: 30, width: 1280, height: 704 }), 'LTX-2.3', { ...meta, kind: 'video' })
    expect(video).toContain('Video: 5 s, 30 fps, 1280×704')
  })

  it('puts an error of many lines on one line each, still redacted', () => {
    const lines = jobLines(failed({ error: 'Traceback\n  File "/Users/bob/x.py"\nValueError: bad' }), 'm', meta, { home: '/Users/bob' })
    expect(lines.join('\n')).not.toContain('/Users/bob')
  })

  it('puts model, error and note in code spans so @name and #123 stay inert on GitHub', () => {
    const lines = jobLines(failed({ error: 'boom @octocat\n  see #123 `x`' }, { note: 'ask @someone about #7' }), 'my @model #9', meta)
    expect(lines).toContain('Model: `my @model #9` (flux / flux-dev)')
    expect(lines).toContain('Error: `boom @octocat / see #123 x`')
    expect(lines).toContain('Note: `ask @someone about #7`')
  })
})

describe('an error or note of only blanks', () => {
  it('gives no line (no empty code span)', () => {
    const lines = jobLines(failed({ error: '  \n ' }, { note: ' ' }), 'm', meta)
    expect(lines.some((l) => l.startsWith('Error:') || l.startsWith('Note:'))).toBe(false)
  })
})

describe('a long error', () => {
  const traceback = ['Traceback (most recent call last):', ...Array.from({ length: 48 }, (_, i) => `  File "/Users/bob/runtimes/mlx/venv/lib/python3.11/site-packages/mflux/step_${i}.py", line ${i + 10}, in run`), 'ValueError: bad'].join('\n')
  const lines = jobLines(failed({ error: traceback }), 'FLUX.1 dev', meta, { home: '/Users/bob' })
  const parts = (job: string[]): ReportParts => ({ header: 'h', description: 'd', steps: 's', environment: environmentLines(env()), job, log: 'x' })
  it('comes right after model and runtime, whole in the job lines', () => {
    const at = lines.findIndex((l) => l.startsWith('Error: '))
    expect(at).toBe(lines.findIndex((l) => l.startsWith('Runtime: ')) + 1)
    expect(lines[at]).toMatch(/^Error: `Traceback .*ValueError: bad`$/)
  })
  it('stays whole in the file and the clipboard text (an engine may not have logged it)', () => {
    const error = `RuntimeError: ${'e'.repeat(2950)} END`
    const job = jobLines(failed({ error }), 'm', meta)
    expect(reportFile(parts(job))).toContain(error)
    expect(reportBody(parts(job)).text).toContain(error)
  })
  it('keeps the exception in the issue link, its end within about 800 characters, the link within GitHub\'s limit', () => {
    const link = linkParts(parts(lines))
    const at = link.job!.findIndex((l) => l.startsWith('Error: '))
    expect(at).toBe(lines.findIndex((l) => l.startsWith('Error: ')))
    expect(link.job![at].length).toBeLessThanOrEqual(820)
    expect(link.job![at]).toMatch(/^Error: `… .*ValueError: bad`$/)
    const url = reportIssueUrl(link)
    expect(url.length).toBeLessThanOrEqual(ISSUE_URL_MAX)
    expect(decodeURIComponent(url)).toContain('ValueError: bad')
  })
  it('counts the link the main process opens when it gives the pasted log its room (a cut error line makes the body longer)', () => {
    const p = { ...parts(lines), log: Array.from({ length: 2000 }, (_x, i) => `line ${i} ${'x'.repeat(90)}`).join('\n') }
    const body = (new URL(reportIssueUrl(linkParts(p))).searchParams.get('body') ?? '').length
    expect(issueLog(p).text.length + body).toBeLessThanOrEqual(ISSUE_MAX)
  })
  it('leaves a report without a job alone', () => {
    const p = { ...parts([]), job: undefined }
    expect(linkParts(p)).toEqual(p)
  })
})

describe('the description through redaction', () => {
  it('stays as written when it holds nothing personal', () => {
    const d = 'The picture turns black after step 12 with FLUX.2 klein.'
    expect(redact(d, { home: '/Users/bob', user: 'bob', host: 'bobs-mac', volumes: ['Work'] }).text).toBe(d)
  })
})

describe('the summary of what was hidden', () => {
  const ctx = { home: '/Users/bob', user: 'bob', host: 'bobs-mac' }
  it('counts what the description and the steps lost, besides the log', () => {
    const log = redact('nothing personal here', ctx)
    expect(hiddenSummary(log.counts)).toBe('Nothing personal found')
    const user = redactUserParts({ description: 'My file is /Users/bob/Pictures/holiday.png, write to bob@example.com.', steps: 'open /Users/bob/Secret/a.png' }, log.counts, ctx)
    expect(user.description).not.toContain('example.com')
    expect(user.steps).not.toContain('Secret')
    const summary = hiddenSummary(log.counts)
    expect(summary).toMatch(/path/)
    expect(summary).toMatch(/e-mail address/)
  })

  it('counts what the job block lost', () => {
    const counts = redact('', ctx).counts
    jobLines(failed(), 'm', meta, ctx, counts)
    expect(hiddenSummary(counts)).toMatch(/path/)
  })
})

describe('reportHeader', () => {
  const start = new Date(2026, 11, 30, 9, 7, 3).getTime()
  it('says line for one and lines for more', () => {
    expect(reportHeader(start, 1, 'Nothing personal found')).toBe('Log of the session started 2026-12-30 09:07:03, 1 line. Nothing personal found.')
    expect(reportHeader(start, 2, 'Replaced by ****: 1 path')).toBe('Log of the session started 2026-12-30 09:07:03, 2 lines. Replaced by ****: 1 path.')
  })
})

describe('shownParts', () => {
  const input = { session: 's.log', jobId: 'j1', description: 'd', steps: 's' }
  const parts: ReportParts = { header: 'h', description: 'd', steps: 's', environment: ['e'], log: 'l' }
  it('gives the parts that were shown for the same request', () => {
    expect(shownParts({ input, parts }, { ...input })).toBe(parts)
  })
  it('gives none when nothing was shown or the request changed since', () => {
    expect(shownParts(undefined, input)).toBeUndefined()
    expect(shownParts({ input, parts }, { ...input, description: 'd2' })).toBeUndefined()
    expect(shownParts({ input, parts }, { ...input, steps: '' })).toBeUndefined()
    expect(shownParts({ input, parts }, { ...input, jobId: undefined })).toBeUndefined()
    expect(shownParts({ input, parts }, { ...input, session: 'other.log' })).toBeUndefined()
  })
})

describe('jobBlock', () => {
  const model = (): { name: string; meta: typeof meta } => ({ name: 'FLUX.1 dev', meta })
  it('gives the lines of a known job', () => {
    expect(jobBlock([failed()], 'j1', model)?.[0]).toBe('Page: generate')
  })
  it('gives no job block for a job the queue does not know (removed meanwhile) or no id', () => {
    expect(jobBlock([failed()], 'gone', model)).toBeUndefined()
    expect(jobBlock([failed()], undefined, model)).toBeUndefined()
  })
  it('redacts the own name of a model', () => {
    expect(jobBlock([failed()], 'j1', () => ({ name: 'bob@example.com model', meta }))?.join('\n')).not.toContain('bob@example.com')
  })
  it('names the model by its id when it is gone', () => {
    expect(jobBlock([failed()], 'j1', () => undefined)).toContain('Model: `m`')
  })
})

describe('reportInput', () => {
  it('keeps only session, job id, description and steps as plain strings', () => {
    const input = reportInput({ session: 's.log', jobId: 'j1', description: 'd', steps: 's', name: '../../x', folder: '/etc', path: '/etc/passwd', url: 'https://evil' })
    expect(input).toEqual({ session: 's.log', jobId: 'j1', description: 'd', steps: 's' })
  })
  it('turns anything else into empty text', () => {
    expect(reportInput({ session: 5, jobId: {}, description: ['x'] })).toEqual({ session: '', jobId: undefined, description: '', steps: '' })
    expect(reportInput(undefined)).toEqual({ session: '', jobId: undefined, description: '', steps: '' })
  })
})

describe('saving the report', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'vk-report-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  const parts: ReportParts = { header: 'h', description: 'd', steps: 's', environment: ['e'], log: 'line 1\nline 2' }
  const now = new Date(2026, 11, 30, 9, 7, 3)

  it('names the file by the local date and minute', () => {
    expect(reportFileName(now)).toBe('VulKara-report-2026-12-30_09-07.txt')
  })

  it('writes the file text into the folder it is given', () => {
    const { name } = saveReport(dir, parts, now)
    expect(name).toBe('VulKara-report-2026-12-30_09-07.txt')
    expect(readFileSync(join(dir, name), 'utf8')).toBe(reportFile(parts))
  })

  it('never overwrites a file: a second and third report get " 2" and " 3"', () => {
    writeFileSync(join(dir, 'VulKara-report-2026-12-30_09-07.txt'), 'mine')
    expect(saveReport(dir, parts, now).name).toBe('VulKara-report-2026-12-30_09-07 2.txt')
    expect(saveReport(dir, parts, now).name).toBe('VulKara-report-2026-12-30_09-07 3.txt')
    expect(readFileSync(join(dir, 'VulKara-report-2026-12-30_09-07.txt'), 'utf8')).toBe('mine')
  })

  it('removes a half-written file when writing fails, and says why', () => {
    const failing = ((path: string) => { writeFileSync(path, 'half'); throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }) }) as typeof writeFileSync
    expect(() => saveReport(dir, parts, now, failing)).toThrow('disk full')
    expect(readdirSync(dir)).toEqual([])
  })

  it('a path-like value from the page has no effect on name or folder', () => {
    const input = reportInput({ session: 's', description: 'd', steps: '', name: '../../x', folder: '/etc' })
    const { name } = saveReport(dir, { ...parts, description: input.description }, now)
    expect(name).toBe('VulKara-report-2026-12-30_09-07.txt')
    expect(readdirSync(dir)).toEqual([name])
  })
})
