// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../shared/develop'
import { DevelopHelper, exportPhotos, grantPhotos, limit, onlyDropped, photoPath, photosIn, rememberDropped, timeoutsFor } from './develop'

const FAKE = join(__dirname, 'develop.fake-helper.mjs')
let root: string
let helper: DevelopHelper
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vk-develop-'))
  helper = new DevelopHelper(process.execPath, () => {}, join(root, 'previews'), [FAKE])
})
afterEach(() => {
  helper.stop()
  rmSync(root, { recursive: true, force: true })
})

const photo = (dir: string, name: string): string => {
  mkdirSync(join(root, dir), { recursive: true })
  const p = join(root, dir, name)
  writeFileSync(p, 'raw')
  return p
}
const opts = (extra = {}) => ({
  dir: join(root, 'out'), format: 'jpeg' as const, busy: () => false,
  onProgress: () => {}, stopped: () => false, ...extra,
})
const item = (path: string) => ({ path, settings: DEFAULT_SETTINGS })

describe('DevelopHelper', () => {
  it('answers requests by id and clears old previews at start', async () => {
    mkdirSync(join(root, 'previews'))
    writeFileSync(join(root, 'previews', 'old.jpg'), 'x')
    const a = await helper.preview('/p/a', DEFAULT_SETTINGS, 800)
    const b = await helper.preview('/p/a', DEFAULT_SETTINGS, 800)
    expect(a.out).not.toBe(b.out)
    expect(a.out.startsWith(join(root, 'previews'))).toBe(true)
    expect(readdirSync(join(root, 'previews')).sort()).toEqual([a.out, b.out].map((f: string) => f.split('/').pop()).sort())
  })
  it('forget deletes only files inside the preview folder', () => {
    mkdirSync(join(root, 'previews'))
    const inside = join(root, 'previews', 'a.jpg')
    const outside = photo('other', 'keep.jpg')
    const viaLink = join(root, 'previews', 'link.jpg')
    writeFileSync(inside, 'x')
    symlinkSync(outside, viaLink)
    expect(helper.forget([inside, outside, viaLink, join(root, 'previews', 'gone.jpg')])).toBe(1)
    expect(existsSync(inside)).toBe(false)
    expect(existsSync(outside)).toBe(true)
    expect(existsSync(viaLink)).toBe(true)
  })
  it('forget ignores relative paths', () => {
    mkdirSync(join(root, 'previews'))
    const file = join(root, 'previews', 'a.jpg')
    writeFileSync(file, 'x')
    expect(helper.forget([relative(process.cwd(), file)])).toBe(0)
    expect(existsSync(file)).toBe(true)
  })
  it('rejects a request when the helper dies and starts again for the next one', async () => {
    await expect(helper.render('/p/crash', DEFAULT_SETTINGS, join(root, 'x.jpg'), 'jpeg')).rejects.toThrow()
    await expect(helper.info('/p/a')).resolves.toMatchObject({ ok: true })
  })
})

describe('exportPhotos', () => {
  it('gives two photos of the same name from different folders two files', async () => {
    const r = await exportPhotos(helper, [item(photo('a', 'IMG_1.NEF')), item(photo('b', 'IMG_1.NEF'))], opts())
    expect(r.map((x) => x.out)).toEqual([join(root, 'out', 'IMG_1.jpg'), join(root, 'out', 'IMG_1 (2).jpg')])
  })
  it('goes on after the helper fails on one photo and starts it again', async () => {
    const r = await exportPhotos(helper, [item(photo('a', 'one.NEF')), item(photo('a', 'crash.NEF')), item(photo('a', 'three.NEF'))], opts())
    expect(r.map((x) => !!x.out)).toEqual([true, false, true])
    expect(r[1].error).toBeTruthy()
  })
  it('lets go of a stuck helper at once and goes on with a fresh one', async () => {
    helper.timeoutOverrideMs = 200
    const r = await exportPhotos(helper, [item(photo('a', 'hang.NEF')), item(photo('a', 'ok.NEF'))], opts())
    expect(r.map((x) => !!x.out)).toEqual([false, true])
    expect(r[0].error).toMatch(/in time/)
  })
  it('takes the next name when another writer was faster', async () => {
    const r = await exportPhotos(helper, [item(photo('a', 'race.NEF'))], opts())
    expect(r[0].out).toBe(join(root, 'out', 'race (2).jpg'))
  })
  it('does not reuse a name whose .part is still there', async () => {
    mkdirSync(join(root, 'out'))
    writeFileSync(join(root, 'out', 'a.jpg.part'), 'x')
    const r = await exportPhotos(helper, [item(photo('a', 'a.NEF'))], opts())
    expect(r[0].out).toBe(join(root, 'out', 'a (2).jpg'))
  })
  it('waits while pictures are made', async () => {
    let n = 0
    const calls: [number, number, boolean, boolean][] = []
    const p = photo('a', 'w.NEF')
    await exportPhotos(helper, [item(p)], opts({
      busy: () => n++ < 2, pollMs: 5,
      onProgress: (d: number, t: number, w: boolean) => calls.push([d, t, w, existsSync(join(root, 'out', 'w.jpg'))]),
    }))
    expect(calls[0]).toEqual([0, 1, true, false])
    expect(calls.filter((c) => c[2]).length).toBe(2)
    expect(calls.at(-1)).toEqual([1, 1, false, true])
  })
  it('fails a missing photo without waiting for the queue', async () => {
    const t0 = Date.now()
    const gone = join(root, 'a', 'gone.NEF')
    // the stop after 1 s only ends the wait of a broken export; a fixed one never waits
    const r = await exportPhotos(helper, [{ ...item(gone), error: 'missing' }], opts({ busy: () => true, pollMs: 5, stopped: () => Date.now() - t0 > 1000 }))
    expect(r).toEqual([{ path: gone, error: 'missing' }])
    expect(Date.now() - t0).toBeLessThan(500)
  })
  it('leaves no .part behind when stopped during a photo, and the stopped photo is no failure', async () => {
    let stopped = false
    setTimeout(() => { stopped = true; helper.stop() }, 300)
    const r = await exportPhotos(helper, [item(photo('a', 'stall.NEF')), item(photo('a', 'next.NEF'))], opts({ stopped: () => stopped }))
    // no result at all: the page lists it with the others the stop left out, never as "failed"
    expect(r).toEqual([])
    expect(readdirSync(join(root, 'out'))).toEqual([])
  })
  it('says the helper was stopped in the app language', async () => {
    const pending = helper.render(photo('a', 'stall.NEF'), DEFAULT_SETTINGS, join(root, 'x.jpg'), 'jpeg')
    setTimeout(() => helper.stop(), 100)
    await expect(pending).rejects.toThrow('Developing was stopped.')
  })
  it('counts a photo that could not be opened as failed and exports the rest', async () => {
    const r = await exportPhotos(helper, [{ ...item(photo('a', 'gone.NEF')), error: 'missing' }, item(photo('a', 'ok.NEF'))], opts())
    expect(r.map((x) => [!!x.out, x.error])).toEqual([[false, 'missing'], [true, undefined]])
  })
  it('stops between photos when asked', async () => {
    let done = 0
    const r = await exportPhotos(helper, [item(photo('a', 'x.NEF')), item(photo('a', 'y.NEF'))],
      opts({ stopped: () => done >= 1, onProgress: (d: number) => (done = d) }))
    expect(r.length).toBe(1)
  })
})

describe('photoPath', () => {
  it('tells a missing photo from a file that is no RAW or HEIC photo', () => {
    const ok = photo('a', 'ok.NEF')
    expect(photoPath(ok)).toBe(ok)
    expect(() => photoPath(join(root, 'a', 'gone.NEF'))).toThrow(/not found/)
    expect(() => photoPath(photo('a', 'notes.txt'))).toThrow('Choose a RAW or HEIC photo.')
    expect(() => photoPath('a/ok.NEF')).toThrow('Choose a RAW or HEIC photo.')
    expect(() => photoPath(42)).toThrow('Choose a RAW or HEIC photo.')
  })
})

describe('photosIn', () => {
  it('reads one folder level: photos sorted, no dotfiles, no subfolders, no other files', async () => {
    for (const n of ['b.nef', 'a.dng', 'c.CR3', '.hidden.raw', 'notes.txt']) photo('in', n)
    photo('in/sub', 'd.nef')
    const r = await photosIn([join(root, 'in')])
    expect(r.photos).toEqual(['a.dng', 'b.nef', 'c.CR3'].map((n) => join(root, 'in', n)))
    expect(r.folders).toEqual([join(root, 'in')])
    expect(r.cut).toBe(false)
  })
  it('cuts at the limit', async () => {
    for (let i = 0; i < 600; i++) photo('many', `p${String(i).padStart(3, '0')}.nef`)
    const r = await photosIn([join(root, 'many')])
    expect(r.photos).toHaveLength(500)
    expect(r.cut).toBe(true)
  })
  it('mixes files and folders, drops doubles, and skips non-photos', async () => {
    const f = photo('x', 'one.nef')
    photo('y', 'two.nef')
    const r = await photosIn([f, join(root, 'y'), f, join(root, 'x', 'gone.nef'), photo('x', 'a.txt')])
    expect(r.photos).toEqual([f, join(root, 'y', 'two.nef')])
    expect(r.folders).toEqual([join(root, 'y')])
  })
  it('counts files only: a folder named like a photo is none', async () => {
    mkdirSync(join(root, 'in', 'x.nef'), { recursive: true })
    const a = photo('in', 'a.nef')
    expect((await photosIn([join(root, 'in'), join(root, 'in', 'x.nef')])).photos).toEqual([a])
  })
  it.skipIf(process.getuid?.() === 0)('an unreadable folder does not throw and counts as no photos', async () => {
    const a = photo('ok', 'a.nef')
    photo('locked', 'b.nef')
    chmodSync(join(root, 'locked'), 0o000)
    try {
      expect((await photosIn([join(root, 'locked'), join(root, 'ok')])).photos).toEqual([a])
    } finally {
      chmodSync(join(root, 'locked'), 0o755)
    }
  })
  it('sorts by name with numbers before cutting', async () => {
    for (const n of ['IMG_10.nef', 'IMG_2.nef', 'IMG_1.nef']) photo('num', n)
    expect(await photosIn([join(root, 'num')], 2)).toEqual({ photos: ['IMG_1.nef', 'IMG_2.nef'].map((n) => join(root, 'num', n)), folders: [join(root, 'num')], cut: true })
  })
  it('an empty folder gives nothing', async () => {
    mkdirSync(join(root, 'empty'))
    expect(await photosIn([join(root, 'empty')])).toEqual({ photos: [], folders: [join(root, 'empty')], cut: false })
  })
})

describe('grantPhotos', () => {
  const fake = () => {
    const got = { files: [] as string[], folders: [] as string[] }
    return { got, access: { grantFiles: (p: string[]) => got.files.push(...p), grantFolder: (p: string) => got.folders.push(p) } }
  }
  it('grants the photo files only, never the folder', async () => {
    const a = photo('in', 'a.nef')
    photo('in', 'n.txt')
    const { got, access } = fake()
    await grantPhotos([join(root, 'in')], access)
    expect(got).toEqual({ files: [a], folders: [] })
  })
})

describe('onlyDropped', () => {
  it('keeps only paths that were dropped; an undropped folder gives no photos', async () => {
    const a = photo('in', 'a.nef')
    const set = new Set<string>()
    rememberDropped(set, join(root, 'other'))
    expect(onlyDropped([join(root, 'in'), 'x', 5], set)).toEqual([])
    expect(await photosIn(onlyDropped([join(root, 'in')], set))).toEqual({ photos: [], folders: [], cut: false })
    rememberDropped(set, join(root, 'in'))
    expect((await photosIn(onlyDropped([join(root, 'in')], set))).photos).toEqual([a])
    expect(onlyDropped('nope', set)).toEqual([])
  })
  it('forgets the oldest path when full', () => {
    const set = new Set<string>()
    for (let i = 0; i < 2001; i++) rememberDropped(set, `/p${i}`)
    expect(set.size).toBe(2000)
    expect(set.has('/p0')).toBe(false)
    expect(set.has('/p2000')).toBe(true)
  })
})

describe('limit', () => {
  it('doubles, rounds up to 10 s and stays above the floor', () => {
    expect(limit(16_000, 30_000)).toBe(40_000)
    expect(limit(15_000, 30_000)).toBe(30_000)
    expect(limit(7_430, 30_000)).toBe(30_000)
  })
})

describe('timeoutsFor', () => {
  it('Apple Silicon keeps 30 s for requests and 120 s for exports', () => {
    expect(timeoutsFor('arm64')).toEqual({ request: 30_000, render: 120_000 })
  })
  it('Intel: measured maximum x2 rounded up to 10 s, never below Apple Silicon', () => {
    // measured on the i5-7360U (docs/MEASUREMENTS.md 7dg): 7.43 s request, 7.05 s render (TIFF 16 bit)
    expect(timeoutsFor('x64')).toEqual({ request: 30_000, render: 120_000 })
  })
})
