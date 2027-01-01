// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// What the problem report adds to the log (English, for the public issue): the environment and the failed job, and
// the report saved as a file. Pure apart from writing the file: ipc.ts gathers the sources and passes them in.
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { QueuedJob, ReportRequest } from '@shared/api'
import { inert, reportFile, type ReportParts } from '@shared/report'
import type { ModelMeta } from '@shared/types'
import { CATEGORIES, MASK, redact, type RedactContext, type RedactCounts } from './log_redact'
import { stamp } from './log_sessions'


const TEXT_MAX = 100_000
const text = (v: unknown): string => (typeof v === 'string' ? v.slice(0, TEXT_MAX) : '')

/** What a page sends, as plain text and ids only: a path, a file name or an address it adds is dropped here. */
export function reportInput(raw: unknown): ReportRequest {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return { session: text(r.session), jobId: typeof r.jobId === 'string' && r.jobId ? r.jobId : undefined, description: text(r.description), steps: text(r.steps) }
}

export interface EnvSource {
  version: string
  macos: string
  /** describeMac(macModel()) */
  mac: string
  totalGb: number
  usedGb: number
  swapGb: number
  /** free bytes on the disk of the models folder; undefined when it can not be read */
  modelsFreeBytes?: number
  /** packages undefined: not installed; a version undefined: not found in the installed runtime */
  runtimes: { name: string; packages?: [string, string | undefined][] }[]
  settings: { language: string; ssdStreaming: string; comfyStreaming: boolean; stepCache: string; allowExplicit: boolean }
}

const GB = 1024 ** 3
const onOff = (b: boolean): string => (b ? 'on' : 'off')

export function environmentLines(s: EnvSource): string[] {
  const free = s.modelsFreeBytes === undefined ? 'unknown' : `${(s.modelsFreeBytes / GB).toFixed(1)} GB`
  const { language, ssdStreaming, comfyStreaming, stepCache, allowExplicit } = s.settings
  return [
    `VulKara ${s.version} · macOS ${s.macos} · ${s.mac}`,
    `Memory: ${Math.max(0, s.totalGb - s.usedGb).toFixed(1)} GB free of ${Math.round(s.totalGb)} GB, swap in use ${s.swapGb.toFixed(1)} GB`,
    `Free on the models disk: ${free}`,
    ...s.runtimes.map((r) => `${r.name}: ${r.packages ? r.packages.map(([p, v]) => `${p} ${v ?? 'unknown'}`).join(', ') : 'not installed'}`),
    `Settings: language ${language}, SSD streaming ${ssdStreaming}, ComfyUI streaming ${onOff(comfyStreaming)}, step cache ${stepCache}, allow explicit ${onOff(allowExplicit)}`,
  ]
}

const ERROR = 'Error: '
const ERROR_MAX = 800
const tail = (s: string, max: number): string => { const cps = Array.from(s); return cps.length <= max ? s : `… ${cps.slice(-max).join('').trimStart()}` }

type JobMeta = Partial<Pick<ModelMeta, 'family' | 'arch' | 'runtime' | 'kind'>>

/** Adds what one redaction hid to the report's counts (the summary names all that was hidden, not only the log's). */
const addCounts = (to: RedactCounts | undefined, from: RedactCounts): void => { if (to) for (const c of CATEGORIES) to[c] += from[c] }

/** The description and the steps redacted; what they lost is added to `counts`. */
export function redactUserParts(input: Pick<ReportRequest, 'description' | 'steps'>, counts: RedactCounts, ctx: RedactContext): { description: string; steps: string } {
  const [description, steps] = [input.description, input.steps].map((s) => { const r = redact(s, ctx); addCounts(counts, r.counts); return r.text })
  return { description, steps }
}

/** The failed job's settings: the prompt only as its length; model name, error and the engine's note redacted, on one
 *  line each and in code spans (an `@name` or `#123` of a traceback stays inert on GitHub); what they lost is added to
 *  `counts` when given. */
export function jobLines(q: QueuedJob, modelName: string, meta: JobMeta = {}, ctx: RedactContext = {}, counts?: RedactCounts): string[] {
  const j = q.job
  const hide = (s: string): string => {
    const r = redact(s, ctx)
    addCounts(counts, r.counts)
    return inert(r.text.split('\n').map((l) => l.trim()).filter(Boolean).join(' / '))
  }
  const kind = [meta.family, meta.arch].filter(Boolean).join(' / ')
  const opt = (label: string, v: unknown): string[] => (v === undefined || v === '' ? [] : [`${label} ${v}`])
  const video = meta.kind === 'video' || j.videoSeconds !== undefined || !!j.videoAuto
  return [
    `Page: ${j.page}`,
    // the user's own name for a model may hold a name or a path
    `Model: ${hide(modelName)}${kind ? ` (${kind})` : ''}`,
    ...(meta.runtime ? [`Runtime: ${meta.runtime}`] : []),
    // early, as the link drops job lines from the end; whole here, linkParts shortens it for the link only
    ...(q.error?.trim() ? [`${ERROR}${hide(q.error)}`] : []),
    `Size: ${[`${j.width}×${j.height}`, ...opt('steps', j.steps), ...opt('guidance', j.guidance), ...opt('sampler', j.sampler), ...opt('schedule', j.sigmaSchedule), `seed ${j.seed}`].join(', ')}`,
    ...(video ? [`Video: ${j.videoAuto ? 'length by the model' : `${j.videoSeconds ?? '?'} s`}, ${j.videoFps ?? 'default'} fps, ${j.width}×${j.height}`] : []),
    `LoRAs: ${j.loras?.length ?? 0}`,
    `Prompt: ${MASK} (${Array.from(j.prompt).length} characters)`,
    ...(j.note?.trim() ? [`Note: ${hide(j.note)}`] : []),
    `Started ${q.startedAt ? stamp(q.startedAt) : 'not'}, ended ${q.finishedAt ? stamp(q.finishedAt) : 'not'}`,
  ]
}

/** The job block for a job id of the queue; none for no id or a job the queue no longer has (not an error). */
export function jobBlock(jobs: QueuedJob[], id: string | undefined, model: (modelId: string) => { name: string; meta: JobMeta } | undefined, ctx: RedactContext = {}, counts?: RedactCounts): string[] | undefined {
  const q = id ? jobs.find((j) => j.job.id === id) : undefined
  if (!q) return undefined
  const m = model(q.job.modelId)
  return jobLines(q, m?.name ?? q.job.modelId, m?.meta, ctx, counts)
}

/** The parts for the issue link: the error line only its end (where a traceback names the exception); the file and the
 *  clipboard text keep it whole, as an engine may never have written it into the log. */
export function linkParts(p: ReportParts): ReportParts {
  return p.job ? { ...p, job: p.job.map((l) => (l.startsWith(ERROR) ? ERROR + inert(tail(l.slice(ERROR.length + 1, -1), ERROR_MAX)) : l)) } : p
}

/** The first line of the report: when the log started, its lines (1 line, 2 lines) and what was replaced in the whole
 *  report (log, description, steps and job). */
export const reportHeader = (start: number, lines: number, summary: string): string =>
  `Log of the session started ${stamp(start)}, ${lines} ${lines === 1 ? 'line' : 'lines'}. ${summary}.`

/** The parts the page was shown for this very request, else none: what is saved or opened is only what was seen. */
export function shownParts(shown: { input: ReportRequest; parts: ReportParts } | undefined, input: ReportRequest): ReportParts | undefined {
  const a = shown?.input
  return a && a.session === input.session && a.jobId === input.jobId && a.description === input.description && a.steps === input.steps ? shown.parts : undefined
}

const two = (n: number): string => String(n).padStart(2, '0')

/** VulKara-report-2026-12-30_09-07.txt, local time. */
export const reportFileName = (now: Date): string =>
  `VulKara-report-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}_${two(now.getHours())}-${two(now.getMinutes())}.txt`

/** Writes the report file into folder (the caller's Downloads), never over a file that is there: " 2", " 3", …;
 *  a write that fails after creating the file leaves no half file. `write` is replaceable for the test. */
export function saveReport(folder: string, parts: ReportParts, now: Date, write = writeFileSync): { name: string; path: string } {
  const base = reportFileName(now).replace(/\.txt$/, '')
  for (let n = 1; ; n++) {
    const name = n === 1 ? `${base}.txt` : `${base} ${n}.txt`
    const path = join(folder, name)
    try {
      write(path, reportFile(parts), { flag: 'wx' })
      return { name, path }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      // EEXIST: the file is someone else's, never remove it
      if (code !== 'EEXIST') rmSync(path, { force: true })
      if (code !== 'EEXIST' || n >= 999) throw err
    }
  }
}
