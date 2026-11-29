// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../shared/develop'
import { DevelopHelper, exportPhotos } from './develop'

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
  it('leaves no .part behind when stopped during a photo', async () => {
    let stopped = false
    setTimeout(() => { stopped = true; helper.stop() }, 300)
    const r = await exportPhotos(helper, [item(photo('a', 'stall.NEF')), item(photo('a', 'next.NEF'))], opts({ stopped: () => stopped }))
    expect(r.length).toBe(1)
    expect(r[0].error).toBeTruthy()
    expect(readdirSync(join(root, 'out'))).toEqual([])
  })
  it('stops between photos when asked', async () => {
    let done = 0
    const r = await exportPhotos(helper, [item(photo('a', 'x.NEF')), item(photo('a', 'y.NEF'))],
      opts({ stopped: () => done >= 1, onProgress: (d: number) => (done = d) }))
    expect(r.length).toBe(1)
  })
})
