// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { HeicRenders, checkPhotos, exportCopy, removeStaleRenders } from './scans'

const ok = { cx: 640, cy: 760, w: 880, h: 680, angle: 2.5, turn: 0 }

describe('checkPhotos', () => {
  it('takes rectangles inside the scan, also with a quarter turn', () => {
    expect(checkPhotos([ok, { ...ok, turn: 270, angle: -45 }])).toEqual([ok, { ...ok, turn: 270, angle: -45 }])
  })

  it('keeps only the fields of a rectangle', () => {
    expect(checkPhotos([{ ...ok, extra: 'x' }])).toEqual([ok])
  })

  it('keeps a quadrilateral and its aspect', () => {
    const quad = [[10, 10], [900, 20], [890, 700], [5, 690]]
    expect(checkPhotos([{ ...ok, quad, aspect: 'a4' }])).toEqual([{ ...ok, quad, aspect: 'a4' }])
  })

  it.each([
    ['three corners', [[1, 1], [2, 1], [2, 2]]],
    ['a corner with one number', [[1, 1], [2, 1], [2, 2], [1]]],
    ['a corner not finite', [[1, 1], [2, 1], [2, 2], [1, Number.NaN]]],
  ])('drops a quadrilateral with %s', (_, quad) => {
    expect(checkPhotos([{ ...ok, quad, aspect: 'a4' }])).toEqual([{ ...ok, aspect: 'a4' }])
  })

  it('drops an unknown aspect', () => {
    expect(checkPhotos([{ ...ok, aspect: 'huge' }])).toEqual([ok])
  })

  it.each([
    ['no list', 'x'],
    ['too many', Array.from({ length: 51 }, () => ok)],
    ['not a number', [{ ...ok, cx: 'a' }]],
    ['not finite', [{ ...ok, w: Number.POSITIVE_INFINITY }]],
    ['NaN', [{ ...ok, cy: Number.NaN }]],
    ['no width', [{ ...ok, w: 0 }]],
    ['negative height', [{ ...ok, h: -3 }]],
    ['too steep', [{ ...ok, angle: 46 }]],
    ['odd turn', [{ ...ok, turn: 45 }]],
    ['centre above', [{ ...ok, cy: -1 }]],
    ['larger than any scan', [{ ...ok, w: 1e6 }]],
  ])('refuses %s', (_, photos) => {
    expect(() => checkPhotos(photos)).toThrow()
  })

  it('leaves the check against the scan itself to the engine, which reads it anyway', () => {
    expect(checkPhotos([{ ...ok, cx: 9000 }])).toHaveLength(1)
  })
})

describe('exportCopy', () => {
  const setup = (): { dir: string; result: string } => {
    const dir = mkdtempSync(join(tmpdir(), 'vk-scans-'))
    const result = join(dir, 'result.png')
    writeFileSync(result, 'picture')
    return { dir, result }
  }

  it('copies a restored photo under its name into the folder, never over another file', () => {
    const { dir, result } = setup()
    const out = join(dir, 'out')
    expect(exportCopy(result, 'Album3_Seite12 \u2013 Foto 1', out, 'restauriert')).toBe(join(out, 'Album3_Seite12 \u2013 Foto 1 \u2013 restauriert.png'))
    expect(exportCopy(result, 'Album3_Seite12 \u2013 Foto 1', out, 'restauriert')).toBe(join(out, 'Album3_Seite12 \u2013 Foto 1 \u2013 restauriert (2).png'))
    expect(readFileSync(join(out, 'Album3_Seite12 \u2013 Foto 1 \u2013 restauriert.png'), 'utf8')).toBe('picture')
  })

  it('keeps a name with folders or dots inside the folder', () => {
    const { dir, result } = setup()
    const out = join(dir, 'out')
    expect(exportCopy(result, '../../etc/evil', out, 'restored')).toBe(join(out, 'evil \u2013 restored.png'))
    expect(existsSync(join(dir, 'etc'))).toBe(false)
  })
})

describe('HeicRenders', () => {
  const setup = (): { dir: string; photo: string; render: ReturnType<typeof vi.fn>; renders: HeicRenders } => {
    const dir = mkdtempSync(join(tmpdir(), 'vk-heic-'))
    const photo = join(dir, 'IMG_0042.HEIC')
    writeFileSync(photo, 'heic')
    // the fake helper writes the JPEG where it is told, like develop.swift render
    const render = vi.fn(async (_path: string, out: string) => writeFileSync(out, 'jpeg'))
    return { dir, photo, render, renders: new HeicRenders(join(dir, 'renders'), render) }
  }

  it('renders a HEIC once into its folder under the photo\'s own name, and the engine gets that JPEG', async () => {
    const { dir, photo, render, renders } = setup()
    const out = await renders.readable(photo)
    expect(render).toHaveBeenCalledWith(photo, out)
    expect(out.startsWith(join(dir, 'renders'))).toBe(true)
    // the cut-out photos are named after the scan file: "IMG_0042 – Foto 1.png"
    expect(basename(out)).toBe('IMG_0042.jpg')
    expect(readFileSync(out, 'utf8')).toBe('jpeg')
  })

  it('passes PNG and JPEG through untouched', async () => {
    const { dir, render, renders } = setup()
    for (const p of [join(dir, 'a.png'), join(dir, 'b.JPG'), join(dir, 'c.jpeg')]) expect(await renders.readable(p)).toBe(p)
    expect(render).not.toHaveBeenCalled()
  })

  it('reuses the rendered file for finding and cutting, also while the first render still runs', async () => {
    const { photo, render, renders } = setup()
    const [a, b] = await Promise.all([renders.readable(photo), renders.readable(photo)])
    expect(await renders.readable(photo)).toBe(a)
    expect(b).toBe(a)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('renders again when the photo changed, and drops the old file', async () => {
    const { photo, render, renders } = setup()
    const first = await renders.readable(photo)
    utimesSync(photo, new Date(), new Date(Date.now() + 60_000))
    const second = await renders.readable(photo)
    expect(render).toHaveBeenCalledTimes(2)
    expect(second).not.toBe(first)
    expect(existsSync(first)).toBe(false)
  })

  it('keeps two photos with the same name apart', async () => {
    const { dir, renders } = setup()
    const a = join(dir, 'x.heic'), b = join(mkdtempSync(join(dir, 'sub-')), 'x.heic')
    writeFileSync(a, '1')
    writeFileSync(b, '2')
    const [ra, rb] = [await renders.readable(a), await renders.readable(b)]
    expect(ra).not.toBe(rb)
    expect(readFileSync(ra, 'utf8')).toBe('jpeg')
    expect(readFileSync(rb, 'utf8')).toBe('jpeg')
  })

  it('does not keep a failed render', async () => {
    const { dir, photo } = setup()
    const render = vi.fn().mockRejectedValueOnce(new Error('helper died')).mockImplementation(async (_p: string, out: string) => writeFileSync(out, 'jpeg'))
    const r = new HeicRenders(join(dir, 'renders'), render)
    await expect(r.readable(photo)).rejects.toThrow('helper died')
    expect(await r.readable(photo)).toMatch(/IMG_0042\.jpg$/)
  })

  it('deletes the rendered file when the scan is removed, and the whole folder at quit', async () => {
    const { dir, photo, render, renders } = setup()
    const out = await renders.readable(photo)
    renders.forget(photo)
    expect(existsSync(out)).toBe(false)
    await renders.readable(photo)
    expect(render).toHaveBeenCalledTimes(2)
    renders.clear()
    expect(existsSync(join(dir, 'renders'))).toBe(false)
    expect(existsSync(photo)).toBe(true)
  })
})

describe('HeicRenders when the helper is busy or fails', () => {
  const photo = (): { dir: string; photo: string } => {
    const dir = mkdtempSync(join(tmpdir(), 'vk-heic-'))
    const p = join(dir, 'IMG_7.HEIC')
    writeFileSync(p, 'heic')
    return { dir, photo: p }
  }

  it('names the photo and the reason when the render fails', async () => {
    const { dir, photo: p } = photo()
    const r = new HeicRenders(join(dir, 'renders'), async () => { throw new Error('timed out') })
    await expect(r.readable(p)).rejects.toThrow('IMG_7.HEIC: The HEIC photo could not be prepared (timed out). Try again when Develop is not exporting anymore.')
  })

  it('waits for a running export before it renders', async () => {
    const { dir, photo: p } = photo()
    let release = (): void => {}
    const idle = new Promise<void>((res) => { release = res })
    const render = vi.fn(async (_p: string, out: string) => writeFileSync(out, 'jpeg'))
    const done = new HeicRenders(join(dir, 'renders'), render, () => idle).readable(p)
    await new Promise((r) => setTimeout(r, 20))
    expect(render).not.toHaveBeenCalled()
    release()
    expect(await done).toMatch(/IMG_7\.jpg$/)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('gives up waiting for an export that never ends: the failure text, nothing rendered, nothing kept', async () => {
    const { dir, photo: p } = photo()
    const render = vi.fn(async () => {})
    const r = new HeicRenders(join(dir, 'renders'), render, () => new Promise<void>(() => {}), 30)
    await expect(r.readable(p)).rejects.toThrow(/^IMG_7\.HEIC: The HEIC photo could not be prepared, Develop is still exporting\. Try again when it is done\.$/)
    expect(render).not.toHaveBeenCalled()
    await expect(r.readable(p)).rejects.toThrow() // not kept: the next try waits again
  })

  it('tells the wait it gave up, so a polling wait ends with it', async () => {
    const { dir, photo: p } = photo()
    let polls = 0
    const poll = async (gaveUp: () => boolean): Promise<void> => {
      while (!gaveUp()) { polls++; await new Promise((r) => setTimeout(r, 5)) }
    }
    await expect(new HeicRenders(join(dir, 'renders'), vi.fn(), poll, 30).readable(p)).rejects.toThrow(/still exporting/)
    const after = polls
    await new Promise((r) => setTimeout(r, 40))
    expect(polls).toBe(after)
  })
})

describe('removeStaleRenders', () => {
  it('deletes vulkara-heic folders of processes that are gone, and nothing else', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'vk-tmp-'))
    for (const d of ['vulkara-heic-111', 'vulkara-heic-222', 'vulkara-heic-x', 'other-111']) mkdirSync(join(tmp, d))
    removeStaleRenders(tmp, (pid) => pid === 222)
    expect(readdirSync(tmp).sort()).toEqual(['other-111', 'vulkara-heic-222', 'vulkara-heic-x'])
  })
})
