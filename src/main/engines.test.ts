// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const edition = vi.hoisted(() => ({ comfyui: true }))
vi.mock('electron', () => ({ app: { getPath: () => '/tmp', isPackaged: false, getAppPath: () => '/tmp' }, net: {}, safeStorage: {} }))
vi.mock('./settings', () => ({ getSettings: () => ({ runtime: 'auto' }), engineEnv: () => ({}), onSettingChanged: () => {} }))
vi.mock('./runtimes', () => ({ runtimePython: () => '/python', engineCommand: () => ({}) }))
vi.mock('./secrets', () => ({ getToken: () => undefined }))
vi.mock('@shared/edition', async (orig) => ({ ...(await orig<typeof import('@shared/edition')>()), EDITION: edition }))

import { engineFor, forgetMlxRefusals, refusedByMlx } from './engines'

// a model folder with this manifest, as the importer writes it for the MLX packages
function job(arch: string, manifest: Record<string, unknown> = {}): Record<string, unknown> {
  const dir = mkdtempSync(join(tmpdir(), 'vk-engines-'))
  writeFileSync(join(dir, 'model.json'), JSON.stringify({ arch, runtime: 'mlx', layout: 'repo', img2img: false, ...manifest }))
  return { model_dir: dir }
}

describe('engineFor: the pre-quantized MLX packages', () => {
  it('runs an MLX package only with MLX', () => {
    expect(engineFor(job('z_image_mlx'))).toBe('mlx')
    expect(engineFor(job('flux2_klein_mlx'))).toBe('mlx')
  })

  it('refuses an MLX package with an input picture, a mask or a control picture', () => {
    for (const extra of [{ input_image: 'a.png' }, { mask_image: 'm.png' }, { controlnet_image: 'c.png' }]) {
      expect(() => engineFor({ ...job('z_image_mlx'), ...extra })).toThrow(/text to picture/i)
    }
  })

  it('still runs other MLX-only models with an input picture', () => {
    expect(engineFor({ ...job('fibo2_mlx'), input_image: 'a.png' })).toBe('mlx')
    expect(engineFor({ ...job('ltx25'), input_image: 'a.png' })).toBe('mlx')  // LTX-2.5 from a start picture
  })
})

describe('engineFor: Qwen-Image 2.1 imported by the user', () => {
  // the import is a Diffusers model; MLX runs it as well when the plan fits (else MemoryError -> Diffusers)
  const qwen = (): Record<string, unknown> => job('qwen_image21', { runtime: 'diffusers', layout: 'repo' })

  it('sends a Qwen-Image 2.1 import to MLX without input picture', () => expect(engineFor(qwen())).toBe('mlx'))

  it('keeps Qwen-Image 2.1 on Diffusers with an input picture', () => {
    expect(engineFor({ ...qwen(), input_image: 'a.png' })).toBe('diffusers')
  })

  // mflux maps Qwen-Image 2.1 LoRAs (Qwen21LoRAMapping); one that does not fit is refused by the engine (MIN_APPLIED)
  it('sends a Qwen-Image 2.1 job with LoRAs to MLX too', () => {
    expect(engineFor({ ...qwen(), loras: [{ path: '/loras/x', scale: 1 }] })).toBe('mlx')
  })

  it('keeps a Qwen-Image 2.1 single file on Diffusers', () => {
    expect(engineFor(job('qwen_image21', { runtime: 'diffusers', layout: 'single_denoiser' }))).toBe('diffusers')
  })
})

describe('engineFor after MLX refused a Qwen-Image 2.1 job', () => {
  afterEach(() => forgetMlxRefusals())

  it('runs a job whose LoRA MLX cannot apply on Diffusers, later jobs of the model on MLX again', () => {
    const first = job('qwen_image21', { runtime: 'diffusers' })
    refusedByMlx(first, 'lora')
    expect(engineFor(first)).toBe('diffusers')
    expect(engineFor({ model_dir: first.model_dir })).toBe('mlx')
  })

  it('keeps a model MLX has too little memory for on Diffusers', () => {
    const first = job('qwen_image21', { runtime: 'diffusers' })
    refusedByMlx(first, 'memory')
    expect(engineFor({ model_dir: first.model_dir })).toBe('diffusers')
  })
})

describe('engineFor: a restricted build without ComfyUI', () => {
  afterEach(() => { edition.comfyui = true })

  it('refuses a ComfyUI model there and runs it otherwise', () => {
    const comfy = job('ming', { runtime: 'comfyui' })
    expect(engineFor(comfy)).toBe('comfyui')
    edition.comfyui = false
    expect(() => engineFor(comfy)).toThrow(/does not include/)
  })
})
