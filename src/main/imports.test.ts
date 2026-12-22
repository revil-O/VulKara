// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it, vi } from 'vitest'
import { ImportError, ImportQueue, processRunner, publicRef, reason, toInfo, versionReason, type ImportRunner } from './imports'
import type { ImportRequest } from '@shared/api'
import { setMainLang, t } from './i18n'

const REQ: ImportRequest = { source: 'hf', ref: 'org/model' }

function setup() {
  const runs: { req: ImportRequest; dryRun: boolean; resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void; progress: (s: string, p: number) => void }[] = []
  let installed = 0
  const runner: ImportRunner = (req, dryRun, onProgress) => {
    let resolve!: (v: Record<string, unknown>) => void
    let reject!: (e: Error) => void
    const done = new Promise<Record<string, unknown>>((res, rej) => { resolve = res; reject = rej })
    runs.push({ req, dryRun, resolve, reject, progress: onProgress })
    return { done, cancel: () => reject(new ImportError('Cancelled', 'cancelled')) }
  }
  const queue = new ImportQueue(runner, () => {}, () => { installed++ })
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0))
  return { queue, runs, settle, installed: () => installed }
}

describe('imports', () => {
  it('runs one import at a time and reports progress', async () => {
    const { queue, runs, settle, installed } = setup()
    queue.add(REQ, 'One')
    queue.add({ ...REQ, ref: 'org/two' }, 'Two')
    expect(runs).toHaveLength(1)
    runs[0].progress('Downloading', 40)
    expect(queue.list()[0]).toMatchObject({ state: 'running', stage: 'Downloading', percent: 40 })
    runs[0].resolve({})
    await settle()
    expect(queue.list().map((j) => j.state)).toEqual(['done', 'running'])
    expect(installed()).toBe(1)
    expect(runs[1].req.ref).toBe('org/two')
  })

  it('keeps the reason of a failure and goes on', async () => {
    const { queue, runs, settle } = setup()
    queue.add(REQ, 'One')
    queue.add(REQ, 'Two')
    runs[0].reject(new ImportError('This repository needs an access token', 'GatedRepoError'))
    await settle()
    expect(queue.list()[0]).toMatchObject({ state: 'failed', error: 'This repository needs an access token' })
    expect(queue.list()[1].state).toBe('running')
  })

  it('cancels the running import and removes waiting ones', async () => {
    const { queue, runs, settle } = setup()
    const a = queue.add(REQ, 'One')
    const b = queue.add(REQ, 'Two')
    queue.cancel(b)
    expect(queue.list()).toHaveLength(1)
    queue.cancel(a)
    await settle()
    expect(queue.list()[0]).toMatchObject({ state: 'cancelled', error: undefined })
    expect(runs).toHaveLength(1)
    queue.clearFinished(() => false)  // the remote web UI clears only its own (from the web)
    expect(queue.list()).toHaveLength(1)
    queue.clearFinished()
    expect(queue.list()).toHaveLength(0)
  })

  it('says in one sentence why an import failed', () => {
    expect(reason('RepositoryNotFoundError', '404 Client Error. (Request ID: Root=1-6a)\n\nRepository Not Found for url')).toMatch(/does not exist/)
    expect(reason('ValueError', 'Could not recognize the model architecture (Request ID: x)\nmore')).toBe('Could not recognize the model architecture')
    expect(reason('X', '')).toBe('The import failed.')
    expect(reason('FileNotFoundError', "[Errno 2] No such file or directory: '/gone/model_index.json'")).toBe('This folder or file does not exist (any more).')
    expect(reason('TokenRejected', '401 Client Error.')).toMatch(/refused the stored access token/)
    expect(reason('DownloadStalled', 'No data arrived while downloading model file, also on a second try')).toMatch(/^The download stopped receiving data, also on a second try/)
    expect(reason('NotEnoughSpace', 'Only 31 GB free on the models disk: models are installed with 50 GB free or more')).toMatch(/^Only 31 GB are free/)
  })

  it('does not stall on a huge version name from Civitai (the name is set by the uploader)', () => {
    const huge = 'Version ' + 'x can not be used: no model file in (only '.repeat(2000)
    const t0 = Date.now()
    reason('CivitaiError', huge)
    reason('CivitaiError', 'No version of this model can run on this Mac: ' + huge)
    expect(Date.now() - t0).toBeLessThan(500)
  })

  it('puts the refusals of Civitai into the app language and keeps unknown text', () => {
    const c = (m: string): string => reason('CivitaiError', m)
    expect(c('Version v2 can not be used: only nf4 files (ComfyUI / NVIDIA formats the Mac can not compute)')).toBe('Version v2 can not be used: it has only nf4 files (formats for ComfyUI / NVIDIA that the Mac can not compute).')
    expect(c('Version v1 can not be used: no model file in .safetensors or .gguf (only Archive Model, SafeTensor Training Data; pickle formats are not loaded for safety)')).toContain('Archive Model, SafeTensor Training Data')
    expect(c('No version of this model can run on this Mac: v3 (only fp8 files (ComfyUI / NVIDIA formats the Mac can not compute)); v2 (Flux: model type not supported)')).toMatch(/^No version of this model can run on this Mac: v3 \(only fp8/)
    expect(c('This model has no downloadable versions')).toBe('This model has no downloadable versions.')
    expect(c('Model not found on Civitai')).toBe('The model was not found on Civitai.')
    expect(c('Civitai refused the request (HTTP 401). Save a Civitai API key in the settings.')).toContain('HTTP 401')
    expect(c('Not a civitai.com link: https://x.org/a')).toContain('https://x.org/a')
    expect(c('Could not find a model id in https://civitai.com/foo')).toContain('https://civitai.com/foo')
    expect(c('Not a Civitai address: evil.example')).toContain('evil.example')
    expect(c('Civitai redirected the download to an insecure address')).toMatch(/insecure/)
    expect(c('Checksum mismatch, the download is damaged')).toMatch(/damaged/)
    expect(c('Civitai needs an API key for this download. Save one in the settings.')).toMatch(/API key/)
    expect(c('Civitai download failed: HTTP 503 Service Unavailable')).toContain('HTTP 503 Service Unavailable')
    expect(c('Something else entirely')).toBe('Something else entirely')
    expect(versionReason('only nf4 files (ComfyUI / NVIDIA formats the Mac can not compute)')).toBe('only nf4 files – formats the Mac can not compute')
    expect(versionReason('no model file in .safetensors or .gguf (only Archive Model; pickle formats are not loaded for safety)')).toBe('no .safetensors or .gguf file – only Archive Model')
    expect(versionReason('model type not supported')).toBe('model type not supported')
    expect(versionReason('only a .pt file')).toBe('only a .pt file')
    expect(versionReason(undefined)).toBeUndefined()
  })

  it('translates every version of the list of refused versions and keeps unknown parts', () => {
    const c = (m: string): string => reason('CivitaiError', m)
    const head = 'No version of this model can run on this Mac: '
    expect(c(head + 'v3 (only fp8 files (ComfyUI / NVIDIA formats the Mac can not compute)); v2 (Flux: model type not supported)'))
      .toBe(head + 'v3 (only fp8 files – formats the Mac can not compute); v2 (Flux: model type not supported)')
    expect(c(head + 'v1 (no model file in .safetensors or .gguf (only Archive Model, VAE Model; pickle formats are not loaded for safety)); v0 (odd)'))
      .toBe(head + 'v1 (no .safetensors or .gguf file – only Archive Model, VAE Model); v0 (odd)')
  })

  it('translates the note about left-out versions of the dry run', () => {
    const note = 'Newer versions left out: NF4_6GB (Unet Only) (only nf4 files (ComfyUI / NVIDIA formats the Mac can not compute)); v2 (Flux: model type not supported)'
    expect(toInfo({ label: 'x', note }).note)
      .toBe('Newer versions left out: NF4_6GB (Unet Only) (only nf4 files – formats the Mac can not compute); v2 (Flux: model type not supported)')
    setMainLang('de', 'de-DE')
    try {
      expect(toInfo({ label: 'x', note }).note)
        .toBe('Neuere Versionen ausgelassen: NF4_6GB (Unet Only) (nur nf4-Dateien – Formate, die der Mac nicht rechnen kann); v2 (Flux: Modelltyp nicht unterstützt)')
    } finally {
      setMainLang('en', 'en-US')
    }
  })

  it('shows a title that follows the app language in the language at the time of reading', () => {
    const queue = new ImportQueue(() => ({ done: new Promise(() => {}), cancel: () => {} }), () => {})
    queue.add(REQ, () => t('main.assets.importedAgain', { title: 'M' }))
    expect(queue.list()[0].title).toBe('M (imported again)')
    setMainLang('de', 'de-DE')
    try {
      expect(queue.list()[0].title).toBe('M (erneut importiert)')
    } finally {
      setMainLang('en', 'en-US')
    }
  })

  it('shows an error that follows the app language in the language at the time of reading', async () => {
    const queue = new ImportQueue(() => ({ done: Promise.reject(new ImportError(() => reason('GatedRepoError', ''), 'GatedRepoError')), cancel: () => {} }), () => {})
    queue.add(REQ, 'M')
    await vi.waitFor(() => expect(queue.list()[0].state).toBe('failed'))
    const en = queue.list()[0].error
    setMainLang('de', 'de-DE')
    try {
      expect(queue.list()[0].error).toBe(reason('GatedRepoError', ''))
      expect(queue.list()[0].error).not.toBe(en)
    } finally {
      setMainLang('en', 'en-US')
    }
  })

  it('uses the language of the app, with its placeholders', () => {
    setMainLang('de', 'de-DE')
    try {
      expect(reason('CivitaiError', 'Version v2 can not be used: only nf4 files (ComfyUI / NVIDIA formats the Mac can not compute)'))
        .toBe('Die Version v2 ist nicht nutzbar: Sie hat nur nf4-Dateien (Formate für ComfyUI / NVIDIA, die der Mac nicht rechnen kann).')
      expect(reason('CivitaiError', 'No version of this model can run on this Mac: v2 (Flux: model type not supported)'))
        .toBe('Keine Version dieses Modells läuft auf diesem Mac: v2 (Flux: Modelltyp nicht unterstützt)')
    } finally {
      setMainLang('en', 'en-US')
    }
  })

  it('puts the LTX refusals of the importer into the app language and keeps the names in them', () => {
    // engines/diffusers registry.py and importer.py word for word
    const lines: [string, string[]][] = [
      ["This is Lightricks' LTX-2 checkpoint for ComfyUI; VulKara runs LTX with MLX: import dgrauet/ltx-2.5-mlx-q4 (LTX-2.5) or dgrauet/ltx-2.3-mlx-q4 (LTX-2.3) instead",
        ['dgrauet/ltx-2.5-mlx-q4 (LTX-2.5)', 'dgrauet/ltx-2.3-mlx-q4 (LTX-2.3)', 'ComfyUI', 'MLX']],
      ['This LTX-2.5 folder lacks vocoder.safetensors, text_encoder_config.json (an unfinished download?)', ['LTX-2.5', 'vocoder.safetensors, text_encoder_config.json']],
      ['This LTX-2.3 folder has no transformer-distilled.safetensors (the distilled model the MLX runtime runs)', ['LTX-2.3', 'transformer-distilled.safetensors', 'MLX']],
      ['This LTX-2.3 repo lacks transformer-distilled.safetensors', ['LTX-2.3', 'transformer-distilled.safetensors']],
      ['This LTX-2.5 repo lacks duration_head.safetensors', ['LTX-2.5', 'duration_head.safetensors']],
    ]
    for (const [line] of lines) expect(reason('UnsupportedModel', line)).toBe(line)
    const pick = 'This repository has no diffusers layout. Pick one of its model files: a.gguf (4.3 GB), b.gguf (6.1 GB)'
    try {
      for (const lang of ['de', 'es', 'pt-BR', 'pt-PT'] as const) {
        setMainLang(lang, lang)
        for (const [line, kept] of lines) {
          const out = reason('UnsupportedModel', line)
          expect(out, lang + line).not.toBe(line)
          for (const k of kept) expect(out, lang + line).toContain(k)
        }
        // the Models page reads the file list out of this English sentence (repoFiles)
        expect(reason('UnsupportedModel', pick)).toBe(pick)
      }
      setMainLang('de', 'de-DE')
      expect(reason('UnsupportedModel', lines[3][0])).toBe('Diesem LTX-2.3-Repository fehlt transformer-distilled.safetensors.')
      expect(reason('UnsupportedModel', lines[4][0])).toBe('Diesem LTX-2.5-Repository fehlt duration_head.safetensors.')
    } finally {
      setMainLang('en', 'en-US')
    }
  })

  it('translates the dry run of the importer', async () => {
    expect(toInfo({ arch: 'sdxl', label: 'SDXL', download_gb: 6.9, gated: false, plan: { fits: true, min_ram_gb: 12, quant: { unet: 'none' } } }))
      .toEqual({ kind: 'model', label: 'SDXL', arch: 'sdxl', downloadGb: 6.9, gated: false, fits: true, minRamGb: 12, streamed: false, textMaySwap: false, quant: undefined, inPlace: false, note: undefined, triggerWords: undefined })
    expect(toInfo({ type: 'lora', label: 'Style (SDXL)', download_gb: 0.2, trigger_words: ['styl3'], plan: { quant: { transformer: 'q8' } } }))
      .toMatchObject({ kind: 'lora', triggerWords: ['styl3'], quant: 'q8' })
    expect(toInfo({ label: 'FLUX.1', plan: { fits: true, streamed: true, min_ram_gb: 14 } })).toMatchObject({ streamed: true, minRamGb: 14 })
    expect(toInfo({ label: 'Ming-Image', plan: { fits: true, text_may_swap: true } }).textMaySwap).toBe(true)
    expect(toInfo({ label: 'Qwen-Image 2.1', plan: { fits: true, tight: true, encode_peak_gb: 12.4 } }).tightGb).toBe(12.4)
    expect(toInfo({ label: 'Qwen-Image 2.1', plan: { fits: true, tight: false, encode_peak_gb: 12.4 } }).tightGb).toBeUndefined()
    // Civitai: the versions of the model to choose another
    expect(toInfo({ type: 'lora', source: 'civitai', model_id: 7, version_id: 71, model_name: 'Grain', version_name: 'v2',
      versions: [{ id: 71, name: 'v2', base_model: 'SDXL 1.0', usable: true, reason: '' }, { id: 70, name: 'v1', usable: false, reason: 'only a .pt file' }, { name: 'no id' }] }).civitai)
      .toEqual({ modelId: 7, versionId: 71, modelName: 'Grain', versionName: 'v2', versions: [
        { id: 71, name: 'v2', baseModel: 'SDXL 1.0', usable: true, reason: undefined }, { id: 70, name: 'v1', baseModel: undefined, usable: false, reason: 'only a .pt file' }] })
    expect(toInfo({ type: 'lora', source: 'hf' }).civitai).toBeUndefined()
    const { queue, runs } = setup()
    const info = queue.inspect(REQ)
    expect(runs[0].dryRun).toBe(true)
    runs[0].resolve({ label: 'X', download_gb: 1 })
    expect(await info).toMatchObject({ label: 'X', downloadGb: 1 })
  })

  it('passes every value joined to its option, so a value can not pose as another option', async () => {
    let args: string[] = []
    const run = processRunner((a) => { args = a; return undefined }, () => ({}), () => {})
    const { done } = run({ source: 'hf', ref: '--root=/tmp', name: '-x', file: 'a.safetensors', quant: 'q8' }, true, () => {})
    await expect(done).rejects.toMatchObject({ code: 'no_runtime' })
    expect(args).toEqual(['import_model', '--source=hf', '--ref=--root=/tmp', '--quant=q8', '--file=a.safetensors', '--name=-x', '--dry-run'])
  })

  it('drops an API key from a copied download link and keeps the version', () => {
    expect(publicRef('https://civitai.com/api/download/models/123?token=SECRET&type=Model')).toBe('https://civitai.com/api/download/models/123')
    expect(publicRef('https://civitai.com/models/5/x?modelVersionId=9&token=SECRET')).toBe('https://civitai.com/models/5/x?modelVersionId=9')
    expect(publicRef('https://user:pw@huggingface.co/a/b')).toBe('https://huggingface.co/a/b')
    expect(publicRef(' black-forest-labs/FLUX.1-dev ')).toBe('black-forest-labs/FLUX.1-dev')
  })
})
