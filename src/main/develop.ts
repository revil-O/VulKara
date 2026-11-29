// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Entwickeln: talks to the native develop helper (native/develop.swift, one JSON per line) and runs the export queue.
import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { createInterface } from 'node:readline'
import type { DevelopSettings } from '../shared/develop'
import { uniqueName } from './scans'

type Reply = { ok: boolean; error?: string; [k: string]: any }
type Pending = { resolve: (r: Reply) => void; reject: (e: Error) => void; timer?: NodeJS.Timeout }

const RENDER_TIMEOUT_MS = 120_000
const REQUEST_TIMEOUT_MS = 30_000

export class DevelopHelper {
  private child?: ChildProcessWithoutNullStreams
  private pending = new Map<number, Pending>()
  private nextId = 1
  private cleaned = false
  /** tests shorten every request timeout with this */
  timeoutOverrideMs?: number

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

  private request(cmd: string, fields: Record<string, unknown>, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Reply> {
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

  info(path: string): Promise<Reply> { return this.ask('info', { path }) }
  auto(path: string): Promise<Reply> { return this.ask('auto', { path }) }

  /** Always a fresh file in our own folder: the helper replaces a preview's out, so never share or reuse a name. */
  preview(path: string, settings: DevelopSettings, maxSide: number): Promise<Reply & { out: string }> {
    const out = join(this.previewDir, `${randomUUID()}.jpg`)
    return this.ask('preview', { path, settings, maxSide, out }) as Promise<Reply & { out: string }>
  }

  render(path: string, settings: DevelopSettings, out: string, format: 'jpeg' | 'tiff16'): Promise<Reply> {
    return this.ask('render', { path, settings, out, format }, RENDER_TIMEOUT_MS)
  }

  stop(): void {
    const c = this.child
    this.child = undefined
    c?.kill()
    for (const [id, p] of this.pending) {
      clearTimeout(p.timer)
      p.reject(new Error('The develop helper was stopped'))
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
  items: { path: string; settings: DevelopSettings }[],
  o: ExportOptions,
): Promise<{ path: string; out?: string; error?: string }[]> {
  const results: { path: string; out?: string; error?: string }[] = []
  const ext = o.format === 'jpeg' ? 'jpg' : 'tif'
  mkdirSync(o.dir, { recursive: true })
  for (const it of items) {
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
      results.push({ path: it.path, error: (e as Error).message })
    }
    o.onProgress(results.length, items.length, false)
  }
  return results
}
