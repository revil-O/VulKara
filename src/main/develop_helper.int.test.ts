// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The Swift develop helper (native/develop.swift) against real photos. Runs only where the helper and the photos are
// (the Mac mini): VK_DEVELOP_HELPER = the built helper, VK_DEVELOP_FIXTURES = folder with the CC0 photos from
// raw.pixls.us (nikon.nef, nikon_portrait.nef, canon.cr3, sony.arw, portrait.dng, iphone.heic, notes.txt).
// Outputs go to <fixtures>/out, not the system's temp folder (large TIFFs, small internal disk on the mini).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { spawn, spawnSync, execFileSync, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { DEFAULT_SETTINGS, type DevelopSettings } from '../shared/develop'

const helperPath = process.env.VK_DEVELOP_HELPER
const fixtures = process.env.VK_DEVELOP_FIXTURES
const fx = (name: string): string => join(fixtures!, name)
const outDir = fixtures ? join(fixtures, 'out') : ''
const out = (name: string): string => join(outDir, name)

// shortcut: a minimal line client just for this test; Task 3's DevelopHelper replaces it
type Reply = Record<string, any>
class LineClient {
  private next = 1
  private waiting = new Map<number, (r: Reply) => void>()
  constructor(private proc: ChildProcessWithoutNullStreams) {
    createInterface({ input: proc.stdout }).on('line', (line) => {
      const r = JSON.parse(line) as Reply
      this.waiting.get(r.id)?.(r)
      this.waiting.delete(r.id)
    })
  }
  send(msg: Record<string, unknown>): Promise<Reply> {
    const id = this.next++
    return new Promise((resolve) => {
      this.waiting.set(id, resolve)
      this.proc.stdin.write(JSON.stringify({ id, ...msg }) + '\n')
    })
  }
  async ok(msg: Record<string, unknown>): Promise<Reply> {
    const r = await this.send(msg)
    if (!r.ok) throw new Error(r.error)
    return r
  }
  info = (path: string) => this.ok({ cmd: 'info', path })
  preview = (path: string, settings: DevelopSettings, maxSide: number, o: string) => this.ok({ cmd: 'preview', path, settings, maxSide, out: o })
  auto = (path: string) => this.ok({ cmd: 'auto', path })
  render = (path: string, settings: DevelopSettings, o: string, format: 'jpeg' | 'tiff16') =>
    this.ok({ cmd: 'render', path, settings, out: o, format })
}

// what macOS itself reads from a written file
function sips(path: string): Record<string, string> {
  const text = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', '-g', 'bitsPerSample', '-g', 'profile', '-g', 'orientation', path], { encoding: 'utf8' })
  const m: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const kv = /^\s+(\w+): (.*)$/.exec(line)
    if (kv) m[kv[1]] = kv[2].trim()
  }
  return m
}
const size = (path: string) => { const m = sips(path); return { width: Number(m.pixelWidth), height: Number(m.pixelHeight) } }
// Spotlight's image importer reads EXIF and GPS; test mode (-t) prints what it found without waiting for the index
function cameraInfo(path: string): string[] {
  const r = spawnSync('mdimport', ['-t', '-d3', path], { encoding: 'utf8' })
  return ['Latitude', 'AcquisitionModel', 'LensModel', 'ContentCreationDate'].filter((k) => new RegExp(`kMDItem${k} = `).test(r.stdout + r.stderr))
}
const ALL_INFO = ['Latitude', 'AcquisitionModel', 'LensModel', 'ContentCreationDate']

describe.skipIf(!helperPath || !fixtures)('develop helper (Core Image)', () => {
  let proc: ChildProcessWithoutNullStreams
  let h: LineClient
  beforeAll(() => {
    rmSync(outDir, { recursive: true, force: true })
    mkdirSync(outDir, { recursive: true })
    proc = spawn(helperPath!, [], { stdio: ['pipe', 'pipe', 'pipe'] })
    proc.stderr.on('data', (d) => process.stderr.write(d))
    h = new LineClient(proc)
  })
  afterAll(() => { proc?.stdin.end(); proc?.kill() })

  it('knows the camera and offers the controls the photo has', async () => {
    const i = await h.info(fx('nikon.nef'))
    expect(i).toMatchObject({ raw: true, supported: true })
    expect(i.defaults.exposure).toBeTypeOf('number')
    expect(i.defaults.temperature).toBeTypeOf('number')
    expect(i.camera).toMatch(/Z 6/)
    expect(i.width).toBeGreaterThan(i.height)
    for (const k of ['noise', 'sharpness', 'detail', 'moire', 'lensCorrection', 'highlightRecovery', 'localToneMap']) expect(i.can[k]).toBeTypeOf('boolean')
    for (const f of ['canon.cr3', 'sony.arw', 'portrait.dng']) expect(await h.info(fx(f)), f).toMatchObject({ raw: true, supported: true })
  })

  it('says no to what is not a photo, and fails clearly on a missing file', async () => {
    expect(await h.info(fx('notes.txt'))).toMatchObject({ supported: false })
    const r = await h.send({ cmd: 'info', path: fx('missing.nef') })
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/not found/i)
    expect((await h.send({ cmd: 'nonsense' })).ok).toBe(false)
  })

  it('previews small and upright', async () => {
    const p = await h.preview(fx('portrait.dng'), DEFAULT_SETTINGS, 1600, out('p.jpg'))
    expect(p.out).toBe(out('p.jpg'))
    const m = size(p.out)
    expect(Math.max(m.width, m.height)).toBeLessThanOrEqual(1600)
    expect(m.height).toBeGreaterThan(m.width)
    const n = size((await h.preview(fx('nikon_portrait.nef'), DEFAULT_SETTINGS, 1600, out('np.jpg'))).out)
    expect(n.height).toBeGreaterThan(n.width)
    // the timing goal: a 24-MP NEF, the decoded photo already held (second call)
    const first = await h.preview(fx('nikon.nef'), DEFAULT_SETTINGS, 1600, out('n.jpg'))
    const t0 = Date.now()
    const again = await h.preview(fx('nikon.nef'), { ...DEFAULT_SETTINGS, exposure: 0.5 }, 1600, out('n2.jpg'))
    const wall = Date.now() - t0
    const wb = await h.preview(fx('nikon.nef'), { ...DEFAULT_SETTINGS, temperature: 4000, shadows: 0.5, noiseLuminance: 0.8 }, 1600, out('n3.jpg'))
    console.log(`preview nikon.nef 1600: first ${first.ms} ms, again ${again.ms} ms (${wall} ms round trip), other settings ${wb.ms} ms`)
    expect(again.ms).toBeLessThanOrEqual(300)
  }, 15_000)  // the first run after quitting the app once took 5011 ms (RELEASE_TODO 2026-12-25)

  it('renders 16-bit TIFF in Display P3 and JPEG in sRGB, keeping all camera information and GPS', async () => {
    expect(cameraInfo(fx('portrait.dng'))).toEqual(ALL_INFO)
    const t = await h.render(fx('portrait.dng'), DEFAULT_SETTINGS, out('r.tif'), 'tiff16')
    const tm = sips(t.out)
    expect(tm.bitsPerSample).toBe('16')
    expect(tm.profile).toMatch(/Display P3/)
    expect(Number(tm.pixelHeight)).toBeGreaterThan(Number(tm.pixelWidth))
    expect(tm.orientation ?? '1').toMatch(/^(1|<nil>)$/)
    expect(cameraInfo(t.out)).toEqual(ALL_INFO)
    const j = await h.render(fx('portrait.dng'), DEFAULT_SETTINGS, out('r.jpg'), 'jpeg')
    expect(sips(j.out).profile).toMatch(/sRGB/)
    expect(cameraInfo(j.out)).toEqual(ALL_INFO)
  })

  it('crops on the upright picture', async () => {
    const full = size(out('r.jpg'))
    const c = size((await h.render(fx('portrait.dng'), { ...DEFAULT_SETTINGS, crop: { x: 0, y: 0, w: 0.5, h: 1 } }, out('c.jpg'), 'jpeg')).out)
    expect(Math.abs(c.width - full.width / 2)).toBeLessThanOrEqual(2)
    expect(c.height).toBe(full.height)
    const r = size((await h.preview(fx('portrait.dng'), { ...DEFAULT_SETTINGS, rotate: 90 }, 1600, out('rot.jpg'))).out)
    expect(r.width).toBeGreaterThan(r.height)
    // a cropped preview is decoded larger, so it still fills maxSide
    const q = size((await h.preview(fx('portrait.dng'), { ...DEFAULT_SETTINGS, crop: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } }, 800, out('cq.jpg'))).out)
    expect(Math.max(q.width, q.height)).toBeGreaterThan(700)
    expect(Math.max(q.width, q.height)).toBeLessThanOrEqual(800)
  })

  it('turns by quarters to exactly the swapped size, no edge pixel', async () => {
    for (const f of ['portrait.dng', 'nikon.nef', 'canon.cr3', 'sony.arw', 'iphone.heic']) {
      const full = size((await h.render(fx(f), DEFAULT_SETTINGS, out(`turn0_${f}.jpg`), 'jpeg')).out)
      for (const rotate of [90, 180, 270] as const) {
        const r = size((await h.render(fx(f), { ...DEFAULT_SETTINGS, rotate }, out(`turn${rotate}_${f}.jpg`), 'jpeg')).out)
        expect(r, `${f} ${rotate}`).toEqual(rotate === 180 ? full : { width: full.height, height: full.width })
      }
    }
  })

  it('never overwrites: not an earlier export, not the original photo', async () => {
    const hash = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex')
    const first = out('once.jpg')
    await h.render(fx('nikon.nef'), DEFAULT_SETTINGS, first, 'jpeg')
    const before = hash(first)
    const again = await h.send({ cmd: 'render', path: fx('nikon.nef'), settings: { ...DEFAULT_SETTINGS, exposure: 1 }, out: first, format: 'jpeg' })
    expect(again).toMatchObject({ ok: false, error: expect.stringMatching(/exists/) })
    expect(hash(first)).toBe(before)
    // a copy of the photo, so a broken helper could not harm the fixture
    const photo = out('own.dng')
    copyFileSync(fx('portrait.dng'), photo)
    const original = hash(photo)
    for (const msg of [
      { cmd: 'render', path: photo, settings: DEFAULT_SETTINGS, out: photo, format: 'tiff16' },
      { cmd: 'preview', path: photo, settings: DEFAULT_SETTINGS, maxSide: 800, out: join(outDir, '.', 'own.dng') },
    ]) expect(await h.send(msg)).toMatchObject({ ok: false, error: expect.stringMatching(/original/) })
    expect(hash(photo)).toBe(original)
  })

  it('suggests settings automatically', async () => {
    const a = await h.auto(fx('nikon.nef'))
    expect(a.settings).toBeTypeOf('object')
  })

  it('develops a HEIC', async () => {
    const i = await h.info(fx('iphone.heic'))
    expect(i).toMatchObject({ raw: false, supported: true })
    const p = await h.preview(fx('iphone.heic'), { ...DEFAULT_SETTINGS, exposure: 0.3, temperature: 5000, vibrance: 0.2, sharpness: 0.3 }, 800, out('h.jpg'))
    expect(Math.max(size(p.out).width, size(p.out).height)).toBeLessThanOrEqual(800)
    expect((await h.send({ cmd: 'forget' })).ok).toBe(true)
  })
})
