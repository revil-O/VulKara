// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it, vi } from 'vitest'
import { apiJob, JobWaiters, toPng } from './api_jobs'
import { ApiRefusal, type ApiRequest } from './api_server'
import type { QueuedJob } from '@shared/api'
import type { Asset } from '@shared/types'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])

describe('toPng', () => {
  it('hands PNG bytes back as they are', () => {
    const convert = vi.fn()
    expect(toPng(PNG, convert)).toBe(PNG)
    expect(convert).not.toHaveBeenCalled()
  })

  it('converts anything else (a JPEG export) to PNG', () => {
    const convert = vi.fn(() => PNG)
    expect(toPng(JPEG, convert)).toBe(PNG)
    expect(convert).toHaveBeenCalledWith(JPEG)
  })

  it('leaves empty bytes empty, so the server can refuse them', () => {
    expect(toPng(Buffer.alloc(0), () => Buffer.alloc(0))).toHaveLength(0)
  })
})

const job = (id: string, state: QueuedJob['state'], more: Partial<QueuedJob> = {}): QueuedJob => ({
  job: { id, page: 'text', prompt: 'p', modelId: 'm', modelDir: '/m', width: 512, height: 512, seed: 1 },
  state, progress: -1, status: '', results: [], addedAt: 0, ...more,
})

describe('JobWaiters', () => {
  it('resolves once every id has ended, with its outcome', async () => {
    let jobs = [job('a', 'running'), job('b', 'waiting')]
    const waiters = new JobWaiters(() => jobs)
    let outcome: unknown
    void waiters.wait(['a', 'b']).then((o) => { outcome = o })
    jobs = [job('a', 'done', { results: ['/i/a.png'] }), job('b', 'running')]
    waiters.changed()
    await Promise.resolve()
    expect(outcome).toBeUndefined()
    jobs = [job('a', 'done', { results: ['/i/a.png'] }), job('b', 'failed', { error: 'blocked', filtered: true })]
    waiters.changed()
    await Promise.resolve()
    expect(outcome).toEqual([{ state: 'done', files: ['/i/a.png'] }, { state: 'failed', error: 'blocked', filtered: true }])
    expect(waiters.size).toBe(0)
  })

  it('counts a job that left the queue (cancelled while waiting) as cancelled', async () => {
    let jobs = [job('a', 'waiting')]
    const waiters = new JobWaiters(() => jobs)
    const outcome = waiters.wait(['a'])
    jobs = []
    waiters.changed()
    expect(await outcome).toEqual([{ state: 'cancelled' }])
    expect(waiters.size).toBe(0)
  })

  it('answers at once for jobs that already ended', async () => {
    const waiters = new JobWaiters(() => [job('a', 'cancelled')])
    expect(await waiters.wait(['a'])).toEqual([{ state: 'cancelled' }])
    expect(waiters.size).toBe(0)
  })

  it('tells which ids are still open, so a cancel never removes a finished job', () => {
    const waiters = new JobWaiters(() => [job('a', 'done'), job('b', 'running'), job('c', 'waiting')])
    expect(waiters.open(['a', 'b', 'c', 'gone'])).toEqual(['b', 'c'])
  })
})

const asset = (meta: Record<string, unknown>): Asset => ({ id: 'm1', folder: '/models/m1', meta: { kind: 'image', ...meta } }) as unknown as Asset
const req: ApiRequest = { model: 'm1', prompt: 'a cat', n: 1, width: 768, height: 1344 }

describe('apiJob', () => {
  it('a text job with the model defaults, seed -1, label api and no AI label', () => {
    const job = apiJob(asset({ arch: 'sdxl', defaults: { num_steps: 30, guidance_scale: 5 } }), req, false)
    expect(job).toEqual({ page: 'text', prompt: 'a cat', modelId: 'm1', modelDir: '/models/m1', width: 768, height: 1344, steps: 30, guidance: 5, seed: -1, label: 'api' })
    expect(job.aiLabel).toBeUndefined()
  })

  it('steps and guidance of the request win over the defaults', () => {
    const job = apiJob(asset({ defaults: { num_steps: 30, guidance_scale: 5 } }), { ...req, steps: 8, guidance: 0 }, false)
    expect(job).toMatchObject({ steps: 8, guidance: 0 })
  })

  it('sampler and sigma schedule only when not Default', () => {
    const plain = apiJob(asset({ family: 'sdxl', runtime: 'diffusers' }), req, false)
    expect(plain.sampler).toBeUndefined()
    expect(plain.sigmaSchedule).toBeUndefined()
    const set = apiJob(asset({ family: 'sdxl', runtime: 'diffusers', defaults: { sampler: 'DPM++ 2M', sigma_schedule: 'Karras' } }), req, false)
    expect(set).toMatchObject({ sampler: 'DPM++ 2M', sigmaSchedule: 'Karras' })
  })

  it('the maker negative prompt only for a model that takes one', () => {
    const defaults = { negative_prompt: 'blurry' }
    expect(apiJob(asset({ negativePrompt: true, defaults }), req, false).negativePrompt).toBe('blurry')
    expect(apiJob(asset({ defaults }), req, false).negativePrompt).toBeUndefined()
    expect(apiJob(asset({ negativePrompt: true }), req, false).negativePrompt).toBeUndefined()
  })

  it('the prompt enhancer when the model takes it and it is installed, else refused', () => {
    expect(apiJob(asset({ arch: 'flux3_klein' }), req, true).upsample).toBe(true)
    expect(apiJob(asset({ arch: 'sdxl' }), req, true).upsample).toBeUndefined()
    for (const arch of ['flux3_klein', 'ernie_image']) {
      expect(() => apiJob(asset({ arch }), req, false)).toThrow(ApiRefusal)
      try {
        apiJob(asset({ arch }), req, false)
      } catch (err) {
        expect(err).toMatchObject({ status: 400, code: 'enhancer_missing', message: expect.stringContaining('prompt enhancer') })
      }
    }
  })

  it('a prohibited prompt is refused with 400 before the queue', () => {
    expect(() => apiJob(asset({}), { ...req, prompt: 'nude child' }, false)).toThrow(ApiRefusal)
    try {
      apiJob(asset({}), { ...req, prompt: 'nude child' }, false)
    } catch (err) {
      expect(err).toMatchObject({ status: 400, code: 'prompt_refused' })
    }
  })
})
