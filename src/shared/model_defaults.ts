// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Model defaults, helper models and picture sizes without UI: shared by the renderer and the main process (image API).

import { samplersFor, sigmaFor } from './samplers'
import type { Asset } from './types'

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/** What a model suggests: its steps, guidance and size, and the sampler, sigma schedule and negative prompt its maker
 *  recommends (manifest defaults, read from the model card on import: engines/diffusers/maker_settings.py). A sampler
 *  the model can not take here counts as "Default". */
export function modelDefaults(model: Asset): { steps: number; guidance: number; width: number; height: number; sampler: string; sigmaSchedule: string; negativePrompt?: string } {
  const d = model.meta.defaults ?? {}
  const sampler = typeof d.sampler === 'string' && samplersFor(model.meta)?.includes(d.sampler) ? d.sampler : 'Default'
  const sigmaSchedule = sampler !== 'Default' ? sigmaFor(model.meta, sampler, d.sigma_schedule) : 'Default'
  return {
    steps: num(d.num_steps, 25), guidance: num(d.guidance_scale, 7), width: num(d.width, 1024), height: num(d.height, 1024), sampler, sigmaSchedule,
    ...(typeof d.negative_prompt === 'string' && d.negative_prompt ? { negativePrompt: d.negative_prompt } : {}),
  }
}

/** FLUX 3 Image Klein reads full scene captions: its prompt upsampler writes one from a short prompt (MLX runtime);
 * ERNIE-Image brings its own prompt enhancer, which does the same. */
export const takesUpsampler = (meta: Asset['meta'] | undefined): boolean => meta?.arch === 'flux3_klein' || meta?.arch === 'ernie_image'

/** The helper model a model needs before it can run (LTX-2.3's text encoder), '' for none. */
export const requiredHelper = (meta: Asset['meta'] | undefined): string => (meta?.arch === 'ltx23' ? 'ltx23_gemma' : '')
/** The helper model that writes the caption for a model (Models → Helper models). */
export const upsamplerHelper = (meta: Asset['meta'] | undefined): string => (meta?.arch === 'ernie_image' ? 'ernie_pe' : 'flux3_pup')

export const RATIOS: { label: string; w: number; h: number }[] = [
  { label: '1:1', w: 1, h: 1 },
  { label: '4:3', w: 4, h: 3 },
  { label: '3:2', w: 3, h: 2 },
  { label: '16:9', w: 16, h: 9 },
  { label: '3:4', w: 3, h: 4 },
  { label: '2:3', w: 2, h: 3 },
  { label: '9:16', w: 9, h: 16 },
]

const nearest = (value: number, choices: number[]): number =>
  choices.reduce((best, c) => (Math.abs(c - value) < Math.abs(best - value) ? c : best), choices[0])

/** Width and height for a ratio at about the pixel count of nativeW × nativeH, from the sizes the model takes. */
export function sizeForRatio(ratio: { w: number; h: number }, nativeW: number, nativeH: number, choices: number[]): [number, number] {
  const pixels = nativeW * nativeH
  const r = ratio.w / ratio.h
  return [nearest(Math.sqrt(pixels * r), choices), nearest(Math.sqrt(pixels / r), choices)]
}

/** The sizes offered when a model does not say which it takes. */
export const DEFAULT_SIZES = Array.from({ length: 13 }, (_, i) => 256 + i * 64)

/** Sizes "BxH" the API offers for a model: its default first, then one per aspect ratio. */
export function apiSizes(model: Asset): string[] {
  const d = modelDefaults(model)
  const choices = model.meta.resolutions?.length ? model.meta.resolutions : DEFAULT_SIZES
  const all = [`${d.width}x${d.height}`, ...RATIOS.map((r) => sizeForRatio(r, d.width, d.height, choices).join('x'))]
  return [...new Set(all)]
}

/** Plain text-to-image models the API may offer. */
export const isTextToImage = (model: Asset): boolean => {
  const m = model.meta
  return m.kind === 'image' && !m.inpaintOnly && !m.unsupported && !m.incomplete && !m.foreignMac
}
