// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Scans page: what the page sends about the photos on a scan is checked here before the engine cuts them out
// (engines/diffusers/scans.py); a frame reaching past the scan is clipped there.
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { ScanAspect, ScanPhoto } from '@shared/api'
import { t } from './i18n'

const MAX_PHOTOS = 50
// no scanner makes a side this long (A3 at 2400 dpi is 40 000 px); the engine checks each frame against its scan
const MAX_SIDE = 100_000
const TURNS = [0, 90, 180, 270]
const ASPECTS: ScanAspect[] = ['found', 'a4', 'a5', 'letter', '10x15', 'square']
const isPoint = (q: unknown): boolean => Array.isArray(q) && q.length === 2 && q.every((n) => typeof n === 'number' && Number.isFinite(n))

/** The page's frames as rectangles the engine can take (its size against the scan is checked there); throws on
 *  anything else. */
export function checkPhotos(photos: unknown): ScanPhoto[] {
  if (!Array.isArray(photos) || photos.length > MAX_PHOTOS) throw new Error(t('main.scans.badFrames'))
  return photos.map((p: Record<string, unknown>) => {
    const { cx, cy, w, h, angle, turn, quad, aspect } = p ?? {}
    if (![cx, cy, w, h, angle].every((n) => typeof n === 'number' && Number.isFinite(n))) throw new Error(t('main.scans.badFrames'))
    const r = { cx, cy, w, h, angle, turn } as ScanPhoto
    if (r.w <= 0 || r.h <= 0 || r.w > MAX_SIDE || r.h > MAX_SIDE || r.cx < 0 || r.cy < 0 || Math.abs(r.angle) > 45 || !TURNS.includes(r.turn))
      throw new Error(t('main.scans.badFrames'))
    // a quadrilateral must be exactly four points (the engine checks that they make a frame); anything else is dropped
    if (Array.isArray(quad) && quad.length === 4 && quad.every(isPoint)) r.quad = quad.map(([x, y]) => [x, y])
    if (ASPECTS.includes(aspect as ScanAspect)) r.aspect = aspect as ScanAspect
    return r
  })
}

/** "<stem>.<ext>" in dir, or "<stem> (2).<ext>", (3) … : the first name where neither the file nor its "<file>.part"
 *  (a write in progress) exists. ext without the dot. */
export function uniqueName(dir: string, stem: string, ext: string): string {
  for (let n = 1; ; n++) {
    const target = join(dir, n === 1 ? `${stem}.${ext}` : `${stem} (${n}).${ext}`)
    if (!existsSync(target) && !existsSync(`${target}.part`)) return target
  }
}

/** A restored photo copied into the export folder as "<name> \u2013 <word>.png" ((2), (3) … when taken); the copy's path. */
export function exportCopy(result: string, name: string, dir: string, word: string): string {
  mkdirSync(dir, { recursive: true })
  const stem = `${basename(name)} \u2013 ${word}`
  const target = uniqueName(dir, stem, 'png')
  copyFileSync(result, target, constants.COPYFILE_EXCL)
  return target
}

const pidAlive = (pid: number): boolean => {
  try { process.kill(pid, 0); return true } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' }
}

/** The OS temp folders `vulkara-heic-<pid>` left by processes that are gone (a crash or kill skipped clear()); only
 *  this name pattern, only in tmp. */
export function removeStaleRenders(tmp: string, alive: (pid: number) => boolean = pidAlive): void {
  for (const d of readdirSync(tmp)) {
    const pid = /^vulkara-heic-(\d+)$/.exec(d)?.[1]
    if (pid && !alive(Number(pid))) rmSync(join(tmp, d), { recursive: true, force: true })
  }
}

/** Phone photos (HEIC/HEIF) as JPEG the engine can read (its runtime has no HEIC reader): rendered once by the develop
 *  helper (upright, full size, sRGB) into dir/<n>/<stem>.jpg, so the cut-out photos keep the photo's name. Finding
 *  and cutting share the file while the photo is unchanged; forget (scan removed) and clear (quit) delete them. */
// the wait for the Develop export ran out: told in its own sentence, not as an English reason in brackets
const BUSY = new Error('Develop is still exporting')

export class HeicRenders {
  private made = new Map<string, { mtime: number; folder: string; out: Promise<string> }>()
  private n = 0

  /** idle: resolves when the helper is free (no develop export running); a render started meanwhile would run into
   *  the helper's time limit and end it with the export's job. Waiting longer than idleLimitMs fails like a failed render;
   *  idle's gaveUp() then turns true, so its wait can end too. */
  constructor(private dir: string, private render: (path: string, out: string) => Promise<unknown>, private idle: (gaveUp: () => boolean) => Promise<void> = () => Promise.resolve(), private idleLimitMs = 10 * 60_000) {}

  readable(path: string): Promise<string> {
    if (!/\.hei[cf]$/i.test(path)) return Promise.resolve(path)
    const mtime = statSync(path).mtimeMs
    const had = this.made.get(path)
    if (had?.mtime === mtime) return had.out
    this.forget(path)
    const folder = join(this.dir, String(++this.n))
    const out = join(folder, `${basename(path, extname(path))}.jpg`)
    mkdirSync(folder, { recursive: true })
    const name = basename(path)
    const entry = {
      mtime, folder,
      out: this.waitIdle().then(() => this.render(path, out)).then(() => out, (e: unknown) => {
        throw new Error(e === BUSY
          ? t('main.scans.heicBusy', { name })
          : t('main.scans.heicFailed', { name, reason: (e as Error)?.message ?? String(e) }))
      }),
    }
    this.made.set(path, entry)
    // a failed render is not kept: the next try renders again
    entry.out.catch(() => { if (this.made.get(path) === entry) this.forget(path) })
    return entry.out
  }

  private waitIdle(): Promise<void> {
    let timer: NodeJS.Timeout
    let over = false
    const limit = new Promise<never>((_, no) => { timer = setTimeout(() => { over = true; no(BUSY) }, this.idleLimitMs) })
    return Promise.race([this.idle(() => over), limit]).finally(() => clearTimeout(timer))
  }

  /** The scan was removed: its rendered file goes (the folder is ours alone). */
  forget(path: string): void {
    const had = this.made.get(path)
    this.made.delete(path)
    if (had) rmSync(had.folder, { recursive: true, force: true })
  }

  clear(): void {
    this.made.clear()
    rmSync(this.dir, { recursive: true, force: true })
  }
}
