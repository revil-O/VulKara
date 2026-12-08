// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { maxVideoSecondsFor, videoLimitProblem } from './video_limits'

describe('maxVideoSecondsFor', () => {
  it('gives LTX-2.3 20 s and everything else 5 s', () => {
    expect(maxVideoSecondsFor('ltx23')).toBe(20)
    expect(maxVideoSecondsFor('wan21')).toBe(5)
    expect(maxVideoSecondsFor(undefined)).toBe(5)
  })
})

describe('videoLimitProblem', () => {
  it('refuses a video longer than its model makes', () => {
    expect(videoLimitProblem({ videoSeconds: 21, width: 1280, height: 704 }, 'ltx23', 32)).toBe('tooLong')
    expect(videoLimitProblem({ videoSeconds: 600, width: 832, height: 480 }, 'wan21', 64)).toBe('tooLong')
  })
  it('refuses 1080p below 24 GB or on a model other than LTX-2.3', () => {
    const job = { videoSeconds: 5, width: 1920, height: 1088 }
    expect(videoLimitProblem(job, 'ltx23', 16)).toBe('1080p')
    expect(videoLimitProblem(job, 'ltx23', 24)).toBeUndefined()
    expect(videoLimitProblem(job, 'wan21', 64)).toBe('1080p')
  })
  it('counts a square 1088 start picture as 1080p, real 720p sizes stay allowed', () => {
    expect(videoLimitProblem({ videoSeconds: 5, width: 1088, height: 1088 }, 'ltx23', 16)).toBe('1080p')
    expect(videoLimitProblem({ videoSeconds: 5, width: 1280, height: 704 }, 'ltx23', 16)).toBeUndefined()
    expect(videoLimitProblem({ videoSeconds: 5, width: 704, height: 1280 }, 'ltx23', 16)).toBeUndefined()
  })
  it('checks the size also when a video job has no seconds', () => {
    expect(videoLimitProblem({ width: 1920, height: 1088 }, 'ltx23', 16, true)).toBe('1080p')
    expect(videoLimitProblem({ width: 1536, height: 1536 }, 'sdxl', 16, false)).toBeUndefined()
  })
  it('leaves a picture job alone', () => {
    expect(videoLimitProblem({ width: 1536, height: 1536 }, undefined, 16)).toBeUndefined()
  })
})
