// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { CURATED, GROUPS, curatedHits, importRequest, installedAs, licencePage, memoryFit, offers, textMaySwap } from './curated'
import { editionFor } from '@shared/edition'
import type { Asset } from '@shared/types'

const asset = (name: string, source?: Asset['source']): Asset => ({
  id: 'model:' + name, title: name, name, folder: '/models/' + name, type: 'model', source,
  meta: { arch: 'sd15', family: 'sd1', label: '', runtime: 'diffusers', kind: 'image' },
})

describe('recommended models', () => {
  it('is a complete list', () => {
    expect(CURATED.length).toBeGreaterThan(20)
    const groups = GROUPS.map((g) => g.id)
    for (const m of CURATED) {
      expect(groups).toContain(m.group)
      expect(m.ref && m.title && m.description).toBeTruthy()
      expect(m.nsfw).toBe(m.group === 'nsfw')
    }
    expect(new Set(CURATED.map((m) => m.id)).size).toBe(CURATED.length)
  })

  it('recognises an installed recommendation', () => {
    const sd = CURATED.find((m) => m.id === 'SD-1.5')!
    const gguf = CURATED.find((m) => m.id === 'FLUX.1-schnell-Q8')!
    expect(installedAs(sd, [asset('SD-1.5')])?.title).toBe('SD-1.5')
    expect(installedAs(sd, [asset('mine', { type: 'hf', ref: sd.ref, file: null })])?.title).toBe('mine')
    expect(installedAs(gguf, [asset('other', { type: 'hf', ref: gguf.ref, file: 'flux1-schnell-Q4_K_S.gguf' })])).toBeUndefined()
    expect(installedAs(CURATED.find((m) => m.id === 'DreamShaper-8')!, [asset('Lykon_dreamshaper-8_SD1')])).toBeDefined()
    expect(installedAs(sd, [])).toBeUndefined()
  })

  it('knows what to import and where the licence is', () => {
    const gguf = CURATED.find((m) => m.id === 'FLUX.1-schnell-Q8')!
    expect(importRequest(gguf)).toEqual({ source: 'hf', ref: 'city96/FLUX.1-schnell-gguf', file: 'flux1-schnell-Q8_0.gguf', name: 'FLUX.1-schnell-Q8' })
    expect(licencePage(gguf)).toBe('https://huggingface.co/city96/FLUX.1-schnell-gguf')
  })

  it('says streamed where only SSD streaming makes a model fit', () => {
    // SD 3.5 Large: in memory from 24 GB, streamed on a 16 GB Mac (Mac mini M4), not on 8 GB
    const large = CURATED.find((m) => m.id === 'SD3.5-Large')!
    expect(memoryFit(large, 24)).toBe('memory')
    expect(memoryFit(large, 16)).toBe('streamed')
    expect(memoryFit(large, 8)).toBe('none')
  })

  it('streams GGUF files too (unpacked into the stream cache once)', () => {
    const gguf = CURATED.find((m) => m.id === 'FLUX.1-schnell-Q8')!
    expect(memoryFit(gguf, 24)).toBe('memory')
    expect(memoryFit(gguf, 16)).toBe('streamed')
    expect(memoryFit(gguf, 8)).toBe('none')
  })

  it('ming is comfy only and needs 16 GB', () => {
    const ming = CURATED.find((m) => m.id === 'ming-image-0.2-design')!
    expect(ming.family).toBe('Ming-Image')
    expect(ming.min_ram_gb).toBe(16)
    expect(memoryFit(ming, 16)).toBe('memory')
    expect(memoryFit(ming, 8)).toBe('none')
    expect(offers(editionFor('x64'), ming)).toBe(false)  // the Intel build has no ComfyUI
  })

  it('warns that reading the prompt may swap on a Mac below the no-swap memory', () => {
    const ming = CURATED.find((m) => m.id === 'ming-image-0.2-design')!
    expect(textMaySwap(ming, 16)).toBe(true)
    expect(textMaySwap(ming, 24)).toBe(false)
    expect(textMaySwap(CURATED.find((m) => m.id === 'MOSS-Image')!, 16)).toBe(false)
  })

  it('names the recommended models a search means, however it spells them', () => {
    const refs = (q: string, source: 'hf' | 'civitai' = 'hf') => curatedHits(q, source, false).map((h) => h.ref)
    expect(refs('sd 3.5 large')).toEqual(['stabilityai/stable-diffusion-3.5-large'])
    expect(refs('Stable Diffusion 3.5 Large')).toEqual(['stabilityai/stable-diffusion-3.5-large'])
    expect(refs('flux schnell q4')).toEqual(['city96/FLUX.1-schnell-gguf'])
    const q4 = curatedHits('flux.1 schnell q4', 'hf', false)[0]
    expect([q4.file, q4.recommended, q4.title]).toEqual(['flux1-schnell-Q4_K_S.gguf', true, 'FLUX.1 [schnell] (4 bit)'])
    expect(refs('')).toEqual([])
    expect(refs('stable diffusion 3.5 large', 'civitai')).toEqual([])
  })

  it('the Intel build recommends only SD 1.x, SD 2.x and SDXL, the Apple-chip build all of them', () => {
    const intel = CURATED.filter((m) => offers(editionFor('x64'), m))
    expect(new Set(intel.map((m) => m.family))).toEqual(new Set(['SD 1.x', 'SD 2.x', 'SDXL']))
    expect(CURATED.every((m) => offers(editionFor('arm64'), m))).toBe(true)
  })

  it('offers the pre-quantized MLX packages on Apple chips only', () => {
    for (const id of ['FLUX.2-klein-4B-MLX-q4', 'Z-Image-Turbo-MLX-q4']) {
      const m = CURATED.find((c) => c.id === id)!
      expect(m.mlx).toBe(true)
      expect(offers(editionFor('arm64'), m)).toBe(true)
      expect(offers(editionFor('x64'), m)).toBe(false)
      // hidden by the mlx flag itself, even in a family the Intel build offers
      expect(offers(editionFor('x64'), { ...m, family: 'SDXL' })).toBe(false)
    }
    expect(CURATED.find((c) => c.id === 'Z-Image-Turbo-MLX-q4')!.ref).toBe('mflux-community/z-image-turbo-mflux-q4')
  })

  it('recommends LTX-2.5 from 16 GB, behind the licence the user accepts on Hugging Face', () => {
    const m = CURATED.find((c) => c.id === 'LTX-2.5-MLX-4bit')!
    expect(m).toMatchObject({ ref: 'dgrauet/ltx-2.5-mlx-q4', source: 'hf', family: 'LTX', group: 'base', min_ram_gb: 16, download_gb: 30.2, needs_token: 'hf', gated: true, nsfw: false })
    expect(memoryFit(m, 16)).toBe('memory')
  })
})
