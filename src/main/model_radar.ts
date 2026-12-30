// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The model radar's cache: what the Python run (engines/diffusers/radar.py) found, merged with earlier runs.
// No Electron in here: the run, the clock and the file are handed in, so the logic is tested without network.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { RadarEntry, RadarStatus } from '@shared/api'
import { htmlToParagraphs, markdownToParagraphs } from './lora_info'

export interface RadarRun { checked_at: number; entries: RadarEntry[]; enums: string[]; stopped: string | null }

const DAY = 86_400_000
export const KEEP_MS = 60 * DAY
const MIN_GAP = 3_600_000
const ABOUT_TTL = 30 * DAY
const SIZE_RETRY = 10 * 60_000

export type AboutFetch = (url: string) => Promise<{ ok: boolean; status?: number; json?: unknown; text?: string }>

/** README paragraphs worth showing: soft-wrapped lines joined, no headings (# or underlined), rules, badge or link-bar
 *  leftovers, nothing under 3 words ("ComfyUI", "User guide"); for Comfy-Org the stock "Repackaged … ComfyUI" sentence
 *  is no description. A block that is only a list comes after the prose, its points joined with "; ". */
function cardParagraphs(md: string, source?: string): string[] {
  const blocks = md.replace(/\r\n?/g, '\n').replace(/^---\n[\s\S]*?\n---\n?/, '').replace(/```[\s\S]*?```/g, '').replace(/^[ \t]*#{1,6}[ \t].*$/gm, '')
    .replace(/^[^\n]*\S[^\n]*\n[ \t]*(?:=+|-+)[ \t]*$/gm, '') // Setext heading: a line underlined with === or ---
    .replace(/&nbsp;/g, ' ').split(/\n[ \t]*\n/)
    // a line with | is a table row or a link bar: only that line goes, the rest of its paragraph stays
    .map((block) => markdownToParagraphs(block.split('\n').filter((l) => !l.includes('|')).join('\n'))
      .map((l) => l.replace(/\[\]\([^)]*\)/g, '').trim()).filter(Boolean))
  const list = (lines: string[]): boolean => lines.length > 0 && lines.every((l) => l.startsWith('• '))
  const text = (lines: string[]): string => (list(lines) ? lines.map((l) => l.slice(2)).join('; ') : lines.join(' ')).trim()
  // a link bar of an HTML header: short labels between dots ("User guide · 中文用户指南 · ComfyUI")
  const linkBar = (p: string): boolean => { const parts = p.split(/\s+[·•|]\s+/); return parts.length >= 3 && parts.every((x) => x.split(/\s+/).length <= 3) }
  return [...blocks.filter((b) => !list(b)), ...blocks.filter(list)].map(text)
    .filter((p) => /\p{L}/u.test(p) && p.split(/\s+/).length >= 3 && !linkBar(p) && !(source === 'comfy-org' && /^Repackaged\b.*ComfyUI/i.test(p)))
}

/** A Hugging Face repository id ("owner/name"): only such a ref goes into a URL. */
const HF_REPO = /^(?!\.)[\w.-]+\/(?!\.)[\w.-]+$/

/** Model card and Civitai answers are read up to this size: a huge or endless answer is not read whole. */
export const ABOUT_MAX_BYTES = 256 * 1024

/** At most `max` bytes of a response body as text; `cut` when the body was longer (the rest is not read). */
export async function readCapped(body: ReadableStream<Uint8Array> | null, max = ABOUT_MAX_BYTES): Promise<{ text: string; cut: boolean }> {
  if (!body) return { text: '', cut: false }
  const reader = body.getReader()
  const parts: Uint8Array[] = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return { text: new TextDecoder().decode(Buffer.concat(parts)), cut: false }
    parts.push(value)
    n += value.length
    if (n > max) {
      await reader.cancel()
      return { text: new TextDecoder().decode(Buffer.concat(parts).subarray(0, max)), cut: true }
    }
  }
}

/** The first paragraph, at most `max` characters, cut at a word with an ellipsis. */
export function shortAbout(paragraphs: string[], max = 400): string | undefined {
  const p = paragraphs.find((x) => x.trim())?.trim()
  if (!p) return undefined
  if (p.length <= max) return p
  const cut = p.slice(0, max)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).trimEnd()}…`
}

export class ModelRadar {
  private stored: RadarStatus = { entries: [], enums: [] }
  /** when the size of an entry last failed (404, 429, no answer): not asked again for 10 minutes */
  private sizeMiss = new Map<string, number>()
  /** answers being fetched: description and size of a Civitai model read the same one */
  private pending = new Map<string, ReturnType<AboutFetch>>()
  private readonly o: { run: (since: number, enums: string[], safe: boolean) => Promise<RadarRun | undefined>; file: string; now?: () => number; log?: (s: string) => void }

  constructor(o: ModelRadar['o']) {
    this.o = o
    try {
      const data = JSON.parse(readFileSync(o.file, 'utf8')) as RadarStatus
      if (data && Array.isArray(data.entries) && Array.isArray(data.enums)) this.stored = data
    } catch {
      // never run yet
    }
  }

  private now(): number {
    return (this.o.now ?? Date.now)()
  }

  status(): RadarStatus {
    return this.stored
  }

  olderThan(ms: number): boolean {
    const last = this.stored.attemptedAt ?? this.stored.checkedAt
    return !last || this.now() - last >= ms
  }

  /** One run; never throws. Without an answer (offline, timeout, crash) the old status stays and says `offline`. */
  async check(force: boolean, safe: boolean): Promise<RadarStatus> {
    if (!force && !this.olderThan(MIN_GAP)) return this.stored
    const since = Math.floor((this.stored.checkedAt ?? this.now() - KEEP_MS / 2) / 1000)
    let run: RadarRun | undefined
    try {
      run = await this.o.run(since, this.stored.enums, safe)
    } catch (err) {
      this.o.log?.(`[radar] ${(err as Error).message}`)
    }
    if (!run) {
      this.stored = { ...this.stored, stopped: 'offline', attemptedAt: this.now() }
      return this.save()
    }
    const now = this.now()
    const old = new Map(this.stored.entries.map((e) => [e.id, e]))
    const seen = new Set<string>()
    const fresh = run.entries.map((e) => {
      seen.add(e.id)
      // a result the user's check set stays over the run's guess, but not over a curated stage (A/B)
      const kept = old.get(e.id)
      return { ...e, ...(kept?.about !== undefined ? { about: kept.about, aboutAt: kept.aboutAt, aboutNsfw: kept.aboutNsfw } : {}), ...(kept?.sizeBytes !== undefined ? { sizeBytes: kept.sizeBytes, sizeKind: kept.sizeKind, sizeAt: kept.sizeAt } : {}), ...(kept && (kept.stage === 'C' || kept.stage === 'E') && e.stage !== 'A' && e.stage !== 'B' ? { stage: kept.stage, plan: kept.plan, reason: kept.reason } : {}), checkedAt: now }
    })
    const entries = [...fresh, ...this.stored.entries.filter((e) => !seen.has(e.id))].filter((e) => now - (e.checkedAt ?? 0) < KEEP_MS)
    // a run cut short did not see everything since `since`: the date stays, the next run covers the gap again
    this.stored = { checkedAt: run.stopped ? this.stored.checkedAt : now, attemptedAt: now, ...(run.stopped ? { stopped: run.stopped } : {}), entries, enums: run.enums }
    return this.save()
  }

  setResult(id: string, r: { stage: 'C' | 'E'; plan?: unknown; reason?: string }): RadarStatus {
    this.stored = { ...this.stored, entries: this.stored.entries.map((e) => (e.id === id ? { ...e, stage: r.stage, plan: r.plan, reason: r.reason } : e)) }
    return this.save()
  }

  /** One fetch of a URL at a time: a second caller while it runs gets the same answer. */
  private once(url: string, fetch: AboutFetch): ReturnType<AboutFetch> {
    let p = this.pending.get(url)
    if (!p) {
      p = fetch(url).finally(() => this.pending.delete(url))
      this.pending.set(url, p)
    }
    return p
  }

  /**
   * The short description of the model card, fetched when the info window opens and kept 30 days (also an empty one).
   * The URLs come only from the stored entry. Saves quietly: no `radar:changed`.
   */
  async about(id: string, fetch: AboutFetch, safe: boolean, now = Date.now()): Promise<string | undefined> {
    const e = typeof id === 'string' ? this.stored.entries.find((x) => x.id === id) : undefined
    if (!e) return undefined
    const shown = (t: string | undefined, nsfw?: boolean): string | undefined => (safe && nsfw ? undefined : t || undefined)
    if (e.about !== undefined && e.aboutAt !== undefined && now - e.aboutAt < ABOUT_TTL) return shown(e.about, e.aboutNsfw)
    let text: string | undefined
    let nsfw: boolean | undefined
    try {
      if (e.source === 'hf' || e.source === 'comfy-org') {
        if (!e.ref || !HF_REPO.test(e.ref)) return undefined
        const r = await fetch(`https://huggingface.co/${e.ref}/raw/main/README.md`)
        if (r.ok && typeof r.text === 'string') text = shortAbout(cardParagraphs(r.text, e.source))
        else if (r.status !== 404) return undefined // transient (429, 5xx, 401/403): ask again next time
      } else if (e.source === 'civitai') {
        const n = /\/models\/(\d+)/.exec(e.url)?.[1]
        if (!n) return undefined
        const r = await this.once(`https://civitai.com/api/v1/models/${n}`, fetch)
        const m = r.ok && r.json && typeof r.json === 'object' ? (r.json as { description?: unknown; nsfw?: unknown }) : undefined
        if (!m) return undefined
        nsfw = m.nsfw === true
        text = shortAbout(htmlToParagraphs(String(m.description ?? '')))
      } else return undefined
    } catch (err) {
      this.o.log?.(`[radar] no description: ${(err as Error).message}`)
      return undefined
    }
    this.stored = { ...this.stored, entries: this.stored.entries.map((x) => (x.id === id ? { ...x, about: text ?? '', aboutAt: now, ...(nsfw ? { aboutNsfw: true } : {}) } : x)) }
    this.save()
    return shown(text, nsfw)
  }

  /**
   * The size shown in the info window: the whole Hugging Face repository (usedStorage) or the files of the newest Civitai version.
   * Fetched when the window opens, kept 30 days; after a failure it is not asked again for 10 minutes (only in memory). Saves quietly: no `radar:changed`.
   */
  async size(id: string, fetch: AboutFetch, now = Date.now()): Promise<{ bytes: number; kind: 'repo' | 'files' } | undefined> {
    const e = typeof id === 'string' ? this.stored.entries.find((x) => x.id === id) : undefined
    if (!e) return undefined
    if (e.sizeBytes !== undefined && e.sizeKind && e.sizeAt !== undefined && now - e.sizeAt < ABOUT_TTL) return { bytes: e.sizeBytes, kind: e.sizeKind }
    if (now - (this.sizeMiss.get(id) ?? -Infinity) < SIZE_RETRY) return undefined
    let got: { bytes: number; kind: 'repo' | 'files' } | undefined
    let asked = false
    try {
      if (e.source === 'hf' || e.source === 'comfy-org') {
        if (!e.ref || !HF_REPO.test(e.ref)) return undefined
        asked = true
        const r = await fetch(`https://huggingface.co/api/models/${e.ref}?expand[]=usedStorage`)
        const n = r.ok && r.json && typeof r.json === 'object' ? (r.json as { usedStorage?: unknown }).usedStorage : undefined
        if (typeof n === 'number' && Number.isFinite(n) && n > 0) got = { bytes: n, kind: 'repo' }
      } else if (e.source === 'civitai') {
        const n = /\/models\/(\d+)/.exec(e.url)?.[1]
        if (!n) return undefined
        asked = true
        const r = await this.once(`https://civitai.com/api/v1/models/${n}`, fetch)
        const files = r.ok && r.json && typeof r.json === 'object' ? (r.json as { modelVersions?: { files?: { sizeKB?: unknown }[] }[] }).modelVersions?.[0]?.files : undefined
        if (Array.isArray(files)) {
          const kb = files.reduce((a, f) => a + (typeof f?.sizeKB === 'number' && Number.isFinite(f.sizeKB) && f.sizeKB > 0 ? f.sizeKB : 0), 0)
          if (kb > 0) got = { bytes: kb * 1024, kind: 'files' }
        }
      }
    } catch (err) {
      this.o.log?.(`[radar] no size: ${(err as Error).message}`)
    }
    if (!got) {
      if (asked) this.sizeMiss.set(id, now)
      return undefined
    }
    this.sizeMiss.delete(id)
    const { bytes, kind } = got
    this.stored = { ...this.stored, entries: this.stored.entries.map((x) => (x.id === id ? { ...x, sizeBytes: bytes, sizeKind: kind, sizeAt: now } : x)) }
    this.save()
    return got
  }

  private save(): RadarStatus {
    try {
      mkdirSync(dirname(this.o.file), { recursive: true })
      const tmp = `${this.o.file}.tmp`
      writeFileSync(tmp, JSON.stringify(this.stored))
      renameSync(tmp, this.o.file)
    } catch (err) {
      this.o.log?.(`[radar] could not save the result: ${(err as Error).message}`)
    }
    return this.stored
  }
}
