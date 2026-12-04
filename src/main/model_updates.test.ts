// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hfChange, ModelUpdates, tokenOnRetry } from './model_updates'

const repo = (sha: string, weights = 'aaa') => ({
  sha, lastModified: '2026-11-30T12:00:00.000Z',
  siblings: [{ rfilename: 'README.md', size: 5 }, { rfilename: 'w.safetensors', size: 100, lfs: { sha256: weights } }],
})
const src = { ref: 'a/b', revision: 'r1', files: { 'w.safetensors': 'aaa' } }

describe('hfChange', () => {
  it('same revision: no update', () => {
    expect(hfChange(src, undefined, repo('r1', 'zzz'))).toEqual({ checkable: true })
  })
  it('new revision, only README changed: no update', () => {
    expect(hfChange(src, undefined, repo('r2'))).toEqual({ checkable: true })
  })
  it('new revision, weight file hash changed: update with ref and date', () => {
    expect(hfChange(src, undefined, repo('r2', 'bbb')).newer).toMatchObject({ ref: 'r2', date: '2026-11-30', size: 100 })
    expect(hfChange({ ...src, files: { 'gone.safetensors': 'x' } }, undefined, repo('r2')).newer?.ref).toBe('r2')
  })
  it('old single-file import: compares manifest sha256 with lfs sha256', () => {
    const old = { ref: 'a/b', file: 'w.safetensors' }
    expect(hfChange(old, 'aaa', repo('r2')).newer).toBeUndefined()
    expect(hfChange(old, 'old', repo('r2')).newer?.ref).toBe('r2')
  })
  it('old folder import without hashes: checkable false', () => {
    expect(hfChange({ ref: 'a/b' }, undefined, repo('r2'))).toEqual({ checkable: false })
  })
})

const hf = (body: unknown, status = 200, headers?: Record<string, string>) => ({ status, json: async () => body, headers: { get: (n: string) => headers?.[n] ?? null } })
const hfModel = (folder: string, manifest: object = {}) => ({ folder, manifest: { name: 'M', source: { type: 'hf', ...src }, ...manifest } })
const version = (id: number, base = 'SDXL 1.0', name = 'f.safetensors') => ({ id, name: `v${id}`, baseModel: base, publishedAt: '2026-11-20T10:00:00Z', files: [{ name }] })
const civ = { id: 9, modelVersions: [version(4, 'SDXL 1.0', 'a.gguf'), version(3, 'Pony'), version(1)] }
const make = (fetcher: (url: string) => Promise<ReturnType<typeof hf>>, file = join(mkdtempSync(join(tmpdir(), 'mu-')), 'u.json'), now = () => 1000) =>
  ({ file, u: new ModelUpdates({ fetcher, file, now }) })

describe('ModelUpdates', () => {
  it('civitai checkpoint: newer GGUF or SafeTensor version of the same base is offered', async () => {
    const urls: string[] = []
    const { u } = make(async (url) => (urls.push(url), hf(civ)))
    const r = await u.check([{ folder: '/m/c', manifest: { name: 'C', source: { type: 'civitai', model_id: 9, version_id: 1 } } }])
    expect(urls).toEqual(['https://civitai.com/api/v1/models/9'])
    expect(r.items[0]).toMatchObject({ checkable: true, source: 'civitai', current: 'v1', newer: { ref: 'https://civitai.com/models/9?modelVersionId=4', name: 'v4', date: '2026-11-20' },
      request: { source: 'civitai', ref: 'https://civitai.com/models/9?modelVersionId=4' } })
  })
  it('a LoRA is offered SafeTensor versions only', async () => {
    const { u } = make(async () => hf(civ))
    const r = await u.check([{ folder: '/m/l', manifest: { type: 'lora', source: { type: 'civitai', model_id: 9, version_id: 1 } } }])
    expect(r.items[0].newer).toBeUndefined()
  })
  it('local import with manifest.civitai is checked by model id only', async () => {
    const urls: string[] = []
    const { u } = make(async (url) => (urls.push(url), hf(civ)))
    await u.check([{ folder: '/m/l', manifest: { source: { type: 'file' }, civitai: { model_id: 9, version_id: 1 } } }])
    expect(urls).toEqual(['https://civitai.com/api/v1/models/9'])
  })
  it('manifest without source is skipped, the run goes on', async () => {
    const { u } = make(async () => hf(repo('r2', 'bbb')))
    const r = await u.check([{ folder: '/m/x', manifest: {} }, hfModel('/m/h')])
    expect(r.items.map((i) => i.asset)).toEqual(['/m/h'])
    expect(r.items[0]).toMatchObject({ source: 'hf', current: 'r1', request: { source: 'hf', ref: 'a/b' } })
    expect(r.items[0].newer?.ref).toBe('r2')
  })
  it('401 from a gated repo: checkable false, no error', async () => {
    const { u } = make(async () => hf({}, 401))
    const r = await u.check([hfModel('/m/h')])
    expect(r.items[0].checkable).toBe(false)
    expect(r.error).toBeUndefined()
  })
  it('fetch failure keeps the old cache and sets error', async () => {
    let fail = false
    const { u, file } = make(async () => { if (fail) throw new Error('offline'); return hf(repo('r2', 'bbb')) })
    await u.check([hfModel('/m/h')])
    fail = true
    const r = await u.check([hfModel('/m/h')])
    expect(r.error).toBe('no connection')
    expect(r.items[0].newer?.ref).toBe('r2')
    expect(new ModelUpdates({ fetcher: async () => hf({}), file }).status().items).toHaveLength(1)
  })
  it('shows the display name, not the folder name', async () => {
    const r = await new ModelUpdates({ fetcher: async () => ({ status: 404, json: async () => ({}) }), file: join(tmpdir(), 'mu-name.json') }).check([hfModel('/m/Tiny_SD_test', { name: 'Tiny_SD_test', display_name: ' Tiny SD test ' })])
    expect(r.items[0].name).toBe('Tiny SD test')
  })
  it('stops when the HF rate limit runs low and keeps the results so far', async () => {
    let calls = 0
    const { u } = make(async () => (calls++, hf(repo('r2', 'bbb'), 200, { ratelimit: '"api";r=10;t=56' })))
    const r = await u.check([hfModel('/m/1'), hfModel('/m/2')])
    expect(calls).toBe(1)
    expect(r.items).toHaveLength(1)
    expect(r.error).toBeTruthy()
  })
  it('dismissed version is not offered again; a newer one is', async () => {
    let sha = 'r2'
    const { u } = make(async () => hf(repo(sha, 'bbb')))
    await u.check([hfModel('/m/h')])
    expect(u.dismiss('/m/h', 'r2').items[0].newer).toBeUndefined()
    sha = 'r3'
    expect((await u.check([hfModel('/m/h')])).items[0].newer?.ref).toBe('r3')
  })
  it('old single-file import stored in another format (FP8 converted to GGUF): not checkable', async () => {
    const { u } = make(async () => hf(repo('r2')))
    const old = (file: string) => ({ source: { type: 'hf', ref: 'a/b', file: 'w.safetensors' }, sha256: 'old', file })
    const r = await u.check([hfModel('/m/gguf', old('model.gguf')), hfModel('/m/st', old('model.safetensors'))])
    expect(r.items[0]).toMatchObject({ checkable: false })
    expect(r.items[0].newer).toBeUndefined()
    expect(r.items[1].newer?.ref).toBe('r2')
  })
  it('a check where every request failed keeps the date of the last one', async () => {
    let fail = false
    let t = 1000
    const { u } = make(async () => { if (fail) throw new Error('offline'); return hf(repo('r1')) }, undefined, () => t)
    await u.check([hfModel('/m/h')])
    fail = true
    t = 2000
    const r = await u.check([hfModel('/m/h')])
    expect(r.error).toBe('no connection')
    expect(r.checkedAt).toBe(1000)
  })
  it('a check of one new model keeps the results of the others and the date of the full check', async () => {
    let t = 1000
    const urls: string[] = []
    const { u } = make(async (url) => (urls.push(url), hf(repo('r1'))), undefined, () => t)
    await u.check([hfModel('/m/a'), hfModel('/m/b')])
    t = 2000
    urls.length = 0
    const r = await u.check([hfModel('/m/c')], { only: true })
    expect(urls.length).toBe(1)
    expect(r.items.map((i) => i.asset).sort()).toEqual(['/m/a', '/m/b', '/m/c'])
    expect(r.checkedAt).toBe(1000)
  })
  it('a failed check of one new model shows its error', async () => {
    let fail = false
    const { u } = make(async () => { if (fail) throw new Error('offline'); return hf(repo('r1')) })
    await u.check([hfModel('/m/a')])
    fail = true
    expect((await u.check([hfModel('/m/b')], { only: true })).error).toBe('no connection')
  })
  it('olderThan(24h) false right after a check', async () => {
    let t = 1000
    const { u } = make(async () => hf(repo('r1')), undefined, () => t)
    expect(u.olderThan(86_400_000)).toBe(true)
    await u.check([hfModel('/m/h')])
    expect(u.olderThan(86_400_000)).toBe(false)
    t += 86_400_000
    expect(u.olderThan(86_400_000)).toBe(true)
  })
})

describe('tokenOnRetry', () => {
  const run = async (url: string, status: number) => {
    const calls: { auth?: string; redirect?: string }[] = []
    const f = tokenOnRetry(async (_u, init) => (calls.push({ auth: init.headers.Authorization, redirect: init.redirect }), { status: calls.length === 1 ? status : 200, json: async () => ({}) }), () => 'hf_x')
    await f(url)
    return calls
  }
  it('asks anonymously and retries with the token only after 401/403 from huggingface.co', async () => {
    expect(await run('https://huggingface.co/api/models/a/b', 200)).toEqual([{ auth: undefined, redirect: undefined }])
    expect(await run('https://huggingface.co/api/models/a/b', 401)).toEqual([{ auth: undefined, redirect: undefined }, { auth: 'Bearer hf_x', redirect: 'manual' }])
  })
  it('never sends a token to Civitai', async () => {
    expect(await run('https://civitai.com/api/v1/models/1', 401)).toHaveLength(1)
  })
})
