// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { RadarEntry } from '@shared/api'
import { ModelRadar, readCapped, shortAbout, type RadarRun } from './model_radar'

const DAY = 86_400_000
const entry = (id: string, stage: RadarEntry['stage'] = 'guess'): RadarEntry => ({ id, source: 'hf', ref: id, title: id, url: '', stage })
const file = (): string => join(mkdtempSync(join(tmpdir(), 'vk-radar-')), 'radar.json')
const run = (entries: RadarEntry[], stopped: string | null = null): RadarRun => ({ checked_at: 0, entries, enums: ['Flux'], stopped })

describe('ModelRadar', () => {
  it('merges new entries with the known ones by id', async () => {
    let t = 1_000_000_000_000
    let answer = run([entry('a'), entry('b')])
    const r = new ModelRadar({ run: async () => answer, file: file(), now: () => t })
    await r.check(true, true)
    t += DAY
    answer = run([entry('b'), entry('c')])
    const s = await r.check(true, true)
    expect(s.entries.map((e) => e.id).sort()).toEqual(['a', 'b', 'c'])
    expect(s.enums).toEqual(['Flux'])
  })

  it('keeps a result of setResult over the next run', async () => {
    const t = 1_000_000_000_000
    const r = new ModelRadar({ run: async () => run([entry('a')]), file: file(), now: () => t })
    await r.check(true, true)
    r.setResult('a', { stage: 'E', reason: 'needs CUDA' })
    const s = await r.check(true, true)
    expect(s.entries[0]).toMatchObject({ stage: 'E', reason: 'needs CUDA' })
  })

  it('a curated stage of the new run wins over a kept check result', async () => {
    let answer = run([entry('a')])
    const r = new ModelRadar({ run: async () => answer, file: file(), now: () => 1_000_000_000_000 })
    await r.check(true, true)
    r.setResult('a', { stage: 'E', reason: 'no layout' })
    answer = run([entry('a', 'A')])
    const s = await r.check(true, true)
    expect(s.entries[0].stage).toBe('A')
    expect(s.entries[0].reason).toBeUndefined()
  })

  it('drops entries not seen for 60 days', async () => {
    let t = 1_000_000_000_000
    let answer = run([entry('old')])
    const r = new ModelRadar({ run: async () => answer, file: file(), now: () => t })
    await r.check(true, true)
    t += 61 * DAY
    answer = run([entry('new')])
    expect((await r.check(true, true)).entries.map((e) => e.id)).toEqual(['new'])
  })

  it('keeps the old status and says offline when the run gives no answer', async () => {
    const t = 1_000_000_000_000
    let answer: RadarRun | undefined = run([entry('a')])
    const r = new ModelRadar({ run: async () => answer, file: file(), now: () => t })
    await r.check(true, true)
    answer = undefined
    const s = await r.check(true, true)
    expect(s.stopped).toBe('offline')
    expect(s.entries).toHaveLength(1)
    expect(s.checkedAt).toBe(t)
  })

  it('asks from the last check on, and does not advance the date after a cut-short run', async () => {
    let t = 1_000_000_000_000
    const seen: number[] = []
    let stopped: string | null = null
    const r = new ModelRadar({ run: async (since) => (seen.push(since), run([], stopped)), file: file(), now: () => t })
    await r.check(true, true)
    t += DAY
    stopped = 'rate'
    await r.check(true, true)
    t += DAY
    await r.check(true, true)
    expect(seen[1]).toBe(1_000_000_000)
    expect(seen[2]).toBe(seen[1])
  })

  it('waits its normal interval after a stopped or failed run, but keeps since until a complete one', async () => {
    let t = 1_000_000_000_000
    const seen: number[] = []
    let answer: RadarRun | undefined = run([entry('a')])
    const r = new ModelRadar({ run: async (since) => (seen.push(since), answer), file: file(), now: () => t })
    await r.check(true, true)
    t += 8 * DAY
    expect(r.olderThan(7 * DAY)).toBe(true)
    answer = run([], 'rate')
    await r.check(true, true)
    expect(r.olderThan(7 * DAY)).toBe(false)
    t += DAY
    answer = undefined
    await r.check(true, true)
    expect(r.olderThan(7 * DAY)).toBe(false)
    answer = run([entry('b')])
    t += DAY
    await r.check(true, true)
    expect(seen).toEqual([1_000_000_000 - 30 * 86_400, 1_000_000_000, 1_000_000_000, 1_000_000_000])
    expect(r.status().checkedAt).toBe(t)
    t += DAY
    await r.check(true, true)
    expect(seen[4]).toBe(t / 1000 - DAY / 1000)
  })

  it('reloads from its file and does not ask again within the hour unless forced', async () => {
    const f = file()
    const t = 1_000_000_000_000
    let calls = 0
    const mk = (): ModelRadar => new ModelRadar({ run: async () => (calls++, run([entry('a')])), file: f, now: () => t })
    await mk().check(false, true)
    const again = mk()
    expect(again.status().entries).toHaveLength(1)
    await again.check(false, true)
    expect(calls).toBe(1)
    await again.check(true, true)
    expect(calls).toBe(2)
  })
})

describe('shortAbout', () => {
  it('takes the first paragraph', () => expect(shortAbout(['', 'Erster Absatz.'])).toBe('Erster Absatz.'))
  it('cuts long text at a word with an ellipsis', () => {
    const s = shortAbout([Array.from({ length: 100 }, () => 'wort').join(' ')])!
    expect(s.length).toBeLessThanOrEqual(401)
    expect(s.endsWith('…')).toBe(true)
    expect(s.slice(0, -1).trim().endsWith('wort')).toBe(true)
    expect(s.slice(0, -1).split(' ').every((w) => w === 'wort')).toBe(true)
  })
  it('is undefined without text', () => expect(shortAbout([])).toBeUndefined())
})

describe('ModelRadar.about', () => {
  const hf: RadarEntry = { ...entry('hf:a/b'), ref: 'a/b' }
  const cv: RadarEntry = { ...entry('civitai:7'), source: 'civitai', ref: null, url: 'https://civitai.com/models/7/name' }
  const setup = (entries: RadarEntry[], t = { v: 1_000_000_000_000 }): { r: ModelRadar; t: { v: number } } => ({
    r: new ModelRadar({ run: async () => run(entries), file: file(), now: () => t.v }), t,
  })
  const ready = async (entries: RadarEntry[]): Promise<ReturnType<typeof setup>> => { const s = setup(entries); await s.r.check(true, true); return s }
  const fetcher = (body: { ok?: boolean; json?: unknown; text?: string }): { f: (u: string) => Promise<{ ok: boolean; json?: unknown; text?: string }>; urls: string[] } => {
    const urls: string[] = []
    return { urls, f: async (u) => { urls.push(u); return { ok: true, ...body } } }
  }

  it('returns undefined for a README with only front matter, picture and table', async () => {
    const { r } = await ready([hf])
    const { f } = fetcher({ text: '---\nlicense: mit\n---\n![x](a.png)\n| a | b |\n|---|---|\n' })
    expect(await r.about('hf:a/b', f, true)).toBeUndefined()
  })
  it('reads the model card once and again after 30 days', async () => {
    const { r, t } = await ready([hf])
    const { f, urls } = fetcher({ text: '# Titel\n\nEin kleines Modell.' })
    expect(await r.about('hf:a/b', f, true, t.v)).toBe('Ein kleines Modell.')
    expect(urls).toEqual(['https://huggingface.co/a/b/raw/main/README.md'])
    await r.about('hf:a/b', f, true, t.v + DAY)
    expect(urls.length).toBe(1)
    await r.about('hf:a/b', f, true, t.v + 31 * DAY)
    expect(urls.length).toBe(2)
  })
  it('skips Setext headings and prefers prose to a list', async () => {
    const { r } = await ready([hf])
    const { f } = fetcher({ text: 'Flora Model\n===========\n\n- fast sampling\n- small files\n\nFeatures\n--------\n\nFlora draws soft watercolour pictures.' })
    expect(await r.about('hf:a/b', f, true)).toBe('Flora draws soft watercolour pictures.')
  })
  it('joins a card that is only a list without bullets', async () => {
    const { r } = await ready([hf])
    const { f } = fetcher({ text: '- fast sampling for portraits\n- small files for every Mac' })
    expect(await r.about('hf:a/b', f, true)).toBe('fast sampling for portraits; small files for every Mac')
  })
  it('reads a card with Windows line ends', async () => {
    const { r } = await ready([hf])
    const { f } = fetcher({ text: '---\r\nlicense: mit\r\n---\r\nFlora\r\n=====\r\n\r\nFlora draws soft watercolour pictures.' })
    expect(await r.about('hf:a/b', f, true)).toBe('Flora draws soft watercolour pictures.')
  })
  it('skips a link bar of short labels between dots', async () => {
    const { r } = await ready([hf])
    const { f } = fetcher({ text: '<p><a href="a">User guide</a> &nbsp;·&nbsp; <a href="b">中文用户指南</a> &nbsp;·&nbsp; <a href="c">ComfyUI</a></p>\n\nMOSS-Image draws pictures from long Chinese and English prompts.' })
    expect(await r.about('hf:a/b', f, true)).toBe('MOSS-Image draws pictures from long Chinese and English prompts.')
  })
  it('asks nothing for a reference that is no repository id', async () => {
    const odd: RadarEntry = { ...entry('hf:x'), ref: '../..' }
    const { r } = await ready([odd])
    const { f, urls } = fetcher({ text: 'Ein kleines Modell.' })
    expect(await r.about('hf:x', f, true)).toBeUndefined()
    expect(urls).toEqual([])
  })
  it('keeps the text over a new run', async () => {
    const { r } = await ready([hf])
    await r.about('hf:a/b', fetcher({ text: 'Ein kurzer Text.' }).f, true)
    expect((await r.check(true, true)).entries[0].about).toBe('Ein kurzer Text.')
  })
  it('reads the Civitai description as HTML', async () => {
    const { r } = await ready([cv])
    const { f, urls } = fetcher({ json: { description: '<p>Hallo <b>Welt</b></p>', nsfw: false } })
    expect(await r.about('civitai:7', f, true)).toBe('Hallo Welt')
    expect(urls).toEqual(['https://civitai.com/api/v1/models/7'])
  })
  it('hides an NSFW Civitai model in safe mode', async () => {
    const { r } = await ready([cv])
    expect(await r.about('civitai:7', fetcher({ json: { description: 'x', nsfw: true } }).f, true)).toBeUndefined()
  })
  it('applies safe mode to a cached NSFW text, both ways', async () => {
    const { r } = await ready([cv])
    const { f, urls } = fetcher({ json: { description: 'Text', nsfw: true } })
    expect(await r.about('civitai:7', f, false)).toBe('Text')
    expect(await r.about('civitai:7', f, true)).toBeUndefined()
    expect(await r.about('civitai:7', f, false)).toBe('Text')
    expect(urls.length).toBe(1)
  })
  it('skips badge lines, rules and headings', async () => {
    const { r } = await ready([hf])
    const md = '[![b](a.png)](http://l)\n\n---\n\n## Überschrift\n\nDas ist echter Text.'
    expect(await r.about('hf:a/b', fetcher({ text: md }).f, true)).toBe('Das ist echter Text.')
  })
  it('skips a link bar of a model card (links split by &nbsp; and |)', async () => {
    const { r } = await ready([hf])
    const md = '<p align="center">\n    🤖 <a href="https://x.cn/m">ModelScope</a>&nbsp;&nbsp;|\n    &nbsp;&nbsp;🤗 <a href="https://huggingface.co/a/b">HuggingFace</a>&nbsp;&nbsp;|\n    &nbsp;&nbsp;📑 <a href="https://x.ai/blog">Blog</a>\n</p>\n\n## Introduction\n\nWe are excited to open-source a model.'
    expect(await r.about('hf:a/b', fetcher({ text: md }).f, true)).toBe('We are excited to open-source a model.')
  })
  it('keeps a paragraph with &nbsp; (as a space) and drops only the table rows of a paragraph', async () => {
    const { r } = await ready([hf])
    expect(await r.about('hf:a/b', fetcher({ text: 'A model&nbsp;for fast pictures.' }).f, true)).toBe('A model for fast pictures.')
    const { r: r2 } = await ready([hf])
    expect(await r2.about('hf:a/b', fetcher({ text: 'A model for pictures.\nLinks: a | b\nIt is small.' }).f, true)).toBe('A model for pictures. It is small.')
  })
  it('joins the wrapped lines of the first real paragraph of a model card (MOSS-Image-Base head)', async () => {
    const { r } = await ready([hf])
    const md = '---\nlicense: apache-2.0\n---\n# MOSS-Image-Base\n\n<div align="center">\n  <p>\n    <a href="https://h/a"><img alt="x" src="a.svg"></a>\n    &nbsp;\n    <a href="https://h/b"><img alt="y" src="b.svg"></a>\n  </p>\n</div>\n\n[Hugging Face](u)&nbsp;·&nbsp;[ModelScope](u) | ComfyUI\n\nUser guide\n\nMOSS-Image is a text-to-image model that\nturns a short prompt into a picture and\nfollows long instructions well.\n\nSecond paragraph here.'
    expect(await r.about('hf:a/b', fetcher({ text: md }).f, true)).toBe('MOSS-Image is a text-to-image model that turns a short prompt into a picture and follows long instructions well.')
  })
  it('skips a paragraph of fewer than 3 words', async () => {
    const { r } = await ready([hf])
    expect(await r.about('hf:a/b', fetcher({ text: 'ComfyUI\n\nUser guide\n\nA real sentence follows.' }).f, true)).toBe('A real sentence follows.')
  })
  it('gives no description for the stock Comfy-Org card', async () => {
    const co: RadarEntry = { ...entry('hf:Comfy-Org/X'), source: 'comfy-org', ref: 'Comfy-Org/X' }
    const { r } = await ready([co])
    expect(await r.about('hf:Comfy-Org/X', fetcher({ text: '# X\n\nRepackaged model files for ComfyUI.\n' }).f, true)).toBeUndefined()
  })
  it('does not store a 429, but stores a 404 as empty', async () => {
    const { r } = await ready([hf])
    let n = 0
    const f = async (): Promise<{ ok: boolean; status: number }> => { n++; return { ok: false, status: n < 3 ? 429 : 404 } }
    expect(await r.about('hf:a/b', f, true)).toBeUndefined()
    expect(r.status().entries[0].about).toBeUndefined()
    expect(await r.about('hf:a/b', f, true)).toBeUndefined()
    expect(n).toBe(2)
    expect(await r.about('hf:a/b', f, true)).toBeUndefined()
    expect(r.status().entries[0].about).toBe('')
    await r.about('hf:a/b', f, true)
    expect(n).toBe(3)
  })
  it('is undefined for mflux, a failing fetch and an unknown id', async () => {
    const { r } = await ready([{ ...entry('mflux:1'), source: 'mflux' }, hf])
    const { f, urls } = fetcher({ text: 'x' })
    expect(await r.about('mflux:1', f, true)).toBeUndefined()
    expect(urls).toEqual([])
    expect(await r.about('nope', f, true)).toBeUndefined()
    expect(await r.about('hf:a/b', async () => { throw new Error('offline') }, true)).toBeUndefined()
    expect(await r.about('hf:a/b', async () => ({ ok: false }), true)).toBeUndefined()
  })
})

describe('ModelRadar.size', () => {
  const co: RadarEntry = { ...entry('hf:Comfy-Org/Comfy-Tatami'), source: 'comfy-org', ref: 'Comfy-Org/Comfy-Tatami' }
  const cv: RadarEntry = { ...entry('civitai:7'), source: 'civitai', ref: null, url: 'https://civitai.com/models/7/name' }
  const ready = async (entries: RadarEntry[]): Promise<ModelRadar> => {
    const r = new ModelRadar({ run: async () => run(entries), file: file(), now: () => 1_000_000_000_000 })
    await r.check(true, true)
    return r
  }
  const fetcher = (body: { ok?: boolean; status?: number; json?: unknown }): { f: (u: string) => Promise<{ ok: boolean; status?: number; json?: unknown }>; urls: string[] } => {
    const urls: string[] = []
    return { urls, f: async (u) => { urls.push(u); return { ok: true, ...body } } }
  }

  it('reads usedStorage of a Hugging Face repository and keeps it 30 days', async () => {
    const r = await ready([co])
    const { f, urls } = fetcher({ json: { usedStorage: 29873558436 } })
    const t = 1_000_000_000_000
    expect(await r.size('hf:Comfy-Org/Comfy-Tatami', f, t)).toEqual({ bytes: 29873558436, kind: 'repo' })
    expect(urls).toEqual(['https://huggingface.co/api/models/Comfy-Org/Comfy-Tatami?expand[]=usedStorage'])
    expect(await r.size('hf:Comfy-Org/Comfy-Tatami', f, t + DAY)).toEqual({ bytes: 29873558436, kind: 'repo' })
    expect(urls.length).toBe(1)
    expect(r.status().entries[0].sizeBytes).toBe(29873558436)
    await r.size('hf:Comfy-Org/Comfy-Tatami', f, t + 31 * DAY)
    expect(urls.length).toBe(2)
  })
  it('sums the files of the newest Civitai version', async () => {
    const r = await ready([cv])
    const { f, urls } = fetcher({ json: { modelVersions: [{ files: [{ sizeKB: 1 }, { sizeKB: 2.5 }] }, { files: [{ sizeKB: 999 }] }] } })
    expect(await r.size('civitai:7', f)).toEqual({ bytes: 3.5 * 1024, kind: 'files' })
    expect(urls).toEqual(['https://civitai.com/api/v1/models/7'])
  })
  it('returns undefined and stores nothing for 404, 429, {} and a body without a number', async () => {
    for (const body of [{ ok: false, status: 404 }, { ok: false, status: 429 }, { json: {} }, { json: { usedStorage: 'big' } }, { json: { usedStorage: -1 } }, { json: { usedStorage: 0 } }, {}]) {
      const r = await ready([co])
      expect(await r.size('hf:Comfy-Org/Comfy-Tatami', fetcher(body).f)).toBeUndefined()
      expect(r.status().entries[0].sizeBytes).toBeUndefined()
      expect(r.status().entries[0].sizeAt).toBeUndefined()
    }
    const r = await ready([co])
    expect(await r.size('hf:Comfy-Org/Comfy-Tatami', async () => { throw new Error('offline') })).toBeUndefined()
  })
  it('does not fetch for mflux, an unknown id or a ref that is no repository', async () => {
    const r = await ready([{ ...entry('mflux:1'), source: 'mflux' }, { ...co, id: 'hf:x', ref: '../etc' }])
    const { f, urls } = fetcher({ json: { usedStorage: 1 } })
    expect(await r.size('mflux:1', f)).toBeUndefined()
    expect(await r.size('hf:x', f)).toBeUndefined()
    expect(await r.size('nope', f)).toBeUndefined()
    expect(urls).toEqual([])
  })
  it('asks again for a size only 10 minutes after a failure', async () => {
    const r = await ready([co])
    const t = 1_000_000_000_000
    const { f, urls } = fetcher({ ok: false, status: 429 })
    expect(await r.size('hf:Comfy-Org/Comfy-Tatami', f, t)).toBeUndefined()
    expect(await r.size('hf:Comfy-Org/Comfy-Tatami', f, t + 9 * 60_000)).toBeUndefined()
    expect(urls.length).toBe(1)
    const ok = fetcher({ json: { usedStorage: 7 } })
    expect(await r.size('hf:Comfy-Org/Comfy-Tatami', ok.f, t + 10 * 60_000)).toEqual({ bytes: 7, kind: 'repo' })
    expect(await r.size('hf:Comfy-Org/Comfy-Tatami', async () => { throw new Error('offline') }, t + 21 * 60_000)).toEqual({ bytes: 7, kind: 'repo' })
  })
  it('blocks only an entry whose size was really asked for', async () => {
    const r = await ready([{ ...entry('mflux:1'), source: 'mflux' }])
    await r.size('mflux:1', fetcher({}).f)
    expect((r as unknown as { sizeMiss: Map<string, number> }).sizeMiss.size).toBe(0)
  })
  it('reads description and size of a Civitai model from one answer', async () => {
    const r = await ready([cv])
    const { f, urls } = fetcher({ json: { description: '<p>A model for nice pictures of cats.</p>', modelVersions: [{ files: [{ sizeKB: 2 }] }] } })
    const [about, size] = await Promise.all([r.about('civitai:7', f, false), r.size('civitai:7', f)])
    expect(about).toContain('cats')
    expect(size).toEqual({ bytes: 2048, kind: 'files' })
    expect(urls).toEqual(['https://civitai.com/api/v1/models/7'])
  })
  it('keeps the size when a later check refreshes the entry', async () => {
    const r = await ready([co])
    await r.size('hf:Comfy-Org/Comfy-Tatami', fetcher({ json: { usedStorage: 5 } }).f)
    expect((await r.check(true, true)).entries[0].sizeBytes).toBe(5)
  })
})

describe('readCapped', () => {
  const stream = (chunks: string[]): ReadableStream<Uint8Array> => new ReadableStream({
    start(c) {
      for (const x of chunks) c.enqueue(new TextEncoder().encode(x))
      c.close()
    },
  })
  it('reads a short body whole and cuts a long one at the cap', async () => {
    expect(await readCapped(stream(['ab', 'cd']), 10)).toEqual({ text: 'abcd', cut: false })
    expect(await readCapped(stream(['abcdef', 'ghijkl']), 8)).toEqual({ text: 'abcdefgh', cut: true })
    expect(await readCapped(null)).toEqual({ text: '', cut: false })
  })
})
