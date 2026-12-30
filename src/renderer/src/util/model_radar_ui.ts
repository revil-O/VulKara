// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The decisions behind the Radar and Updates tabs of the Models page (the components only show them).
import type { ImportInfo, ModelUpdateItem, RadarAction, RadarEntry, RadarModel, RadarReportInput } from '@shared/api'
import type { Asset } from '@shared/types'
import type { t as Translate } from '../i18n'
import { familyTitle } from '@shared/lora_fit'
import { TERMS } from '@shared/licence_terms'
import { isWebLink } from './links'

export type RadarStage = RadarEntry['stage']

/** The badge of a radar card: its text key and colour. */
export const stageBadge = (stage: RadarStage): { key: `models.radar.stage.${RadarStage}`; tone: 'good' | 'tested' | 'warn' | 'bad' | 'dim' } => ({
  key: `models.radar.stage.${stage}`,
  tone: stage === 'A' ? 'good' : stage === 'B' ? 'tested' : stage === 'C' ? 'warn' : stage === 'E' ? 'bad' : 'dim',
})

/** The check (a dry run of the import) needs a Diffusers layout (model_index.json): single-file, GGUF and Comfy-Org
 *  repositories would always come back "not supported". Curated (A/B) and already checked (C/E) entries need none. */
export const canCheck = (e: RadarEntry): boolean =>
  e.source === 'hf' && e.library === 'diffusers' && !!e.ref && !['A', 'B', 'C', 'E'].includes(e.stage)

/** What the user's check found: a plan (stage C), the engine's own "not supported" reason (stage E), or, for any
 *  other failure (network, timeout, token), just the error: the entry stays as it is. The main process names the
 *  engine's UnsupportedModel as the error's class, which arrives as a prefix of the message. */
export function radarResult(outcome: ImportInfo | Error): { stage: 'C'; plan: ImportInfo } | { stage: 'E'; reason: string } | { error: string } {
  if (!(outcome instanceof Error)) return { stage: 'C', plan: outcome }
  const m = /^(?:Error invoking remote method '[^']+': )?UnsupportedModel: ([\s\S]*)$/.exec(outcome.message)
  if (m) return { stage: 'E', reason: m[1] }
  return { error: outcome.message.replace(/^Error invoking remote method '[^']+': (?:[A-Z][A-Za-z]*: )?/, '') }
}

export const radarInstalled = (e: RadarEntry, assets: Asset[]): boolean =>
  (e.source === 'hf' || e.source === 'comfy-org') && assets.some((a) => a.type === 'model' && a.source?.type === 'hf' && a.source.ref === e.ref)

/** `<name> (<date>)`, then `… 2`, `… 3` while a model of that name exists. */
export function freeName(base: string, date: string, existing: string[]): string {
  const first = `${base} (${date})`
  let name = first
  for (let n = 2; existing.includes(name); n++) name = `${first} ${n}`
  return name
}

/** Open updates (newer version, installable, not turned down) and the models whose source cannot tell. */
export function groupUpdates(items: ModelUpdateItem[], dismissed: string[]): { open: ModelUpdateItem[]; unchecked: ModelUpdateItem[] } {
  return {
    open: items.filter((i) => i.checkable && i.newer && i.request && !dismissed.includes(`${i.asset}|${i.newer.ref}`)),
    unchecked: items.filter((i) => !i.checkable),
  }
}

export const showUpdatesHint = (seen: boolean): boolean => !seen

/** Is an update import of this model (its folder) waiting or running? */
export const isUpdating = (pending: Record<string, { asset: string }>, asset: string): boolean =>
  Object.values(pending).some((p) => p.asset === asset)

/** Updates started here (import id -> the old model's folder and the version installed): which finished (turn that
 *  version down for the old model and offer to remove it, only after success) and which are over (done, failed or
 *  cancelled: no longer to watch). */
export function settleUpdates(pending: Record<string, { asset: string; ref: string }>, jobs: { id: string; state: string }[]): { offer: { asset: string; ref: string }[]; over: string[] } {
  const offer: { asset: string; ref: string }[] = []
  const over: string[] = []
  for (const [id, update] of Object.entries(pending)) {
    const job = jobs.find((j) => j.id === id)
    if (job?.state === 'done') offer.push(update)
    if (!job || job.state === 'done' || job.state === 'failed' || job.state === 'cancelled') over.push(id)
  }
  return { offer, over }
}

const STAGE_ORDER: RadarStage[] = ['A', 'B', 'C', 'D', 'E', 'guess', 'unknown']
const VARIANT_WORDS = new Set(['image', 'base', 'sft', 'diffusers', 'comfy', 'comfyui', 'fp8', 'fp16', 'bf16', 'gguf', 'mlx', 'int8', 'int4'])
const words = (title: string): string[] => title.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

/** The name key that puts the entries of one model together: lower-case words without variant words. */
export const radarKey = (title: string): string =>
  words(title).filter((w, i, all) => !VARIANT_WORDS.has(w) && !(w === '0' && /^\d+$/.test(all[i - 1] ?? ''))).join('-') // `2.0` = `2`

/** The maker's entry: the Hugging Face entry whose account and key word contain one another (`qwen`, `openmossteam`
 *  with `moss`), else the oldest Hugging Face entry. */
function findOriginal(hf: RadarEntry[], key: string): RadarEntry | undefined {
  const first = key.split('-')[0]
  const account = (e: RadarEntry): string => (e.ref ?? '').split('/')[0].toLowerCase().replace(/[^a-z0-9]/g, '')
  const fits = hf.find((e) => first && (account(e).includes(first) || first.includes(account(e))))
  return fits ?? [...hf].sort((a, b) => (a.created ?? '').localeCompare(b.created ?? ''))[0]
}

/** The entries of the run as one row per model (display only; the stored entries stay as they are): by stage, then
 *  newest first. Hugging Face entries of other accounts are only counted (copies); Comfy-Org, mflux and Civitai
 *  entries are sources. */
export function groupRadar(entries: RadarEntry[]): RadarModel[] {
  const groups = new Map<string, RadarEntry[]>()
  for (const e of entries) {
    const key = radarKey(e.title)
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const rank = (e: RadarEntry): number => STAGE_ORDER.indexOf(e.stage)
  const models = [...groups].map(([key, list]): RadarModel => {
    const hf = list.filter((e) => e.source === 'hf')
    const original = findOriginal(hf, key)
    const sources = [...(original ? [original] : []), ...list.filter((e) => e.source !== 'hf')]
    const lead = [...sources, ...hf.filter((e) => e !== original)].reduce((best, e) => (rank(e) < rank(best) ? e : best))
    const model: RadarModel = { key, name: '', stage: lead.stage, lead, original, sources, copies: hf.length - (original ? 1 : 0), entries: list }
    // the name of what an import would use, else the shortest title (`MOSS-Image`, not `MOSS-Image-Base`)
    model.name = importEntry(model)?.title ?? sources.map((e) => e.title).reduce((a, b) => (b.length < a.length ? b : a))
    return model
  })
  return models.sort((a, b) => rank(a.lead) - rank(b.lead) || (b.lead.created ?? '').localeCompare(a.lead.created ?? ''))
}

/** The entry the user's check can run on: a source that `canCheck`; none for a recommended model (A/B), never a copy. */
export const checkable = (m: RadarModel): RadarEntry | undefined => (m.stage === 'A' || m.stage === 'B' ? undefined : m.sources.find(canCheck))

/** The entry an import would use: for a recommended model (A/B) its lead (the curated entry) when that is Hugging Face
 *  or Comfy-Org; else the maker's Hugging Face entry, else the lead when it is Hugging Face or Comfy-Org. */
export const importEntry = (m: RadarModel): RadarEntry | undefined => {
  if (!['A', 'B', 'C'].includes(m.stage)) return undefined
  if ((m.stage === 'A' || m.stage === 'B') && (m.lead.source === 'hf' || m.lead.source === 'comfy-org')) return m.lead
  if (m.original?.source === 'hf') return m.original
  return m.lead.source === 'hf' || m.lead.source === 'comfy-org' ? m.lead : undefined
}
export const canImport = (m: RadarModel): boolean => !!importEntry(m)

/** What kind of source an entry is (the maker's own repository, or one of the other places). */
export const sourceKind = (e: RadarEntry, original?: RadarEntry): 'original' | 'comfy' | 'mflux' | 'civitai' =>
  e.source === 'comfy-org' ? 'comfy' : e.source === 'hf' || e.id === original?.id ? 'original' : e.source

const licenceName = (lic?: string | null): string | undefined => (lic ? TERMS[lic]?.name ?? lic : undefined)

/** A licence as the pages show it: Hugging Face's "other" and "unknown" say only that the model page has its own terms. */
export const licenceWord = (name: string, t: typeof Translate): string =>
  name === 'other' || name === 'unknown' ? t('models.radar.licenceOther') : name

/** The note under a source of the info window: where it lies; Comfy-Org files of a recommended model are the ones VulKara uses. */
export const sourceNote = (e: RadarEntry, original?: RadarEntry): 'original' | 'comfy' | 'comfyUsed' | 'mflux' | 'civitai' => {
  const kind = sourceKind(e, original)
  return kind === 'comfy' && (e.stage === 'A' || e.stage === 'B') ? 'comfyUsed' : kind
}

const FORMATS: Record<string, string> = { diffusers: 'diffusers', 'diffusion-single-file': 'single', gguf: 'gguf', mlx: 'mlx', ComfyUI: 'comfy' }
// the library tag comes from outside: `constructor` or `__proto__` must not find anything on the object
const formatCode = (lib: string): string => (Object.hasOwn(FORMATS, lib) ? FORMATS[lib] : 'other')

/** The table of the info window: the family always (`none` = not assigned yet), the other rows only with a value. The
 *  page words the keys and the values `access` (gated or free), `found` (an ISO date) and `format` (a code). */
export function infoFacts(m: RadarModel): { key: 'family' | 'format' | 'licence' | 'access' | 'found' | 'pipeline'; value: string }[] {
  const e = m.original ?? m.lead
  const rows: [ReturnType<typeof infoFacts>[number]['key'], string | undefined][] = [
    ['family', e.family ? familyTitle(e.family) : 'none'], ['format', e.library ? formatCode(e.library) : undefined],
    ['licence', licenceName(e.license)],
    ['access', e.gated === undefined ? undefined : e.gated ? 'gated' : 'free'],
    ['found', e.created ?? undefined], ['pipeline', e.class_name ?? undefined],
  ]
  return rows.flatMap(([key, value]) => (value ? [{ key, value }] : []))
}

const SITES: Record<string, 'hf' | 'civitai' | 'github'> = { 'huggingface.co': 'hf', 'civitai.com': 'civitai', 'github.com': 'github' }

/** The link of a source for the info window: only https pages of the three known sites (the entry comes from outside). */
export function sourceLink(e: RadarEntry): { url: string; site: 'hf' | 'civitai' | 'github' } | undefined {
  if (!isWebLink(e.url)) return undefined
  try {
    const site = SITES[new URL(e.url).hostname.replace(/^www\./, '')]
    return site ? { url: e.url, site } : undefined
  } catch { return undefined }
}

/** The sentence "What does this mean for you?": its i18n key and parameters. Stage D has one sentence per case:
 *  foreign family, Comfy-Org file (the format named), mflux release (named when the URL holds a version). */
export function meaning(m: RadarModel): { key: string; params?: Record<string, string> } {
  const base = 'models.radar.info.meaning.'
  if (m.stage !== 'D') return { key: base + m.stage }
  const family = m.lead.family ?? m.original?.family
  if (m.lead.reason === 'foreign family' && family) return { key: base + 'D_foreign', params: { family: familyTitle(family) } }
  const comfy = m.sources.find((e) => e.source === 'comfy-org')
  if (comfy) {
    const format = comfy.library ? formatCode(comfy.library) : 'other'
    return format === 'other' ? { key: base + 'D_comfy_any' } : { key: base + 'D_comfy', params: { format } }
  }
  const mflux = m.sources.find((e) => e.source === 'mflux')
  if (mflux) {
    const release = /\/tag\/v\.?(\d+\.\d+\.\d+)$/.exec(mflux.url)?.[1]
    return release ? { key: base + 'D_mflux', params: { release } } : { key: base + 'D_mflux_any' }
  }
  return { key: base + 'D' }
}

/** The report main gets from the form. `secs` is what the field holds: a number (v-model of a number input) or text. */
export function reportInput(id: string, pick: Pick<RadarReportInput, 'result' | 'runner'>, secs: unknown, note: string): RadarReportInput {
  const seconds = secs === '' || secs === null || secs === undefined ? NaN : Number(secs)
  const text = note.trim()
  return { id, ...pick, ...(Number.isFinite(seconds) && seconds >= 0 ? { seconds } : {}), ...(text ? { note: text } : {}) }
}

/** The word of a format code (`infoFacts` and `meaning` give codes). */
export const formatWord = (code: string, t: typeof Translate): string =>
  t(`models.radar.info.format.${code as 'diffusers' | 'single' | 'gguf' | 'mlx' | 'comfy' | 'other'}`)

/** The sentence of `meaning` as text; the format code is worded first. The keys come from `meaning`, which only
 *  returns existing ones, so the casts stand for that. */
export function meaningText(m: RadarModel, t: typeof Translate): string {
  const { key, params } = meaning(m)
  if (!params) return t(key as 'models.radar.info.meaning.D')
  const filled = params.format ? { ...params, format: formatWord(params.format, t) } : params
  return (t as (k: string, p: Record<string, string>) => string)(key, filled)
}

/** What the user's check found for the model: the download of a plan (stage C) or the engine's reason (stage E). */
export const checkResult = (m: RadarModel): ({ gb: number } | { reason: string })[] =>
  [...new Set([m.lead, ...m.sources])].flatMap((e) => [
    ...(e.stage === 'C' && typeof (e.plan as ImportInfo | undefined)?.downloadGb === 'number' ? [{ gb: (e.plan as ImportInfo).downloadGb }] : []),
    ...(e.stage === 'E' && e.reason ? [{ reason: e.reason }] : []),
  ])

/** The facts line of a radar row: Family, licence, and either the copies of other accounts (when there are some) or the number of sources. */
export function rowFacts(m: RadarModel): { key: 'models.radar.copies' | 'models.radar.sources'; n: number; family?: string; license?: string } {
  const e = m.original ?? m.lead
  const base = { family: e.family ? familyTitle(e.family) : undefined, license: licenceName(e.license) }
  return m.copies > 0 ? { key: 'models.radar.copies', n: m.copies, ...base } : { key: 'models.radar.sources', n: m.sources.length, ...base }
}

/** The facts line of a row as text (`t` is the app's translate function); a licence name that says "License" needs no label. */
export function factLine(m: RadarModel, t: typeof Translate): string {
  const f = rowFacts(m)
  const lic = f.license && licenceWord(f.license, t)
  return [f.family && t('models.radar.factFamily', { name: f.family }), lic && (lic !== f.license || /licen[cs]e/i.test(lic) ? lic : t('models.radar.factLicence', { name: lic })), t(f.key, { n: f.n })].filter(Boolean).join(' · ')
}

/** The model of an info window after the stored entries changed (a check): the same model grouped anew, or the old
 *  one when the entries no longer hold it. */
export function refreshedModel(model: RadarModel, entries: RadarEntry[]): RadarModel {
  return groupRadar(entries).find((m) => m.entries.some((e) => e.id === model.lead.id)) ?? model
}

/** The entry with this id in the models (undefined for an unknown id). */
export const findEntry = (models: RadarModel[], id: string): RadarEntry | undefined => models.flatMap((m) => m.entries).find((e) => e.id === id)

/** What an action from the info window leads to, decided from the stored models only: import = the Hugging Face
 *  repository to open the Add tab with; check = the entry to check. Nothing for an unknown id or what is not possible. */
export function routeRadarAction(models: RadarModel[], action: RadarAction): { to: 'import'; ref: string } | { to: 'check'; id: string } | undefined {
  const entry = findEntry(models, action.id)
  if (!entry) return undefined
  if (action.type === 'check') return canCheck(entry) ? { to: 'check', id: entry.id } : undefined
  const ref = importEntry(models.find((m) => m.entries.includes(entry))!)?.ref
  return ref ? { to: 'import', ref } : undefined
}
