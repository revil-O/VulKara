// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { photoToolEngine, toEngineJob } from './engine_job'
import type { Job } from './types'

const BASE: Job = {
  id: '1', page: 'restore', prompt: '', modelId: '', modelDir: '', width: 400, height: 600, seed: -1, steps: 0, inputImage: '/p.png',
  restore: { correct: true, repair: false, colorize: false, colorStrength: 1, sharpen: false, sharpness: 0.25, lock: true, maxChange: 0.06, rules: [], checkFaces: true },
}

describe('the engine job', () => {
  it('passes the prompt upsampler of FLUX 3 on, and nothing when it is off', () => {
    const job: Job = { id: '2', page: 'text', prompt: 'a fox', modelId: 'm', modelDir: '/m', width: 1024, height: 1024, seed: 7 }
    expect(toEngineJob({ ...job, upsample: true }).upsample).toBe(true)
    expect('upsample' in toEngineJob(job)).toBe(false)
  })

  it('passes a video without sound on as audio off, and nothing for one with sound', () => {
    const job: Job = { id: '4', page: 'video', prompt: 'a fox', modelId: 'm', modelDir: '/m', width: 768, height: 512, seed: 7, videoSeconds: 2 }
    expect(toEngineJob({ ...job, videoMute: true }).audio).toBe(false)
    expect('audio' in toEngineJob(job)).toBe(false)
    expect(toEngineJob(job).video_seconds).toBe(2)
    expect(toEngineJob({ ...job, videoSeconds: undefined, videoAuto: true }).video_auto).toBe(true)
    expect('video_auto' in toEngineJob(job)).toBe(false)
    // the remote web UI may send anything: only true asks for the automatic length
    expect('video_auto' in toEngineJob({ ...job, videoAuto: 'yes' as unknown as boolean })).toBe(false)
  })

  it('passes 30 fps and the finer depth model on, and nothing for the defaults', () => {
    const job: Job = { id: '5', page: 'video', prompt: 'a fox', modelId: 'm', modelDir: '/m', width: 768, height: 512, seed: 7, videoSeconds: 20 }
    expect(toEngineJob({ ...job, videoFps: 30 }).video_fps).toBe(30)
    expect('video_fps' in toEngineJob({ ...job, videoFps: 24 })).toBe(false)
    const control: Job = { ...job, page: 'text', controlnet: { type: 'Depth', image: '/c.png', weight: 1, preprocess: true } }
    expect('controlnet_depth_model' in toEngineJob(control)).toBe(false)
    expect(toEngineJob({ ...control, controlnet: { ...control.controlnet!, depthModel: 'base' } }).controlnet_depth_model).toBe('base')
  })

  it('passes keep the picture on only when it is on', () => {
    const job: Job = { id: '3', page: 'image', prompt: 'snow', modelId: 'm', modelDir: '/m', width: 1024, height: 1024, seed: 7, inputImage: '/in.png' }
    expect(toEngineJob({ ...job, keepPicture: true }).keep_picture).toBe(true)
    expect('keep_picture' in toEngineJob(job)).toBe(false)
  })

  it('passes the face detailer\'s strength on', () => {
    const job: Job = { id: '4', page: 'text', prompt: 'a crowd', modelId: 'm', modelDir: '/m', width: 1024, height: 1024, seed: 7 }
    expect(toEngineJob({ ...job, faceDetail: 0.4 }).face_detail).toBe(0.4)
    expect('face_detail' in toEngineJob(job)).toBe(false)
    expect(toEngineJob({ ...job, faceDetail: 5 }).face_detail).toBe(0.6)
    expect(toEngineJob({ ...job, faceDetail: 0.01 }).face_detail).toBe(0.2)
    expect('face_detail' in toEngineJob({ ...job, faceDetail: 'x' as never })).toBe(false)
  })
})

describe('removing an object for the engine', () => {
  it('passes the method with the picture and its mask, and no strength', () => {
    const job: Job = { id: '4', page: 'inpaint', prompt: '', modelId: '', modelDir: '', width: 800, height: 600, seed: 2, inputImage: '/in.png', maskImage: '/m.png', removeObject: { method: 'auto' } }
    const out = toEngineJob(job)
    expect(out).toMatchObject({ remove_object: { method: 'auto' }, input_image: '/in.png', mask_image: '/m.png', model_dir: '' })
    expect('inpaint_strength' in out).toBe(false)
    expect(out.remove_object).toEqual({ method: 'auto', objectclear: false })
    // the app allowed Auto to take ObjectClear: the engine must hear it
    expect(toEngineJob({ ...job, removeObject: { method: 'auto', objectclear: true } }).remove_object).toEqual({ method: 'auto', objectclear: true })
    expect('remove_object' in toEngineJob({ ...job, removeObject: undefined })).toBe(false)
  })
})

describe('Photo tool jobs for the engine', () => {
  const job: Job = { id: '9', page: 'enhance', prompt: '', modelId: '', modelDir: '', width: 400, height: 600, seed: -1, steps: 0, inputImage: '/p.png' }
  it('passes edges, angle and auto on, and nothing when they are not set', () => {
    const t = toEngineJob({ ...job, photoTool: { folder: 'builtin:level', edges: 'crop', angle: 2.5, auto: false } }).photo_tool as Record<string, unknown>
    expect(t).toMatchObject({ edges: 'crop', angle: 2.5, auto: false })
    const bare = toEngineJob({ ...job, photoTool: { folder: 'builtin:upright' } }).photo_tool as Record<string, unknown>
    for (const k of ['edges', 'angle', 'amount', 'auto', 'batch']) expect(k in bare).toBe(false)
  })
})

describe('Restore jobs for the engine', () => {
  it('fills in the defaults of the AI steps an older job or template does not have', () => {
    const r = toEngineJob(BASE).restore as Record<string, unknown>
    expect(r).toMatchObject({ correct_strength: 0.8, details: false, detail_level: 2, detail_strength: 1, faces: false, face_model: 'codeformer', face_fidelity: 0.9, face_strength: 0.6, scale: 1, consistency: false })
    expect(r.preview).toBeUndefined()
    expect(r.face_points).toBeUndefined()
  })

  it('passes the chosen steps, the faces as placed and a preview part', () => {
    const points: [number, number][][] = [[[1, 2], [3, 4], [5, 6], [7, 8], [9, 10]]]
    const job: Job = {
      ...BASE,
      restore: { ...BASE.restore!, details: true, detailLevel: 2.5, detailStrength: 0.7, faces: true, faceModel: 'restoreformer', faceFidelity: 1, faceStrength: 0.5, scale: 2, consistency: true, facePoints: points, preview: { x: 10, y: 20, w: 300, h: 300 } },
    }
    const r = toEngineJob(job).restore as Record<string, unknown>
    expect(r).toMatchObject({ details: true, detail_level: 2.5, detail_strength: 0.7, faces: true, face_model: 'restoreformer', face_fidelity: 1, face_strength: 0.5, scale: 2, consistency: true })
    expect(r.face_points).toEqual(points)
    expect(r.preview).toEqual({ x: 10, y: 20, w: 300, h: 300 })
  })
})

describe('the runtime of a photo tool job', () => {
  it('is MLX for SeedVR2 (the Upscale tool\'s Detailed variant) and the Diffusers runtime otherwise', () => {
    expect(photoToolEngine('detailed')).toBe('mlx')
    expect(photoToolEngine('natural')).toBe('diffusers')
    expect(photoToolEngine(undefined)).toBe('diffusers')
    expect(photoToolEngine('default')).toBe('diffusers')
  })
})
