// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Entwickeln: talks to the native develop helper (native/develop.swift, one JSON per line) and runs the export queue.
import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, unlinkSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { DEVELOP_PHOTO, type DevelopSettings } from '../shared/develop'
import { t } from './i18n'
import { uniqueName } from './scans'

/** A photo path the pages may send: absolute, RAW or HEIC, and still there (a missing file says so, not "choose a photo"). */
export function photoPath(path: unknown): string {
  if (typeof path !== 'string' || !isAbsolute(path) || !DEVELOP_PHOTO.test(path)) throw new Error(t('main.develop.choosePhoto'))
  if (!existsSync(path)) throw new Error(t('main.develop.notFound'))
  return path
}

const isFileAt = async (p: string): Promise<boolean> => (await stat(p).catch(() => undefined))?.isFile() ?? false

/** Photos among these paths: files directly, folders one level deep (no dotfiles); sorted by name like the page (IMG_2 before IMG_10), at most `limit`, `cut` when more were there. A path that can not be read is skipped. Async: a slow network folder must not freeze the app. */
export async function photosIn(paths: string[], limit = 500): Promise<{ photos: string[]; folders: string[]; cut: boolean }> {
  const all = new Set<string>()
  const folders: string[] = []
  for (const p of paths) {
    try {
      const st = await stat(p).catch(() => undefined)
      if (st?.isDirectory()) {
        // the entry's type comes with readdir; only a symlink needs its own stat
        for (const d of await readdir(p, { withFileTypes: true })) {
          if (!DEVELOP_PHOTO.test(d.name) || d.name.startsWith('.')) continue
          const f = join(p, d.name)
          if (d.isFile() || (d.isSymbolicLink() && await isFileAt(f))) all.add(f)
        }
        folders.push(p)
      } else if (st?.isFile() && DEVELOP_PHOTO.test(p)) all.add(p)
    } catch { /* unreadable (no permission): counts as no photos */ }
  }
  const photos = [...all].sort((a, b) => basename(a).localeCompare(basename(b), undefined, { numeric: true }))
  return { photos: photos.slice(0, limit), folders, cut: photos.length > limit }
}

/** photosIn, then granting the photo files only (one write); never a folder. */
export async function grantPhotos(paths: string[], access: { grantFiles(p: string[]): void }): ReturnType<typeof photosIn> {
  const r = await photosIn(paths)
  access.grantFiles(r.photos)
  return r
}

const DROPPED_CAP = 2000
/** Remembers a path the user dropped (folders too), the oldest forgotten first; develop:expand only reads these. */
export function rememberDropped(set: Set<string>, path: string): void {
  if (!set.has(path) && set.size >= DROPPED_CAP) set.delete(set.values().next().value as string)
  set.add(path)
}

/** The paths the page names that were really dropped (at most 1000); anything else is ignored. */
export const onlyDropped = (paths: unknown, set: Set<string>): string[] =>
  Array.isArray(paths) ? paths.filter((p): p is string => typeof p === 'string' && set.has(p)).slice(0, 1000) : []

type Reply = { ok: boolean; error?: string; [k: string]: any }
type Pending = { resolve: (r: Reply) => void; reject: (e: Error) => void; timer?: NodeJS.Timeout }

// Apple Silicon values; Intel: highest measured time x2, rounded up to 10 s, never below these (docs/MEASUREMENTS.md 7dg)
const ARM = { request: 30_000, render: 120_000 }
const INTEL_MAX_MS = { request: 7_430, render: 7_050 }
export const limit = (maxMs: number, floor: number): number => Math.max(floor, Math.ceil((maxMs * 2) / 10_000) * 10_000)

export function timeoutsFor(arch: string): { request: number; render: number } {
  if (arch !== 'x64') return ARM
  return { request: limit(INTEL_MAX_MS.request, ARM.request), render: limit(INTEL_MAX_MS.render, ARM.render) }
}

export class DevelopHelper {
  private child?: ChildProcessWithoutNullStreams
  private pending = new Map<number, Pending>()
  private nextId = 1
  private cleaned = false
  /** tests shorten every request timeout with this */
  timeoutOverrideMs?: number
  private timeouts = timeoutsFor(process.arch)

  /** previewDir: the helper's own scratch folder (<dataDir>/develop/previews); args are only for tests (fake helper). */
  constructor(private binary: string, private log: (m: string) => void, private previewDir: string, private args: string[] = []) {}

  private start(): ChildProcessWithoutNullStreams {
    if (this.child) return this.child
    if (!this.cleaned) {
      // previews are throw-away: whatever an earlier run left is stale
      this.cleaned = true
      mkdirSync(this.previewDir, { recursive: true })
      for (const f of readdirSync(this.previewDir)) rmSync(join(this.previewDir, f), { force: true })
    }
    const child = spawn(this.binary, this.args, { stdio: ['pipe', 'pipe', 'pipe'] })
    this.child = child
    createInterface({ input: child.stdout }).on('line', (line) => {
      let m: Reply & { id?: number | null }
      try { m = JSON.parse(line) } catch { return this.log(`develop helper: unreadable line: ${line.slice(0, 200)}`) }
      const p = m.id == null ? undefined : this.pending.get(m.id)
      if (!p) return this.log(`develop helper: ${m.error ?? 'reply without a request'}`)
      this.pending.delete(m.id as number)
      clearTimeout(p.timer)
      p.resolve(m)
    })
    child.stderr.on('data', (d) => this.log(`develop helper: ${String(d).trim().slice(0, 500)}`))
    child.stdin.on('error', () => {}) // a dead helper is handled by 'close'
    child.on('error', (e) => this.died(child, `could not start: ${e.message}`))
    child.on('close', (code, sig) => this.died(child, `ended (${sig ?? code})`))
    return child
  }

  // Everything waiting on this process fails; the next request starts a new one.
  private died(child: ChildProcessWithoutNullStreams, why: string): void {
    if (this.child === child) this.child = undefined
    else return
    this.log(`develop helper ${why}`)
    for (const [id, p] of this.pending) {
      clearTimeout(p.timer)
      p.reject(new Error(`The develop helper ${why}`))
      this.pending.delete(id)
    }
  }

  private request(cmd: string, fields: Record<string, unknown>, timeoutMs = this.timeouts.request): Promise<Reply> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++
      let child: ChildProcessWithoutNullStreams
      try { child = this.start() } catch (e) { return reject(e as Error) }
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`The develop helper did not answer ${cmd} in time`))
        // stuck: let go of it right now, so the next request starts a fresh one instead of reusing the dying one
        if (this.child === child) this.child = undefined
        for (const [oid, p] of this.pending) {
          clearTimeout(p.timer)
          p.reject(new Error('The develop helper was restarted'))
          this.pending.delete(oid)
        }
        child.kill()
      }, this.timeoutOverrideMs ?? timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      child.stdin.write(`${JSON.stringify({ id, cmd, ...fields })}\n`)
    })
  }

  // ok:false replies become errors, so callers only see successes
  private async ask(cmd: string, fields: Record<string, unknown>, timeoutMs?: number): Promise<Reply> {
    const r = await this.request(cmd, fields, timeoutMs)
    if (!r.ok) throw new Error(r.error ?? 'The develop helper failed')
    return r
  }

  /** Deletes finished previews. Only files whose realpath is inside the preview folder; a symlink leading elsewhere is left alone (neither it nor its target is deleted). Errors only go to the log. */
  forget(paths: string[]): number {
    let n = 0
    for (const p of paths) {
      if (!isAbsolute(p)) continue
      try {
        const dir = realpathSync(this.previewDir)
        const real = realpathSync(p)
        if (!real.startsWith(dir + sep)) continue
        unlinkSync(real)
        n++
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') this.log(`develop previews: could not delete one: ${String(err).slice(0, 200)}`)
      }
    }
    return n
  }

  info(path: string): Promise<Reply> { return this.ask('info', { path }) }
  auto(path: string): Promise<Reply> { return this.ask('auto', { path }) }

  /** Always a fresh file in our own folder: the helper replaces a preview's out, so never share or reuse a name. */
  preview(path: string, settings: DevelopSettings, maxSide: number): Promise<Reply & { out: string }> {
    const out = join(this.previewDir, `${randomUUID()}.jpg`)
    return this.ask('preview', { path, settings, maxSide, out }) as Promise<Reply & { out: string }>
  }

  render(path: string, settings: DevelopSettings, out: string, format: 'jpeg' | 'tiff16'): Promise<Reply> {
    return this.ask('render', { path, settings, out, format }, this.timeouts.render)
  }

  stop(): void {
    const c = this.child
    this.child = undefined
    c?.kill()
    for (const [id, p] of this.pending) {
      clearTimeout(p.timer)
      p.reject(new Error(t('main.develop.stopped')))
      this.pending.delete(id)
    }
  }
}

export interface ExportOptions {
  dir: string
  format: 'jpeg' | 'tiff16'
  busy: () => boolean
  onProgress: (done: number, total: number, waiting: boolean) => void
  stopped: () => boolean
  pollMs?: number // wait between busy() checks; tests shorten it
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** One photo after the other; a failing photo gets its own error and the rest go on. Files never overwrite:
 *  a taken name (also a leftover .part) gets " (2)", " (3)" …. */
export async function exportPhotos(
  helper: DevelopHelper,
  items: { path: string; settings: DevelopSettings; error?: string }[],
  o: ExportOptions,
): Promise<{ path: string; out?: string; error?: string }[]> {
  const results: { path: string; out?: string; error?: string }[] = []
  const ext = o.format === 'jpeg' ? 'jpg' : 'tif'
  mkdirSync(o.dir, { recursive: true })
  for (const it of items) {
    // a photo gone or not granted: one failed result at once, the rest goes on (no wait for the queue)
    if (it.error) {
      results.push({ path: it.path, error: it.error })
      o.onProgress(results.length, items.length, false)
      continue
    }
    // pictures being generated need the machine more than we do
    while (o.busy() && !o.stopped()) {
      o.onProgress(results.length, items.length, true)
      await sleep(o.pollMs ?? 2000)
    }
    if (o.stopped()) break
    const stem = basename(it.path, extname(it.path))
    let out = ''
    try {
      out = uniqueName(o.dir, stem, ext)
      try {
        await helper.render(it.path, it.settings, out, o.format)
      } catch (e) {
        // lost a race for the name: the helper never overwrites, so take the next free one, once
        if (!/already exists/i.test((e as Error).message)) throw e
        out = uniqueName(o.dir, stem, ext)
        await helper.render(it.path, it.settings, out, o.format)
      }
      results.push({ path: it.path, out })
    } catch (e) {
      // a helper stopped mid-write leaves its <out>.part: ours, since uniqueName chose a name without one and only one export runs
      if (out) rmSync(`${out}.part`, { force: true })
      // a user stop is no failure: the photo stays without a result, like the ones after it
      if (o.stopped()) break
      results.push({ path: it.path, error: (e as Error).message })
    }
    o.onProgress(results.length, items.length, false)
  }
  return results
}
