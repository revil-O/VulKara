// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Picture sizes: a model works best around its native pixel count; an aspect ratio picks the size closest to it.
import { DEFAULT_SIZES, RATIOS, sizeForRatio } from '@shared/model_defaults'
export { DEFAULT_SIZES, RATIOS, sizeForRatio }

/** The ratio label a size has, if it is one of the offered ones. */
export function ratioOf(width: number, height: number, nativeW: number, nativeH: number, choices: number[]): string | undefined {
  return RATIOS.find((r) => {
    const [w, h] = sizeForRatio(r, nativeW, nativeH, choices)
    return w === width && h === height
  })?.label
}

export type VideoResolution = '480p' | '720p' | '1080p'
// shorter side of a video (Wan sizes are multiples of 32, LTX-2.3's of 64: 1080 → 1088)
const SHORT_SIDE: Record<VideoResolution, number> = { '480p': 480, '720p': 704, '1080p': 1088 }
const MAX_LONG_SIDE: Record<VideoResolution, number> = { '480p': 1280, '720p': 1280, '1080p': 1920 }
export { VIDEO_1080P_MIN_RAM_GB } from '@shared/video_limits'

/** The size of a video with the proportions of its start picture (16:9 while that is not known). */
export function videoSize(picture: [number, number] | undefined, resolution: VideoResolution): [number, number] {
  const short = SHORT_SIDE[resolution]
  const ratio = picture && picture[0] && picture[1] ? picture[0] / picture[1] : 16 / 9
  const landscape = ratio >= 1
  const long = Math.min(MAX_LONG_SIDE[resolution], Math.round((short * (landscape ? ratio : 1 / ratio)) / 32) * 32)
  return landscape ? [long, short] : [short, long]
}
