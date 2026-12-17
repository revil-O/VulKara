// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp', isPackaged: false, getAppPath: () => '/tmp' } }))
vi.mock('./settings', () => ({ lorasDir: () => '/tmp/loras', modelsDir: () => '/tmp/models' }))

const { bakeBlocked, incompleteRefusal, weightsMissing } = await import('./assets')

describe('baking LoRAs in', () => {
  it('is refused for models only MLX runs (as merge.py mergeable)', () => {
    expect(bakeBlocked({ name: 'klein q4', arch: 'flux2_klein_mlx', layout: 'repo' }, 'mlx')).toMatch(/MLX/)
    expect(bakeBlocked({ name: 'xl', arch: 'sdxl', layout: 'repo' }, 'diffusers')).toBeUndefined()
  })
})

describe('a model folder without weights (incomplete)', () => {
  const made: string[] = []
  afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })))
  const folder = (files: string[]): string => {
    const dir = mkdtempSync(join(tmpdir(), 'vk-assets-'))
    made.push(dir)
    for (const f of files) {
      mkdirSync(dirname(join(dir, f)), { recursive: true })
      writeFileSync(join(dir, f), '')
    }
    return dir
  }
  const repo = { layout: 'repo', weights_dir: 'weights' }

  it('counts a Diffusers folder with only model_index.json as incomplete', () => {
    expect(weightsMissing(repo, folder(['weights/model_index.json']))).toBe(true)
    expect(weightsMissing(repo, folder([]))).toBe(true)
    expect(weightsMissing(repo, folder(['weights/model_index.json', 'weights/transformer/._x.safetensors']))).toBe(true)
  })
  it('never counts a valid layout as incomplete', () => {
    // Diffusers with shards and their index, and fp16 variant names
    expect(weightsMissing(repo, folder(['weights/model_index.json', 'weights/transformer/diffusion_pytorch_model-00001-of-00002.safetensors',
      'weights/transformer/diffusion_pytorch_model-00002-of-00002.safetensors', 'weights/transformer/diffusion_pytorch_model.safetensors.index.json']))).toBe(false)
    expect(weightsMissing(repo, folder(['weights/unet/diffusion_pytorch_model.fp16.safetensors']))).toBe(false)
    // MLX package (mflux saved model) in the same repo layout
    expect(weightsMissing(repo, folder(['weights/transformer/0.safetensors', 'weights/text_encoder/0.safetensors']))).toBe(false)
    // a folder imported in place: weights_dir absolute
    const own = folder(['vae/diffusion_pytorch_model.bin'])
    expect(weightsMissing({ layout: 'repo', weights_dir: own }, folder([]))).toBe(false)
    // single file (safetensors) and GGUF
    expect(weightsMissing({ layout: 'single_full', file: 'model.safetensors', base_dir: 'base' }, folder(['model.safetensors', 'base/model_index.json']))).toBe(false)
    expect(weightsMissing({ layout: 'single_denoiser', file: 'model.gguf', base_dir: 'base' }, folder(['model.gguf']))).toBe(false)
    // MLX native checkpoint in base/ (Krea 2)
    expect(weightsMissing({ layout: 'single_denoiser', file: 'base/transformer/krea.safetensors', base_dir: 'base' }, folder(['base/transformer/krea.safetensors']))).toBe(false)
    // ComfyUI files
    expect(weightsMissing({ layout: 'comfy_files', file: 'diffusion_model.gguf', files: { diffusion_model: 'diffusion_model.gguf' } }, folder(['diffusion_model.gguf']))).toBe(false)
    // a single file linked from the user's folder
    const dir = folder([])
    symlinkSync(join(own, 'vae/diffusion_pytorch_model.bin'), join(dir, 'model.safetensors'))
    expect(weightsMissing({ layout: 'single_full', file: 'model.safetensors' }, dir)).toBe(false)
  })
  it('counts a missing single file, ComfyUI file or a dead link as incomplete', () => {
    expect(weightsMissing({ layout: 'single_denoiser', file: 'model.safetensors', base_dir: 'base' }, folder(['base/model_index.json']))).toBe(true)
    expect(weightsMissing({ layout: 'comfy_files', file: 'diffusion_model.safetensors', files: { diffusion_model: 'diffusion_model.safetensors' } }, folder(['vae.safetensors']))).toBe(true)
    const dir = folder([])
    symlinkSync(join(dir, 'gone.safetensors'), join(dir, 'model.safetensors'))
    expect(weightsMissing({ layout: 'single_full', file: 'model.safetensors' }, dir)).toBe(true)
  })
  it('does not count a model on a drive that is not plugged in as incomplete', () => {
    expect(weightsMissing({ layout: 'repo', weights_dir: '/Volumes/vk-not-plugged-in/models/x' }, folder([]))).toBe(false)
    expect(weightsMissing({ layout: 'single_full', file: '/Volumes/vk-not-plugged-in/x.safetensors' }, folder([]))).toBe(false)
    // Ideogram 4: the user's file on another disk, linked into base/ (importer.py _link_or_symlink)
    const dir = folder([])
    mkdirSync(join(dir, 'base/transformer'), { recursive: true })
    symlinkSync('/Volumes/vk-not-plugged-in/x.safetensors', join(dir, 'base/transformer/model.safetensors'))
    expect(weightsMissing({ layout: 'single_denoiser', file: 'base/transformer/model.safetensors' }, dir)).toBe(false)
    // the same link inside a repo's weights folder
    const repoDir = folder(['weights/model_index.json'])
    symlinkSync('/Volumes/vk-not-plugged-in/x.safetensors', join(repoDir, 'weights/model.safetensors'))
    expect(weightsMissing(repo, repoDir)).toBe(false)
  })
  it('does not count a weights folder the app may not read (privacy) as incomplete', () => {
    const dir = folder(['weights/transformer/x.safetensors'])
    chmodSync(join(dir, 'weights'), 0o000)
    try {
      expect(weightsMissing(repo, dir)).toBe(false)
    } finally {
      chmodSync(join(dir, 'weights'), 0o755)
    }
  })
  it('refuses a job for it with a sentence, not a traceback', () => {
    expect(incompleteRefusal({ ...repo, display_name: 'Mein Modell' }, folder(['weights/model_index.json']))).toMatch(/Mein Modell/)
    expect(incompleteRefusal(repo, folder(['weights/a/b.safetensors']))).toBeUndefined()
  })
})
