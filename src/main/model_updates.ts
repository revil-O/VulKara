// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Update check of installed models: does Hugging Face or Civitai offer a newer version than the one imported?
// Hugging Face: a repository counts as changed only when a weight file the import recorded has another hash now
// (a README edit is no update). Civitai: a newer version of the same model with the same base.
// No Electron in here: the fetcher, the clock and the cache file are handed in, so the logic is tested without network.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname } from 'node:path'
import type { ImportRequest, ModelUpdateItem, ModelUpdatesStatus } from '@shared/api'
import { t } from './i18n'
import { infoSource, newerVersions } from './lora_info'

type Raw = Record<string, unknown>
export interface HfSource { ref: string; file?: string | null; revision?: string; files?: Record<string, string> }
export interface HfRepo { sha: string; lastModified?: string; siblings: { rfilename: string; size?: number; lfs?: { sha256: string } }[] }
export interface Answer { status: number; json(): Promise<unknown>; headers?: { get(name: string): string | null } }

const RATE_FLOOR = 50
const HF_REF = /^[\w.-]+\/[\w.-]+$/

/** Did a weight file of the import change in the repository? Files without a recorded hash are unknown, never changed. */
export function hfChange(source: HfSource, manifestSha: string | undefined, repo: HfRepo): { checkable: boolean; newer?: ModelUpdateItem['newer'] } {
  const files = source.files && Object.keys(source.files).length ? source.files : source.file && manifestSha ? { [source.file]: manifestSha } : undefined
  if (!files) return { checkable: false }
  if (source.revision === repo.sha) return { checkable: true }
  const changed = Object.entries(files).flatMap(([name, sha]) => {
    const now = repo.siblings.find((s) => s.rfilename === name)
    return !now || (now.lfs && now.lfs.sha256 !== sha) ? [now ?? { rfilename: name }] : []
  })
  if (!changed.length) return { checkable: true }
  const size = changed.reduce((sum, f) => sum + (('size' in f && f.size) || 0), 0)
  return { checkable: true, newer: { ref: repo.sha, name: repo.sha.slice(0, 7), date: (repo.lastModified ?? '').slice(0, 10), ...(size ? { size } : {}) } }
}

/** Anonymous first; only a 401/403 from huggingface.co is asked again with the token (no redirect followed, so the header
 *  goes nowhere else). Civitai never gets one. */
export function tokenOnRetry(doFetch: (url: string, init: { headers: Record<string, string>; redirect?: 'manual' }) => Promise<Answer>, hfToken: () => string | undefined): (url: string) => Promise<Answer> {
  const headers = { 'User-Agent': 'VulKara' }
  return async (url) => {
    const res = await doFetch(url, { headers })
    const token = new URL(url).hostname === 'huggingface.co' && [401, 403].includes(res.status) ? hfToken() : undefined
    return token ? doFetch(url, { headers: { ...headers, Authorization: `Bearer ${token}` }, redirect: 'manual' }) : res
  }
}

const dismissKey = (asset: string, ref: string): string => `${asset}|${ref}`

export class ModelUpdates {
  private stored: ModelUpdatesStatus = { items: [], dismissed: [] }
  private readonly o: ConstructorParameters<typeof ModelUpdates>[0]

  constructor(o: { fetcher: (url: string) => Promise<Answer>; file: string; now?: () => number; log?: (s: string) => void }) {
    this.o = o
    try {
      const data = JSON.parse(readFileSync(o.file, 'utf8')) as ModelUpdatesStatus
      if (data && Array.isArray(data.items) && Array.isArray(data.dismissed)) this.stored = data
    } catch {
      // nothing checked yet
    }
  }

  private now(): number {
    return (this.o.now ?? Date.now)()
  }

  /** The last result with the turned-down versions left out (no network). */
  status(): ModelUpdatesStatus {
    const items = this.stored.items.map((i) => (i.newer && this.stored.dismissed.includes(dismissKey(i.asset, i.newer.ref)) ? { ...i, newer: undefined, request: undefined } : i))
    return { ...this.stored, items }
  }

  olderThan(ms: number): boolean {
    return !this.stored.checkedAt || this.now() - this.stored.checkedAt >= ms
  }

  dismiss(asset: string, ref: string): ModelUpdatesStatus {
    const key = dismissKey(asset, ref)
    if (!this.stored.dismissed.includes(key)) this.stored.dismissed.push(key)
    this.save()
    return this.status()
  }

  /** Asks the sources one model after the other; never throws. A failure keeps what was known and sets `error`.
   *  `only`: just these models (one just imported): the results of the others and the date of the last full check stay. */
  async check(assets: { folder: string; manifest: Record<string, unknown> }[], { only = false } = {}): Promise<ModelUpdatesStatus> {
    const before = new Map(this.stored.items.map((i) => [i.asset, i]))
    const items: ModelUpdateItem[] = []
    let error: string | undefined
    let stopped = false
    const answers = new Map<string, unknown>()
    for (const { folder, manifest } of assets) {
      const keep = before.get(folder)
      if (stopped) {
        if (keep) items.push(keep)
        continue
      }
      try {
        const item = await this.checkOne(folder, manifest, answers, () => { stopped = true })
        if (item) items.push(item)
      } catch (err) {
        error = (err as Error).message
        this.o.log?.(`[model updates] ${folder}: ${error}`)
        if (keep) items.push(keep)
      }
    }
    if (stopped) error = t('main.updates.rateLimit')
    // no answer at all (every request failed): the date of the last check stays
    const checkedAt = only || (error && !answers.size) ? this.stored.checkedAt : this.now()
    if (only) items.push(...this.stored.items.filter((i) => !assets.some((a) => a.folder === i.asset)))
    this.stored = { checkedAt, error, items, dismissed: this.stored.dismissed.filter((d) => items.some((i) => d.startsWith(`${i.asset}|`))) }
    this.save()
    return this.status()
  }

  private async get(url: string, answers: Map<string, unknown>, onLimit: () => void): Promise<unknown | undefined> {
    if (answers.has(url)) return answers.get(url)
    let res: Answer
    try {
      res = await this.o.fetcher(url)
    } catch {
      throw new Error(t('main.updates.noConnection'))
    }
    const left = /r=(\d+)/.exec(res.headers?.get('ratelimit') ?? '')?.[1]
    if (left !== undefined && Number(left) < RATE_FLOOR) onLimit()
    // gated, private or removed: nothing to compare, not an error
    if ([401, 403, 404].includes(res.status)) return undefined
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
    let body: unknown
    try {
      body = await res.json()
    } catch {
      throw new Error('unreadable answer')
    }
    answers.set(url, body)
    return body
  }

  private async checkOne(folder: string, manifest: Raw, answers: Map<string, unknown>, onLimit: () => void): Promise<ModelUpdateItem | undefined> {
    const source = (manifest.source ?? {}) as Raw
    // the name the app shows (display_name), else the manifest's own name, else the folder's
    const own = typeof manifest.display_name === 'string' ? manifest.display_name.trim() : ''
    const name = own || (typeof manifest.name === 'string' && manifest.name ? manifest.name : basename(folder))
    if (source.type === 'hf' && typeof source.ref === 'string' && HF_REF.test(source.ref)) {
      const s = source as unknown as HfSource
      const item: ModelUpdateItem = { asset: folder, name, source: 'hf', checkable: false, current: s.revision }
      const repo = (await this.get(`https://huggingface.co/api/models/${s.ref}?blobs=true`, answers, onLimit)) as HfRepo | undefined
      if (!repo || typeof repo.sha !== 'string' || !Array.isArray(repo.siblings)) return item
      // the stored file's hash compares only if it is the downloaded file: an FP8 file converted to GGUF has another
      const same = typeof manifest.file === 'string' && !!s.file && extname(manifest.file).toLowerCase() === extname(s.file).toLowerCase()
      const { checkable, newer } = hfChange(s, same && typeof manifest.sha256 === 'string' ? manifest.sha256 : undefined, repo)
      const request: ImportRequest = { source: 'hf', ref: s.ref, ...(s.file ? { file: s.file } : {}) }
      return { ...item, checkable, ...(newer ? { newer, request } : {}) }
    }
    const civitai = infoSource(manifest).civitai
    if (!civitai?.modelId) return undefined
    const item: ModelUpdateItem = { asset: folder, name, source: 'civitai', checkable: false }
    const model = (await this.get(`https://civitai.com/api/v1/models/${civitai.modelId}`, answers, onLimit)) as Raw | undefined
    const versions = Array.isArray(model?.modelVersions) ? (model!.modelVersions as Raw[]) : []
    const version = versions.find((v) => v.id === civitai.versionId)
    if (!version) return item
    // checkpoints come as SafeTensor or GGUF, LoRAs only as SafeTensor
    const [newer] = newerVersions(model!, version, civitai.modelId, manifest.type === 'lora' ? ['SafeTensor'] : ['SafeTensor', 'GGUF'])
    const current = typeof version.name === 'string' ? version.name : String(civitai.versionId)
    return newer
      ? { ...item, checkable: true, current, newer: { ref: newer.ref, name: newer.name ?? '', date: newer.date ?? '' }, request: { source: 'civitai', ref: newer.ref } }
      : { ...item, checkable: true, current }
  }

  private save(): void {
    try {
      mkdirSync(dirname(this.o.file), { recursive: true })
      const tmp = `${this.o.file}.tmp`
      writeFileSync(tmp, JSON.stringify(this.stored))
      renameSync(tmp, this.o.file)
    } catch (err) {
      this.o.log?.(`[model updates] could not save the result: ${(err as Error).message}`)
    }
  }
}
