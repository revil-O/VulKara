// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The image API's view of the queue: the job of a request, waiting for its jobs to end, and its pictures always as
// PNG. Without Electron, so it can be tested.

import type { QueuedJob } from '@shared/api'
import { prohibitedPrompt } from '@shared/content_policy'
import { englishText } from '@shared/i18n'
import { modelDefaults, takesUpsampler } from '@shared/model_defaults'
import type { Asset, Job } from '@shared/types'
import { ApiRefusal, isPng, type ApiOutcome, type ApiRequest } from './api_server'

/** The text-to-image job of a request with what the app sets by itself for this model; throws ApiRefusal (400) for a
 *  prohibited prompt or a missing prompt enhancer, as the app's Generate page refuses both. */
export function apiJob(asset: Asset, req: ApiRequest, helperInstalled: boolean): Omit<Job, 'id'> {
  // checked here in English; the queue checks again, in the app's language
  const prohibited = prohibitedPrompt(req.prompt, 'en')
  if (prohibited) throw new ApiRefusal(prohibited)
  const d = modelDefaults(asset)
  const job: Omit<Job, 'id'> = {
    page: 'text', prompt: req.prompt, modelId: asset.id, modelDir: asset.folder, width: req.width, height: req.height,
    steps: req.steps ?? d.steps, guidance: req.guidance ?? d.guidance, seed: -1, label: 'api',
  }
  if (d.sampler !== 'Default') job.sampler = d.sampler
  if (d.sigmaSchedule !== 'Default') job.sigmaSchedule = d.sigmaSchedule
  if (asset.meta.negativePrompt && d.negativePrompt) job.negativePrompt = d.negativePrompt
  if (takesUpsampler(asset.meta)) {
    if (!helperInstalled) throw new ApiRefusal('The prompt enhancer for this model is not installed: install it in VulKara on the Generate page', 400, 'enhancer_missing')
    job.upsample = true
  }
  return job
}

/** The picture as PNG: PNG bytes as they are, anything else (a JPEG export of a model) through convert. */
export const toPng = (buf: Buffer, convert: (buf: Buffer) => Buffer): Buffer => (isPng(buf) ? buf : convert(buf))

/** How a job ended, undefined while it has not; a job no longer in the queue was cancelled while it waited. */
function outcomeOf(q: QueuedJob | undefined): ApiOutcome | undefined {
  if (!q || q.state === 'cancelled') return { state: 'cancelled' }
  if (q.state === 'done') return { state: 'done', files: q.results }
  // the queue's errors can be in the app's language: the API answers in English
  if (q.state === 'failed') return { state: 'failed', error: englishText(q.error ?? ''), ...(q.filtered ? { filtered: true } : {}) }
  return undefined
}

/** Waits for jobs by id: changed() is called on every queue change, so nothing polls. */
export class JobWaiters {
  private readonly waiting = new Set<(jobs: QueuedJob[]) => boolean>()

  constructor(private readonly snapshot: () => QueuedJob[]) {}

  wait(ids: string[]): Promise<ApiOutcome[]> {
    return new Promise((resolve) => {
      const check = (jobs: QueuedJob[]): boolean => {
        const outcomes = ids.map((id) => outcomeOf(jobs.find((j) => j.job.id === id)))
        if (outcomes.some((o) => !o)) return false
        resolve(outcomes as ApiOutcome[])
        return true
      }
      if (!check(this.snapshot())) this.waiting.add(check)
    })
  }

  changed(): void {
    if (!this.waiting.size) return
    // one snapshot for every waiter: progress changes the queue many times a second
    const jobs = this.snapshot()
    for (const check of [...this.waiting]) if (check(jobs)) this.waiting.delete(check)
  }

  /** The ids still waiting or running: cancelling a finished job would take it off the queue page. */
  open(ids: string[]): string[] {
    const jobs = this.snapshot()
    return ids.filter((id) => jobs.some((j) => j.job.id === id && (j.state === 'waiting' || j.state === 'running')))
  }

  /** waits not yet resolved */
  get size(): number {
    return this.waiting.size
  }
}
