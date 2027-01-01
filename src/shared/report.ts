// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The problem report as it goes to the clipboard and to GitHub: the header, then the redacted log in a code block.
// The log itself never goes into the link: it would not fit, and the user pastes it after reading it.
import type { RadarReportInput } from './api'
import { REPO_URL } from './links'

/** GitHub takes up to 65,536 characters in an issue; the description the user writes needs some of them. */
export const ISSUE_MAX = 60_000

/** header + log as a Markdown code block (a fence longer than any run of backticks in the log). */
export function reportText(header: string, log: string): string {
  const longest = Math.max(0, ...(log.match(/`+/g) ?? []).map((r) => r.length))
  const fence = '`'.repeat(Math.max(3, longest + 1))
  return `${header}\n\n${fence}text\n${log.replace(/\n+$/, '')}\n${fence}\n`
}

/** The report for an issue: the newest lines of the log that fit, with a line saying how many were left out. */
export function issueReport(header: string, log: string, max = ISSUE_MAX): { text: string; dropped: number } {
  const full = reportText(header, log)
  if (full.length <= max) return { text: full, dropped: 0 }
  const lines = log.replace(/\n+$/, '').split('\n')
  let size = reportText(header, '').length + 80
  let keep = lines.length
  while (keep > 0 && size + lines[keep - 1].length + 1 <= max) size += lines[--keep].length + 1
  const dropped = keep
  const note = `… ${dropped} earlier ${dropped === 1 ? 'line' : 'lines'} left out (GitHub takes about 65,000 characters).`
  return { text: reportText(header, [note, ...lines.slice(keep)].join('\n')), dropped }
}

const ISSUE_TITLE = 'Problem: '

/** What the problem report holds; main fills it (already redacted), the page only shows it. Here, not in api.ts, which imports this file. */
export type ReportParts = { header: string; description: string; steps: string; environment: string[]; job?: string[]; log: string }

const NOT_GIVEN = '(not given)'
const CUT_NOTE = '… (full text in the attached report)'
const LOG_LINE = '**The log: press ⌘V here to paste it** (VulKara copied it with personal data replaced by ****), or attach the saved report file.'
/** GitHub takes about 8,000 characters in a link; the length counted is the whole encoded address. */
export const ISSUE_URL_MAX = 7500

const bullets = (lines: string[]): string => lines.map((l) => `- ${l}`).join('\n')

/** The failed job's model line (jobLines: Model: `name` (family / arch)), shown at the very top; none without a job. */
const modelLine = (job: string[] | undefined): string | undefined => job?.find((l) => l.startsWith('Model: `'))

/** The sections of the issue body: the model, description, steps, environment, the failed job (if any) and the line about the log. */
function sections(description: string, steps: string, environment: string[], job: string[] | undefined, model = modelLine(job)): string {
  return [
    ...(model ? [model] : []),
    `**What happened**\n${description.trim() || NOT_GIVEN}`,
    `**Steps to reproduce**\n${steps.trim() || NOT_GIVEN}`,
    `**Environment**\n${bullets(environment)}`,
    ...(job?.length ? [`**Failed job**\n${bullets(job)}`] : []),
    LOG_LINE,
  ].join('\n\n')
}

const head = (p: ReportParts): string => {
  const model = modelLine(p.job)
  return `${model ? `${model}\n\n` : ''}${p.header}\n\n${sections(p.description, p.steps, p.environment, p.job, '')}`
}

/** Clipboard text: header, sections and the newest log lines that fit an issue. */
export function reportBody(p: ReportParts, max = ISSUE_MAX): { text: string; dropped: number } {
  return issueReport(head(p), p.log, max)
}

/** The clipboard text for "Open on GitHub": only the log under its header line, as the issue page already holds the
 *  sections. It gets the room the prefilled body really leaves (at most ISSUE_URL_MAX, often far less): the link the
 *  main process opens (logs:openIssue, linkParts), so both together stay within ISSUE_MAX. */
export function issueLog(p: ReportParts, max = ISSUE_MAX): { text: string; dropped: number } {
  const body = new URL(reportIssueUrl(linkParts(p))).searchParams.get('body') ?? ''
  return issueReport(p.header, p.log, max - body.length)
}

/** The file text: the same, with the whole log. */
export function reportFile(p: ReportParts): string {
  return reportText(head(p), p.log)
}

const JOB_NOTE = '… (more in the attached report)'

/** The longest start of `text` (whole characters, never half a surrogate pair) that `fits` once the cut note follows;
 *  `ok` is false when not even the note alone fits. */
function shortened(text: string, fits: (t: string) => boolean): { text: string; ok: boolean } {
  const cps = Array.from(text.trim())
  const cut = (n: number): string => cps.slice(0, n).join('').trimEnd() + CUT_NOTE
  let lo = 0
  let hi = cps.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (fits(cut(mid))) lo = mid
    else hi = mid - 1
  }
  return { text: cut(lo), ok: lo > 0 || fits(CUT_NOTE) }
}

/** The new-issue page with title, description, steps, environment and job; the log never goes in. Too long for GitHub:
 *  cut only as much as needed: the description alone if that is enough; else everything to its minimum (description
 *  to the note, steps, then job lines from the end) and room given back in the order steps, description. The model
 *  line, the environment and the log line stay. */
export function reportIssueUrl(p: ReportParts, repo = REPO_URL): string {
  const model = modelLine(p.job)
  const name = model ? Array.from(model.slice('Model: `'.length, model.indexOf('`', 'Model: `'.length))).slice(0, 40).join('') : ''
  const title = `${name ? `Problem (${name}): ` : ISSUE_TITLE}${Array.from(p.description.replace(/\s+/g, ' ').trim()).slice(0, 60).join('')}`
  // the model line stays at the top even when the job lines are cut from the end
  const build = (d: string, s: string, j: string[] | undefined): string =>
    `${repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(sections(d, s, p.environment, j, model))}`
  const fits = (d: string, s: string, j: string[] | undefined): boolean => build(d, s, j).length <= ISSUE_URL_MAX
  const { description, steps, job } = p
  if (fits(description, steps, job)) return build(description, steps, job)
  const onlyD = shortened(description, (t) => fits(t, steps, job))
  if (onlyD.ok) return build(onlyD.text, steps, job)
  // too much for one part alone: all at the minimum, then give back in the order steps, job lines, description
  let d = CUT_NOTE
  let s = shortened(steps, (t) => fits(d, t, job)).text
  let j = job
  if (!fits(d, s, j) && job?.length) {
    let n = job.length
    while (n > 0 && !fits(d, s, [...job.slice(0, n - 1), JOB_NOTE])) n--
    j = [...job.slice(0, Math.max(0, n - 1)), JOB_NOTE]
  }
  const regrow = (text: string, ok: (t: string) => boolean): string => (ok(text) ? text : shortened(text, ok).text)
  s = regrow(steps, (t) => fits(d, t, j))
  d = regrow(description, (t) => fits(t, s, j))
  return build(d, s, j)
}

const RUNNERS = { vulkara: 'VulKara', comfyui: 'ComfyUI', mflux: 'mflux' } as const

/** A value of someone else in a code span, so `@user` and links stay inert in Markdown; on one line, as a blank line
 *  would end the span. */
export const inert = (s: string): string => `\`${s.replace(/`/g, '').replace(/\s+/g, ' ')}\``

/** The failed job's error line starts with this (report_context.ts jobLines). */
export const ERROR = 'Error: '
const ERROR_MAX = 800
const tail = (s: string, max: number): string => { const cps = Array.from(s); return cps.length <= max ? s : `… ${cps.slice(-max).join('').trimStart()}` }

/** The parts for the issue link: the error line only its end (where a traceback names the exception); the file and the
 *  clipboard text keep it whole, as an engine may never have written it into the log. */
export function linkParts(p: ReportParts): ReportParts {
  return p.job ? { ...p, job: p.job.map((l) => (l.startsWith(ERROR) ? ERROR + inert(tail(l.slice(ERROR.length + 1, -1), ERROR_MAX)) : l)) } : p
}

/** The radar report body (English, public repository): model, source, stage, the user's choices and the Mac, nothing else. */
export function radarReportText(r: RadarReportInput & { model: string; url: string; stage: string; mac: string; macos: string; version: string }): string {
  return [
    `Model: ${inert(r.model)}`, `Source: ${r.url.replace(/\s+/g, '')}`, `Stage: ${r.stage}`,
    `Result: ${r.result ?? '[choose]'}`, `Runner: ${r.runner ? RUNNERS[r.runner] : '[choose]'}`,
    ...(r.seconds === undefined ? [] : [`Seconds per picture: ${r.seconds}`]),
    `Mac: ${r.mac}`, `macOS: ${r.macos}`, `VulKara: ${r.version}`,
    ...(r.note ? ['', `Note: ${inert(r.note)}`] : []),
  ].join('\n') + '\n'
}

export function radarReportUrl(text: string, model: string, repo = REPO_URL): string {
  return `${repo}/issues/new?title=${encodeURIComponent(`Radar: ${model}`)}&body=${encodeURIComponent(text)}`
}
