// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import type { ModelUpdateItem, RadarEntry, RadarModel } from '@shared/api'
import type { Asset } from '@shared/types'
import { t } from '../i18n'
import { canCheck, canImport, checkable, checkResult, factLine, freeName, importEntry, infoFacts, meaning, meaningText, reportInput, sourceLink, sourceKind, groupRadar, groupUpdates, isUpdating, radarInstalled, radarKey, radarResult, rowFacts, routeRadarAction, findEntry, licenceWord, refreshedModel, settleUpdates, showUpdatesHint, sourceNote, stageBadge } from './model_radar_ui'

const entry = (source: RadarEntry['source'], extra: Partial<RadarEntry> = {}): RadarEntry =>
  ({ id: source + ':x', source, ref: 'a/b', title: 'x', url: 'u', stage: 'unknown', ...extra })

const u = (asset: string) => ({ asset, ref: 'r-' + asset })

describe('radar cards', () => {
  it('has a badge for every stage', () => {
    for (const s of ['A', 'B', 'C', 'D', 'E', 'guess', 'unknown'] as const) {
      const b = stageBadge(s)
      expect(b.key).toBe(`models.radar.stage.${s}`)
      expect(['good', 'tested', 'warn', 'bad', 'dim']).toContain(b.tone)
    }
    // B (tested on 24 GB) is recommended too, but not the same as A (measured on 16 GB)
    expect([stageBadge('A').tone, stageBadge('B').tone]).toEqual(['good', 'tested'])
  })
  it('offers the check only for Diffusers repositories on Hugging Face without a curated or checked stage', () => {
    const d = { library: 'diffusers' }
    expect(canCheck(entry('hf', d))).toBe(true)
    expect(canCheck(entry('hf', { ...d, stage: 'guess' }))).toBe(true)
    expect(canCheck(entry('hf', { library: 'diffusion-single-file' }))).toBe(false)
    expect(canCheck(entry('hf', { library: 'gguf' }))).toBe(false)
    expect(canCheck(entry('hf'))).toBe(false)
    expect(canCheck(entry('comfy-org', d))).toBe(false)
    expect(canCheck(entry('civitai'))).toBe(false)
    expect(canCheck(entry('mflux'))).toBe(false)
    expect(canCheck(entry('hf', { ...d, ref: null }))).toBe(false)
    for (const stage of ['A', 'B', 'C', 'E'] as const) expect(canCheck(entry('hf', { ...d, stage }))).toBe(false)
  })
  it('maps a dry run to stage C and only the engine\'s "not supported" to stage E', () => {
    const info = { kind: 'model' } as never
    expect(radarResult(info)).toEqual({ stage: 'C', plan: info })
    expect(radarResult(new Error("Error invoking remote method 'imports:inspect': UnsupportedModel: no layout")))
      .toEqual({ stage: 'E', reason: 'no layout' })
  })
  it('leaves the entry alone when the request itself failed', () => {
    expect(radarResult(new Error("Error invoking remote method 'imports:inspect': Error: getaddrinfo ENOTFOUND")))
      .toEqual({ error: 'getaddrinfo ENOTFOUND' })
    expect(radarResult(new Error("Error invoking remote method 'imports:inspect': GatedRepoError: 401"))).toEqual({ error: '401' })
  })
  it('knows an installed Hugging Face model by its source', () => {
    const a = { type: 'model', source: { type: 'hf', ref: 'a/b' } } as Asset
    expect(radarInstalled(entry('hf'), [a])).toBe(true)
    expect(radarInstalled(entry('hf', { ref: 'c/d' }), [a])).toBe(false)
    expect(radarInstalled(entry('civitai'), [a])).toBe(false)
  })
})

describe('updates', () => {
  it('names the new version after the old one and the date, numbering collisions', () => {
    expect(freeName('Foo', '2026-12-01', [])).toBe('Foo (2026-12-01)')
    expect(freeName('Foo', '2026-12-01', ['Foo (2026-12-01)'])).toBe('Foo (2026-12-01) 2')
    expect(freeName('Foo', '2026-12-01', ['Foo (2026-12-01)', 'Foo (2026-12-01) 2'])).toBe('Foo (2026-12-01) 3')
  })
  it('groups checkable updates and the models that cannot be checked', () => {
    const item = (asset: string, extra: Partial<ModelUpdateItem> = {}): ModelUpdateItem =>
      ({ asset, name: asset, source: 'hf', checkable: true, ...extra })
    const newer = { ref: 'r', name: 'n', date: '2026-12-01' }
    const g = groupUpdates([
      item('a', { newer, request: { source: 'hf', ref: 'r' } }), item('b'), item('c', { checkable: false }), item('d', { newer, request: { source: 'hf', ref: 'r' } }), item('e', { newer, request: { source: 'hf', ref: 'r' } }),
    ], ['d|r'])
    expect(g.open.map((i) => i.asset)).toEqual(['a', 'e'])
    expect(g.unchecked.map((i) => i.asset)).toEqual(['c'])
  })
  it('shows the hint only until it was seen', () => {
    expect(showUpdatesHint(false)).toBe(true)
    expect(showUpdatesHint(true)).toBe(false)
  })
})

describe('after an update import', () => {
  it('offers to remove the old model only when the import finished', () => {
    const jobs = [{ id: '1', state: 'done' }, { id: '2', state: 'failed' }, { id: '3', state: 'cancelled' }, { id: '4', state: 'running' }]
    expect(settleUpdates({ 1: u('/m/a'), 2: u('/m/b'), 3: u('/m/c'), 4: u('/m/d') }, jobs)).toEqual({ offer: [u('/m/a')], over: ['1', '2', '3'] })
  })
  it('hands back the version to turn down for the old model of a finished update', () => {
    expect(settleUpdates({ 1: u('/m/a') }, [{ id: '1', state: 'done' }]).offer).toEqual([{ asset: '/m/a', ref: 'r-/m/a' }])
  })
  it('counts a model as being updated while its update import is pending', () => {
    expect(isUpdating({ 1: u('/m/a') }, '/m/a')).toBe(true)
    expect(isUpdating({ 1: u('/m/a') }, '/m/b')).toBe(false)
    expect(isUpdating({}, '/m/a')).toBe(false)
  })
  it('drops an import that was cleared from the list without an offer', () => {
    expect(settleUpdates({ 9: u('/m/x') }, [])).toEqual({ offer: [], over: ['9'] })
  })
})

describe('groupRadar', () => {
  const hf = (ref: string, stage: RadarEntry['stage'], created: string, title = ref.split('/')[1]): RadarEntry =>
    ({ id: 'hf:' + ref, source: 'hf', ref, title, url: 'https://huggingface.co/' + ref, stage, created })
  const other = (source: RadarEntry['source'], id: string, title: string, stage: RadarEntry['stage'], created: string, ref: string | null = null): RadarEntry =>
    ({ id, source, ref, title, url: 'u', stage, created })

  it('makes one key per model name', () => {
    expect(radarKey('MOSS-Image-Base')).toBe(radarKey('MOSS-Image'))
    expect(radarKey('MOSS-Image')).toBe(radarKey('MOSS-Image-SFT'))
    expect(radarKey('MiniMax H3 Image')).toBe(radarKey('MiniMax H3'))
    expect(radarKey('Qwen-Image-2.1')).toBe('qwen-2-1')
    expect(radarKey('FLUX.1-dev')).not.toBe(radarKey('FLUX.1-schnell'))
    expect(radarKey('Qwen-Image')).not.toBe(radarKey('Qwen-Image-2.1'))
    expect(radarKey('FIBO 2')).toBe(radarKey('Fibo-2.0'))
    expect(radarKey('Model 10')).toBe('model-10')
  })

  it('counts copies of other accounts and keeps the maker as the only source', () => {
    const g = groupRadar([
      hf('greybeardtt/Qwen-Image-2.1', 'guess', '2026-12-01T02:14:39.000Z'),
      hf('Thunerboy/Qwen-Image-2.1', 'C', '2026-11-30T22:08:53.000Z'),
      hf('darkneighbor667/Qwen-Image-2.1', 'guess', '2026-11-29T01:18:44.000Z'),
      hf('Qwen/Qwen-Image-2.1', 'guess', '2026-09-14T03:47:26.000Z'),
    ])
    expect(g).toHaveLength(1)
    expect(g[0].copies).toBe(3)
    expect(g[0].sources.map((e) => e.ref)).toEqual(['Qwen/Qwen-Image-2.1'])
    expect(g[0].original?.ref).toBe('Qwen/Qwen-Image-2.1')
    expect(g[0].stage).toBe('C')
    expect(g[0].lead.ref).toBe('Thunerboy/Qwen-Image-2.1')
    expect(g[0].entries).toHaveLength(4)
  })

  it('puts MOSS from Hugging Face, Comfy-Org and mflux together', () => {
    const g = groupRadar([
      hf('OpenMOSS-Team/MOSS-Image-Base', 'guess', '2026-10-11T06:49:17.000Z'),
      other('comfy-org', 'hf:Comfy-Org/MOSS-Image', 'MOSS-Image', 'B', '2026-10-16T12:42:32.000Z', 'Comfy-Org/MOSS-Image'),
      other('mflux', 'mflux:MOSS-Image-SFT', 'MOSS-Image-SFT', 'guess', '2026-10-27T02:53:33Z'),
    ])
    expect(g).toHaveLength(1)
    expect(g[0].sources).toHaveLength(3)
    expect(g[0].copies).toBe(0)
    expect(g[0].stage).toBe('B')
    expect(g[0].name).toBe('MOSS-Image')
  })

  it('puts MiniMax from Comfy-Org and Civitai together', () => {
    const g = groupRadar([
      other('comfy-org', 'hf:Comfy-Org/MiniMax-H3', 'MiniMax-H3', 'D', '2026-07-30T22:36:12.000Z', 'Comfy-Org/MiniMax-H3'),
      other('civitai', 'civitai:base:MiniMax H3', 'MiniMax H3', 'unknown', '2026-11-26T07:31:02.441Z'),
      other('civitai', 'civitai:base:MiniMax H3 Image', 'MiniMax H3 Image', 'unknown', '2026-11-27T00:18:08.190Z'),
    ])
    expect(g).toHaveLength(1)
    expect(g[0].sources).toHaveLength(3)
    expect(g[0].original).toBeUndefined()
  })

  it('takes the oldest Hugging Face entry as the original when no account fits', () => {
    const g = groupRadar([
      hf('zx11223344/pony-v7-base', 'guess', '2026-11-25T00:00:00.000Z'),
      hf('purplesmartai/pony-v7-base', 'guess', '2026-11-20T00:00:00.000Z'),
    ])
    expect(g[0].original?.ref).toBe('purplesmartai/pony-v7-base')
    expect(g[0].copies).toBe(1)
  })

  it('keeps a Civitai-only model', () => {
    const g = groupRadar([other('civitai', 'civitai:base:LTXV 2.5', 'LTXV 2.5', 'unknown', '2026-11-27T23:17:13.874Z')])
    expect(g).toHaveLength(1)
    expect(g[0].sources).toHaveLength(1)
    expect(g[0].lead.source).toBe('civitai')
  })

  it('orders by stage, then newest first', () => {
    const g = groupRadar([
      other('civitai', 'civitai:base:Old', 'Old', 'unknown', '2026-11-01T00:00:00Z'),
      other('civitai', 'civitai:base:New', 'New', 'unknown', '2026-11-20T00:00:00Z'),
      other('civitai', 'civitai:base:Good', 'Good', 'A', '2026-10-01T00:00:00Z'),
    ])
    expect(g.map((m) => m.name)).toEqual(['Good', 'New', 'Old'])
  })
})

describe('radar info window', () => {
  const model = (lead: RadarEntry, extra: Partial<RadarModel> = {}): RadarModel =>
    ({ key: 'k', name: 'K', stage: lead.stage, lead, sources: [lead], copies: 0, entries: [lead], ...extra })

  it('lists only the facts the entry has', () => {
    expect(infoFacts(model(entry('hf')))).toEqual([{ key: 'family', value: 'none' }])
    const full = entry('hf', { family: 'ming', library: 'diffusers', license: 'mit', gated: false, created: '2026-12-01T10:00:00Z', class_name: 'MingPipeline' })
    expect(infoFacts(model(full)).map((f) => f.key)).toEqual(['family', 'format', 'licence', 'access', 'found', 'pipeline'])
    expect(infoFacts(model(entry('hf', { gated: true }))).find((f) => f.key === 'access')?.value).toBe('gated')
    expect(infoFacts(model(full)).find((f) => f.key === 'access')?.value).toBe('free')
  })

  const tatami = entry('comfy-org', { ref: 'Comfy-Org/Comfy-Tatami', title: 'Comfy-Tatami', url: 'https://huggingface.co/Comfy-Org/Comfy-Tatami', license: 'apache-2.0', library: 'diffusion-single-file', family: undefined, class_name: null, reason: 'no family of the app', created: '2026-12-07T01:45:05.000Z', stage: 'D' })
  const iris = entry('mflux', { ref: null, title: 'Iris-3B', url: 'https://github.com/mflux-community/mflux/releases/tag/v.0.24.0', reason: 'no family of the app', stage: 'D' })

  it('shows family (not assigned yet) and format for a stage D entry', () => {
    const rows = infoFacts(model(tatami))
    expect(rows.map((f) => f.key)).toEqual(['family', 'format', 'licence', 'found'])
    expect(rows.slice(0, 2)).toEqual([{ key: 'family', value: 'none' }, { key: 'format', value: 'single' }])
    expect(rows[3].value).toMatch(/^2026-12-07/)
  })
  it('maps the library to a format code', () => {
    const f = (library: string | null) => infoFacts(model(entry('hf', { library }))).find((r) => r.key === 'format')?.value
    expect([f('diffusers'), f('gguf'), f('mlx'), f('ComfyUI'), f('weird'), f(null), f('constructor'), f('__proto__')]).toEqual(['diffusers', 'gguf', 'mlx', 'comfy', 'other', undefined, 'other', 'other'])
  })
  it('links only https pages, with the site from the host', () => {
    expect(sourceLink(tatami)).toEqual({ url: tatami.url, site: 'hf' })
    expect(sourceLink(iris)?.site).toBe('github')
    expect(sourceLink(entry('civitai', { url: 'https://civitai.com/models/1' }))?.site).toBe('civitai')
    for (const url of ['javascript:alert(1)', 'file:///x', 'http://huggingface.co/a']) expect(sourceLink(entry('hf', { url }))).toBeUndefined()
  })
  it('words stage D by case, never with a placeholder left open', () => {
    expect(meaning(model(tatami))).toEqual({ key: 'models.radar.info.meaning.D_comfy', params: { format: 'single' } })
    for (const library of ['weird', null, 'constructor']) expect(meaning(model({ ...tatami, library }))).toEqual({ key: 'models.radar.info.meaning.D_comfy_any' })
    expect(meaning(model(iris))).toEqual({ key: 'models.radar.info.meaning.D_mflux', params: { release: '0.24.0' } })
    expect(meaning(model(entry('mflux', { stage: 'D', url: 'https://github.com/mflux-community/mflux/releases' }))).key).toBe('models.radar.info.meaning.D_mflux_any')
    expect(meaning(model(entry('mflux', { stage: 'D', url: 'https://github.com/mflux-community/mflux/releases/tag/v.0.24' }))).key).toBe('models.radar.info.meaning.D_mflux_any')
    const foreign = { ...tatami, reason: 'foreign family', family: 'moss_image' }
    expect(meaning(model(foreign))).toEqual({ key: 'models.radar.info.meaning.D_foreign', params: { family: 'MOSS-Image' } })
    expect(meaning(model(entry('hf', { stage: 'D' }))).key).toBe('models.radar.info.meaning.D')
    expect(meaning(model(entry('hf', { stage: 'B' })))).toEqual({ key: 'models.radar.info.meaning.B' })
  })
  it('builds the report input from the form values', () => {
    const pick = { result: 'runs' as const, runner: 'mflux' as const }
    expect(reportInput('a', pick, 42, '')).toEqual({ id: 'a', ...pick, seconds: 42 })
    expect(reportInput('a', pick, '12.5', '')).toEqual({ id: 'a', ...pick, seconds: 12.5 })
    for (const s of ['', undefined, null, NaN, -1, 'x', Infinity]) expect(reportInput('a', pick, s, '').seconds).toBeUndefined()
    expect(reportInput('a', pick, '', '  hi  ').note).toBe('hi')
    expect(reportInput('a', {}, '', '   ')).toEqual({ id: 'a' })
  })
  it('words the sentence as text with the format named and no placeholder left', () => {
    const foreign = { ...tatami, reason: 'foreign family', family: 'moss_image' }
    for (const m of [model(tatami), model(iris), model(foreign), model(entry('mflux', { stage: 'D', url: 'https://github.com/x/y/releases' }))]) expect(meaningText(m, t)).not.toMatch(/[{}]/)
    expect(meaningText(model(tatami), t)).toContain('single file')
    expect(meaningText(model({ ...tatami, library: 'weird' }), t)).not.toMatch(/[{}]|as other/)
  })

  it('names the kind of a source', () => {
    const original = entry('hf', { id: 'hf:o' })
    expect(sourceKind(original, original)).toBe('original')
    expect(sourceKind(entry('comfy-org'), original)).toBe('comfy')
    expect(sourceKind(entry('mflux'), original)).toBe('mflux')
    expect(sourceKind(entry('civitai'), original)).toBe('civitai')
  })

  it('imports only stages A to C that have a Hugging Face or Comfy-Org entry', () => {
    const hf = entry('hf', { stage: 'A' })
    expect(canImport(model(hf))).toBe(true)
    expect(importEntry(model(hf))).toBe(hf)
    for (const stage of ['D', 'E', 'guess'] as const) expect(canImport(model(entry('hf', { stage })))).toBe(false)
    expect(canImport(model(entry('mflux', { stage: 'A' })))).toBe(false)
    expect(canImport(model(entry('civitai', { stage: 'B' })))).toBe(false)
    const comfy = entry('comfy-org', { stage: 'B' })
    expect(importEntry(model(comfy))).toBe(comfy)
    // the maker's entry wins over a lead of another source
    const original = entry('hf', { id: 'hf:o', stage: 'C' })
    const mflux = entry('mflux', { stage: 'A' })
    expect(importEntry(model(mflux, { original, sources: [original, mflux] }))).toBe(original)
    expect(importEntry(model(mflux))).toBeUndefined()
  })

  it('imports the curated lead of a recommended model, not the untested original', () => {
    const original = entry('hf', { id: 'hf:o', ref: 'OpenMOSS-Team/MOSS-Image-Base', stage: 'guess' })
    const curated = entry('comfy-org', { id: 'hf:c', ref: 'Comfy-Org/MOSS-Image', stage: 'B' })
    expect(importEntry(model(curated, { original, sources: [original, curated] }))?.ref).toBe('Comfy-Org/MOSS-Image')
  })

  it('finds the source a check can run on: never a copy, never for a recommended model', () => {
    const ok = entry('hf', { id: 'hf:ok', library: 'diffusers', ref: 'a/b', stage: 'guess' })
    const mflux = entry('mflux', { stage: 'guess' })
    expect(checkable(model(mflux, { sources: [mflux, ok] }))?.id).toBe('hf:ok')
    expect(checkable(model(mflux, { entries: [mflux, ok] }))).toBeUndefined() // ok is only a copy
    expect(checkable(model(mflux))).toBeUndefined()
    expect(checkable(model(ok, { stage: 'B', sources: [ok] }))).toBeUndefined()
  })

  it('reports the result of a check', () => {
    expect(checkResult(model(entry('hf')))).toEqual([])
    const plan = { downloadGb: 19.2 }
    expect(checkResult(model(entry('hf', { stage: 'C', plan })))).toEqual([{ gb: 19.2 }])
    expect(checkResult(model(entry('hf', { stage: 'C', plan: {} })))).toEqual([])
    expect(checkResult(model(entry('hf', { stage: 'E', reason: 'no layout' })))).toEqual([{ reason: 'no layout' }])
  })
})

describe('radar rows and info window actions', () => {
  const hf = (ref: string, extra: Partial<RadarEntry> = {}): RadarEntry =>
    ({ id: 'hf:' + ref, source: 'hf', ref, title: ref.split('/')[1], url: 'u', stage: 'guess', created: '2026-11-01', ...extra })
  const qwen = groupRadar([
    hf('Qwen/Qwen-Image-2.1', { library: 'diffusers', family: 'Qwen-Image', license: 'apache-2.0', created: '2026-09-14' }),
    hf('a/Qwen-Image-2.1'), hf('b/Qwen-Image-2.1'), hf('c/Qwen-Image-2.1'),
  ])
  const moss = groupRadar([
    hf('OpenMOSS-Team/MOSS-Image-Base', { created: '2026-10-11' }),
    { id: 'hf:Comfy-Org/MOSS-Image', source: 'comfy-org', ref: 'Comfy-Org/MOSS-Image', title: 'MOSS-Image', url: 'u', stage: 'B' },
    { id: 'mflux:MOSS-Image-SFT', source: 'mflux', ref: null, title: 'MOSS-Image-SFT', url: 'u', stage: 'guess' },
  ])
  const all = [...qwen, ...moss]

  it('words the facts line: copies when there are some, else sources', () => {
    expect(rowFacts(qwen[0])).toEqual({ key: 'models.radar.copies', n: 3, family: 'Qwen-Image', license: 'Apache License 2.0' })
    expect(rowFacts(moss[0])).toMatchObject({ key: 'models.radar.sources', n: 3 })
  })
  it('names the family and the licence, not their ids', () => {
    expect(rowFacts(groupRadar([hf('x/Y-Z', { family: 'moss_image', license: 'mit' })])[0])).toMatchObject({ family: 'MOSS-Image', license: 'MIT License' })
    expect(infoFacts(groupRadar([hf('x/Y-Z', { family: 'moss_image', license: 'weird' })])[0]).map((f) => f.value).slice(0, 2)).toEqual(['MOSS-Image', 'weird'])
  })
  it('leaves out the licence label when the name already says licence', () => {
    const t = ((k: string, p?: { name?: string }) => (k === 'models.radar.factLicence' ? `Licence ${p?.name}` : k === 'models.radar.sources' ? '1 source' : k)) as never
    expect(factLine(groupRadar([hf('x/Y-Z', { license: 'mit' })])[0], t)).toBe('MIT License · 1 source')
    expect(factLine(groupRadar([hf('x/Y-Z', { license: 'weird' })])[0], t)).toBe('Licence weird · 1 source')
  })
  it('words a licence the source only calls "other" or "unknown"', () => {
    const t = ((k: string, p?: { name?: string }) => (k === 'models.radar.factLicence' ? `Licence ${p?.name}` : k === 'models.radar.licenceOther' ? 'own licence (see the model page)' : k === 'models.radar.sources' ? '1 source' : k)) as never
    expect(factLine(groupRadar([hf('x/Y-Z', { license: 'other' })])[0], t)).toBe('own licence (see the model page) · 1 source')
    expect(licenceWord('unknown', t)).toBe('own licence (see the model page)')
    expect(licenceWord('MIT License', t)).toBe('MIT License')
  })
  it('notes for each source where it lies, Comfy-Org files of a recommended model as used by VulKara', () => {
    const comfy = { ...entry('hf'), source: 'comfy-org' as const }
    expect(sourceNote({ ...comfy, stage: 'A' })).toBe('comfyUsed')
    expect(sourceNote({ ...comfy, stage: 'guess' })).toBe('comfy')
    expect(sourceNote(entry('hf'))).toBe('original')
  })
  it('refreshes the model of an info window from new entries, keeps it when they lack it', () => {
    const before = groupRadar([hf('x/Y-Z')])[0]
    const checked = { ...before.lead, stage: 'C' as const, plan: { downloadGb: 3 } }
    expect(refreshedModel(before, [checked])?.lead.stage).toBe('C')
    expect(refreshedModel(before, [hf('other/Q')])).toBe(before)
  })
  it('finds an entry by id, unknown id gives undefined', () => {
    expect(findEntry(all, 'hf:a/Qwen-Image-2.1')?.ref).toBe('a/Qwen-Image-2.1')
    expect(findEntry(all, 'nope')).toBeUndefined()
  })
  it('routes info window actions only from stored entries', () => {
    expect(routeRadarAction(all, { type: 'import', id: 'hf:Comfy-Org/MOSS-Image' })).toEqual({ to: 'import', ref: 'Comfy-Org/MOSS-Image' })
    expect(routeRadarAction(all, { type: 'check', id: 'hf:Qwen/Qwen-Image-2.1' })).toEqual({ to: 'check', id: 'hf:Qwen/Qwen-Image-2.1' })
    expect(routeRadarAction(all, { type: 'check', id: 'mflux:MOSS-Image-SFT' })).toBeUndefined() // cannot be checked
    expect(routeRadarAction(all, { type: 'import', id: 'hf:Qwen/Qwen-Image-2.1' })).toBeUndefined() // stage guess
    expect(routeRadarAction(all, { type: 'import', id: 'nope' })).toBeUndefined()
  })
})
