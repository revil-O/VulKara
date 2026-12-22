// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Getting models and LoRAs: downloads from Hugging Face and Civitai, files and folders of the user. The work is
// done by "main.py import_model" of the Diffusers engine; here its runs are queued (one at a time, they are
// large downloads) and their progress is passed on.

import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import type { ImportInfo, ImportJob, ImportRequest } from '@shared/api'
import type { Command } from './runtimes'
import { processEnv } from './env'
import { lineSplitter } from './tool_process'
import { engineLine, mainLanguage, t } from './i18n'
import { translate, type Key, type PlainKey } from '@shared/i18n'

export interface ImportRun {
  done: Promise<Record<string, unknown>>
  cancel(): void
}

/** Starts one run of the importer; onProgress gets its stage reports. */
export type ImportRunner = (req: ImportRequest, dryRun: boolean, onProgress: (stage: string, percent: number) => void) => ImportRun

const REASONS: Record<string, PlainKey> = {
  RepositoryNotFoundError: 'main.imports.repoNotFound',
  GatedRepoError: 'main.imports.gated',
  TokenRejected: 'main.imports.tokenRejected',
  DownloadStalled: 'main.imports.downloadStalled',
  EntryNotFoundError: 'main.imports.noSuchFile',
  FileNotFoundError: 'main.imports.pathMissing',
  LocalEntryNotFoundError: 'main.imports.hfUnreachable',
  ConnectionError: 'main.imports.serverUnreachable',
}

// The texts of CivitaiError (engines/diffusers/civitai.py) with their changing parts as groups: the file types and
// version list stay as Civitai names them. Keep in step with the Python texts; a text that matches none stays English.
const CIVITAI: [RegExp, Key, string[]][] = [
  [/^Version (.+?) can not be used: only (.+) files \(ComfyUI/, 'main.imports.civitaiOnlyFormats', ['version', 'types']],
  [/^Version (.+?) can not be used: no model file in [^(]*\(only (.+); pickle/, 'main.imports.civitaiNoFile', ['version', 'types']],
  [/^No version of this model can run on this Mac: (.+)$/, 'main.imports.civitaiNoVersion', ['list']],
  [/^This model has no downloadable versions/, 'main.imports.civitaiNoVersions', []],
  [/^Model not found on Civitai/, 'main.imports.civitaiNotFound', []],
  [/^Civitai refused the request \(HTTP (\d+)\)/, 'main.imports.civitaiRefused', ['code']],
  [/^Not a civitai\.com link: (.+)$/, 'main.imports.civitaiNotLink', ['ref']],
  [/^Could not find a model id in (.+)$/, 'main.imports.civitaiNoId', ['ref']],
  [/^Not a Civitai address: (.*)$/, 'main.imports.civitaiBadHost', ['host']],
  [/^Civitai redirected the download to an insecure address/, 'main.imports.civitaiRedirect', []],
  [/^Checksum mismatch/, 'main.imports.civitaiChecksum', []],
  [/^Civitai needs an API key for this download/, 'main.imports.civitaiNeedsKey', []],
  [/^Civitai download failed: (.+)$/, 'main.imports.civitaiDownload', ['detail']],
]

const CIVITAI_VERSION: [RegExp, Key, string[]][] = [
  [/^only (.+) files \(ComfyUI/, 'main.imports.civitaiVerOnly', ['types']],
  [/^no model file in .*\(only (.+); pickle/, 'main.imports.civitaiVerNoFile', ['types']],
  [/^model type not supported$/, 'main.imports.civitaiVerType', []],
]

// The LTX refusals of UnsupportedModel (engines/diffusers registry.py, importer.py); keep in step with the Python texts.
const LTX: [RegExp, Key, string[]][] = [
  [/^This is Lightricks' LTX-2 checkpoint for ComfyUI; VulKara runs LTX with MLX: /, 'main.imports.ltxComfy', []],
  [/^This LTX-2\.5 folder lacks (.+) \(an unfinished download\?\)$/, 'main.imports.ltx25Lacks', ['files']],
  [/^This LTX-2\.3 folder has no transformer-distilled\.safetensors /, 'main.imports.ltx23NoDistilled', []],
  [/^This (LTX-2\.[35]) repo lacks (.+)$/, 'main.imports.ltxRepoLacks', ['version', 'files']],
]

const MAX_TRANSLATED = 4000

/** The first table row that matches text, as the translated sentence; undefined when none does (or text is huge). */
function fromTable(table: [RegExp, Key, string[]][], text: string): string | undefined {
  if (text.length > MAX_TRANSLATED) return undefined
  for (const [re, key, names] of table) {
    const m = re.exec(text)
    if (m) return translate(mainLanguage().lang, key, Object.fromEntries(names.map((n, i) => [n, m[i + 1]])))
  }
}

/** Why a version in the version choice can not be used, in the app language (unknown text stays as it is). */
export function versionReason(text: string | undefined): string | undefined {
  return text && fromTable(CIVITAI_VERSION, text) || text
}

// "name (reason); name (Base: model type not supported); …" as civitai.py builds it; the reasons contain ";" and
// brackets themselves, so the items are matched by their three known reason shapes, not split at ";".
const VERSION_ITEM = /(.+?) \((only .+? files \(ComfyUI[^)]*\)|no model file in [^(]*\(only .+?; pickle[^)]*\)|[^;()]+: model type not supported)\)(; |$)/g
const translateList = (list: string): string => list.replace(VERSION_ITEM, (_m, name: string, why: string, sep: string) => {
  const [, base, rest] = /^(.+?): (model type not supported)$/.exec(why) ?? []
  return `${name} (${base ? `${base}: ${versionReason(rest)}` : versionReason(why)})${sep}`
})

/** The importer's note of a dry run in the app language; "Newer versions left out: …" carries a version list. */
function note(text: string): string {
  return text.replace(/^Newer versions left out: (.+)$/, (_m, list: string) => translate(mainLanguage().lang, 'main.imports.civitaiLeftOut', { list: translateList(list) }))
}

/** What the importer reported, as one sentence for the page. */
export function reason(code: string, message: string): string {
  // Civitai's texts carry version names the uploader chose: a huge one stays untranslated (the patterns backtrack)
  if (code === 'CivitaiError' && message.length <= MAX_TRANSLATED) {
    const text = message.trim()
    const line = fromTable(CIVITAI, text.replace(/^(No version of this model can run on this Mac: )(.+)$/, (_m, head: string, list: string) => head + translateList(list)))
    if (line) return line
  }
  const ltx = code === 'UnsupportedModel' ? fromTable(LTX, message.trim()) : undefined
  if (ltx) return ltx
  if (code === 'NotEnoughSpace') return t('main.imports.notEnoughSpace', { free: /(\d+) GB free/.exec(message)?.[1] ?? '?' })
  if (REASONS[code]) return t(REASONS[code])
  const line = message.replace(/\(Request ID:[^)]*\)/g, '').split('\n').map((l) => l.trim()).find(Boolean)
  return line || t('main.imports.failed')
}

export class ImportError extends Error {
  /** the sentence in the app language at the time of asking (undefined: the message has no translation) */
  readonly textOf?: () => string
  constructor(message: string | (() => string), readonly code: string) {
    super(typeof message === 'function' ? message() : message)
    if (typeof message === 'function') this.textOf = message
  }
}

/** A link without what must not be kept or shown: copied Civitai download links carry the user's API key
 * (?token=…), and user:password@ never belongs into a link. Only Civitai's modelVersionId stays of the query. */
export function publicRef(ref: string): string {
  let u: URL
  try {
    u = new URL(ref.trim())
  } catch {
    return ref.trim()
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return ref.trim()
  const version = u.searchParams.get('modelVersionId')
  u.username = ''
  u.password = ''
  u.hash = ''
  u.search = version ? `?modelVersionId=${encodeURIComponent(version)}` : ''
  return u.toString()
}

/** The runner that spawns the importer. command(args): how to start it, undefined without the runtime. */
export function processRunner(command: (args: string[]) => Command | undefined, env: () => Record<string, string>,
  log: (line: string) => void): ImportRunner {
  return (req, dryRun, onProgress) => {
    // option=value: a value starting with "-" stays a value and is never read as another option
    const args = ['import_model', `--source=${req.source}`, `--ref=${req.ref}`, `--quant=${req.quant ?? 'auto'}`]
    if (req.file) args.push(`--file=${req.file}`)
    if (req.name) args.push(`--name=${req.name}`)
    if (req.force) args.push('--force')
    if (dryRun) args.push('--dry-run')
    const cmd = command(args)
    if (!cmd) {
      return {
        done: Promise.reject(new ImportError(() => t('main.imports.noRuntime'), 'no_runtime')),
        cancel: () => {},
      }
    }
    const proc = spawn(cmd.command, cmd.args, { env: { ...processEnv(), ...cmd.env, ...env() } })
    let cancelled = false
    const done = new Promise<Record<string, unknown>>((resolve, reject) => {
      let stderr = ''
      let result: Record<string, unknown> | undefined
      let error: { code?: string; message?: string } | undefined
      proc.stdout.on('data', lineSplitter((line) => {
        const space = line.indexOf(' ')
        const tag = line.slice(0, space)
        if (!tag.startsWith('__import_')) return
        let payload: Record<string, unknown>
        try {
          payload = JSON.parse(line.slice(space + 1))
        } catch {
          return
        }
        if (tag === '__import_progress__') onProgress(String(payload.stage ?? ''), Number(payload.progress ?? -1))
        else if (tag === '__import_done__' || tag === '__import_info__') result = payload
        else if (tag === '__import_error__') error = payload
      }))
      proc.stderr.on('data', (data: Buffer) => {
        const text = data.toString()
        stderr = (stderr + text).slice(-2000)
        if (!dryRun) log(text)
      })
      proc.on('error', (err) => reject(new ImportError(err.message, 'failed')))
      proc.on('close', (code) => {
        if (cancelled) reject(new ImportError(t('main.status.cancelled'), 'cancelled'))
        else if (code === 0 && result) resolve(result)
        else if (error) {
          const why = String(error.code ?? ''), message = String(error.message ?? '')
          reject(new ImportError(() => reason(why, message), String(error.code ?? 'failed')))
        }
        else reject(new ImportError(stderr.trim().split('\n').pop() || `exit code ${code}`, 'failed'))
      })
    })
    return { done, cancel: () => { cancelled = true; proc.kill() } }
  }
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** What a dry run of the importer says, in the words of the app. */
export function toInfo(summary: Record<string, unknown>): ImportInfo {
  const plan = (summary.plan ?? {}) as Record<string, unknown>
  const quant = Object.values((plan.quant ?? {}) as Record<string, string>).find((q) => q && q !== 'none')
  return {
    kind: summary.type === 'lora' ? 'lora' : 'model',
    label: String(summary.label ?? summary.arch ?? ''),
    arch: typeof summary.arch === 'string' ? summary.arch : undefined,
    downloadGb: num(summary.download_gb) ?? 0,
    gated: summary.gated === true,
    fits: typeof plan.fits === 'boolean' ? plan.fits : undefined,
    minRamGb: num(plan.min_ram_gb),
    streamed: plan.streamed === true,
    textMaySwap: plan.text_may_swap === true,
    tightGb: plan.tight === true ? num(plan.encode_peak_gb) : undefined,
    quant,
    inPlace: summary.in_place === true,
    note: typeof summary.note === 'string' && summary.note ? note(summary.note) : undefined,
    triggerWords: Array.isArray(summary.trigger_words) ? (summary.trigger_words as string[]) : undefined,
    civitai: civitaiOf(summary),
  }
}

function civitaiOf(summary: Record<string, unknown>): ImportInfo['civitai'] {
  const modelId = num(summary.model_id)
  const versionId = num(summary.version_id)
  if (summary.source !== 'civitai' || !modelId || !versionId) return undefined
  const text = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)
  const versions = (Array.isArray(summary.versions) ? summary.versions as Record<string, unknown>[] : [])
    .filter((v) => num(v.id)).map((v) => ({ id: num(v.id)!, name: text(v.name), baseModel: text(v.base_model), usable: v.usable === true, reason: versionReason(text(v.reason)) }))
  return { modelId, versionId, modelName: text(summary.model_name), versionName: text(summary.version_name), versions }
}

interface Entry extends ImportJob {
  run?: ImportRun
  /** a title that follows the app language: asked again whenever the list is read */
  titleOf?: () => string
  /** the same for the reason of a failure */
  errorOf?: () => string
}

const OPEN = ['waiting', 'running']

export class ImportQueue {
  private entries: Entry[] = []
  private running?: Entry

  constructor(
    private readonly runner: ImportRunner,
    private readonly changed: () => void,
    /** something was installed; result: what the importer reported */
    private readonly installed: (result: Record<string, unknown>) => void = () => {},
  ) {}

  async inspect(req: ImportRequest): Promise<ImportInfo> {
    return toInfo(await this.runner(req, true, () => {}).done)
  }

  add(req: ImportRequest, title: string | (() => string)): string {
    const id = randomUUID()
    const titleOf = typeof title === 'function' ? title : undefined
    this.entries.push({ id, title: titleOf ? titleOf() : title as string, titleOf, request: req, state: 'waiting', stage: '', percent: -1 })
    this.changed()
    this.pump()
    return id
  }

  /** The running import is stopped, a waiting or finished one is removed. */
  cancel(id: string): void {
    const entry = this.entries.find((e) => e.id === id)
    if (!entry) return
    if (entry.state === 'running') entry.run?.cancel()
    else this.entries = this.entries.filter((e) => e !== entry)
    this.changed()
  }

  /** only: the finished imports that may go (the remote web UI's: those from the web) */
  clearFinished(only: (job: ImportJob) => boolean = () => true): void {
    this.entries = this.entries.filter((e) => OPEN.includes(e.state) || !only(e))
    this.changed()
  }

  list(): ImportJob[] {
    return this.entries.map(({ run: _run, titleOf, errorOf, ...job }) => ({ ...job, title: titleOf?.() ?? job.title, error: errorOf?.() ?? job.error }))
  }

  get busy(): boolean {
    return this.running !== undefined
  }

  cancelAll(): void {
    this.entries = this.entries.filter((e) => e.state !== 'waiting')
    this.running?.run?.cancel()
  }

  private pump(): void {
    if (this.running) return
    const entry = this.entries.find((e) => e.state === 'waiting')
    if (!entry) return
    this.running = entry
    entry.state = 'running'
    entry.stage = t('main.status.starting')
    entry.run = this.runner(entry.request, false, (stage, percent) => {
      entry.stage = engineLine(stage)
      entry.percent = percent
      this.changed()
    })
    this.changed()
    entry.run.done.then(
      (result) => {
        entry.state = 'done'
        this.installed(result)
      },
      (err: ImportError) => {
        entry.state = err.code === 'cancelled' ? 'cancelled' : 'failed'
        entry.error = err.code === 'cancelled' ? undefined : err.message
        entry.errorOf = err.code === 'cancelled' ? undefined : err.textOf
      },
    ).finally(() => {
      entry.run = undefined
      entry.stage = ''
      entry.percent = -1
      this.running = undefined
      this.changed()
      this.pump()
    })
  }
}
