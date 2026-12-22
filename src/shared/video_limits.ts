// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import type { Job } from './types'

/** LTX-2.3 at 1080p needed 15.96 GB and swapped on a 16 GB Mac, about an hour for 5 s (MEASUREMENTS 7cy) */
export const VIDEO_1080P_MIN_RAM_GB = 24

/** The longest video a model makes: LTX-2.3 20 s (its peak stays at 9.1 GB, the time grows, MEASUREMENTS 7cy), LTX-2.5 the same for now
 * (engines/mlx/ltx23.py LTX25_MAX_SECONDS), others 5 s. */
export const maxVideoSecondsFor = (arch: string | undefined): number => (arch === 'ltx23' || arch === 'ltx25' ? 20 : 5)

/** 720p videos are 704 px on the short and at most 1280 px on the long side (sizes.ts): more on either is 1080p (1088 square too). */
const MAX_720P_SHORT_SIDE = 704
const MAX_720P_LONG_SIDE = 1280

/** 1080p video: LTX-2.3 only (LTX-2.5 is not measured at 1080p yet; it also needs VIDEO_1080P_MIN_RAM_GB). */
export const takes1080pFor = (arch: string | undefined): boolean => arch === 'ltx23'

/** Why a video job may not run, the same limits the form keeps (the remote web UI and the history skip the form). */
export function videoLimitProblem(
  job: Pick<Job, 'videoSeconds' | 'videoAuto' | 'width' | 'height'>,
  arch: string | undefined,
  ramGb: number,
  isVideoModel = false,  // a job without seconds on a video model gets the engine's default length, its size still counts
): 'tooLong' | '1080p' | undefined {
  const video = isVideoModel || job.videoSeconds !== undefined || job.videoAuto === true
  if (!video) return undefined
  if (job.videoSeconds !== undefined && !(job.videoSeconds <= maxVideoSecondsFor(arch))) return 'tooLong'
  if ((Math.min(job.width, job.height) > MAX_720P_SHORT_SIDE || Math.max(job.width, job.height) > MAX_720P_LONG_SIDE) && (!takes1080pFor(arch) || ramGb < VIDEO_1080P_MIN_RAM_GB)) return '1080p'
  return undefined
}
