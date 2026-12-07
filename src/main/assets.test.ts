// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp', isPackaged: false, getAppPath: () => '/tmp' } }))
vi.mock('./settings', () => ({ lorasDir: () => '/tmp/loras', modelsDir: () => '/tmp/models' }))

const { bakeBlocked } = await import('./assets')

describe('baking LoRAs in', () => {
  it('is refused for models only MLX runs (as merge.py mergeable)', () => {
    expect(bakeBlocked({ name: 'klein q4', arch: 'flux2_klein_mlx', layout: 'repo' }, 'mlx')).toMatch(/MLX/)
    expect(bakeBlocked({ name: 'xl', arch: 'sdxl', layout: 'repo' }, 'diffusers')).toBeUndefined()
  })
})
