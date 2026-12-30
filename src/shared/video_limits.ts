// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import type { Job } from './types'

/** LTX-2.3 at 1080p needed 15.96 GB and swapped on a 16 GB Mac, about an hour for 5 s (MEASUREMENTS 7cy) */
export const VIDEO_1080P_MIN_RAM_GB = 24

/** LTX-2.5 at 1080p on 24 GB: 5 s took 75 min, 10 s held in memory, 20 s did not finish (MEASUREMENTS 7dx;
 * engines/mlx/ltx23.py LTX25_1080P_MAX_SECONDS) */
const LTX25_1080P_MAX_SECONDS = 10

/** The longest video a model makes: LTX-2.3 20 s (its peak stays at 9.1 GB, the time grows, MEASUREMENTS 7cy), LTX-2.5 the same
 * (engines/mlx/ltx23.py LTX25_MAX_SECONDS) but 10 s at 1080p, others 5 s. */
export const maxVideoSecondsFor = (arch: string | undefined, is1080p = false): number =>
  arch === 'ltx25' && is1080p ? LTX25_1080P_MAX_SECONDS : arch === 'ltx23' || arch === 'ltx25' ? 20 : 5

/** 720p videos are 704 px on the short and at most 1280 px on the long side (sizes.ts): more on either is 1080p (1088 square too). */
const MAX_720P_SHORT_SIDE = 704
const MAX_720P_LONG_SIDE = 1280

/** The size LTX makes from an asked one: the 64 px grid, at least 256 px a side (engines/mlx/ltx23.py snap). */
export const snapLtx = (width: number, height: number): [number, number] =>
  [width, height].map((v) => Math.max(256, Math.round(v / 64) * 64)) as [number, number]

/** More than 720p on either side (a 1088 square too). */
export const is1080pSize = (width: number, height: number): boolean => Math.min(width, height) > MAX_720P_SHORT_SIDE || Math.max(width, height) > MAX_720P_LONG_SIDE

/** 1080p video: LTX-2.3 and LTX-2.5 (LTX-2.5 at most 10 s there), both from VIDEO_1080P_MIN_RAM_GB. */
export const takes1080pFor = (arch: string | undefined): boolean => arch === 'ltx23' || arch === 'ltx25'

/** Why a video job may not run, the same limits the form keeps (the remote web UI and the history skip the form). */
export function videoLimitProblem(
  job: Pick<Job, 'videoSeconds' | 'videoAuto' | 'width' | 'height'>,
  arch: string | undefined,
  ramGb: number,
  isVideoModel = false,  // a job without seconds on a video model gets the engine's default length, its size still counts
): 'tooLong' | '1080p' | undefined {
  const video = isVideoModel || job.videoSeconds !== undefined || job.videoAuto === true
  if (!video) return undefined
  const [w, h] = arch === 'ltx23' || arch === 'ltx25' ? snapLtx(job.width, job.height) : [job.width, job.height]
  const big = is1080pSize(w, h)
  if (job.videoSeconds !== undefined && !(job.videoSeconds <= maxVideoSecondsFor(arch, big))) return 'tooLong'
  if (big && (!takes1080pFor(arch) || ramGb < VIDEO_1080P_MIN_RAM_GB)) return '1080p'
  return undefined
}
