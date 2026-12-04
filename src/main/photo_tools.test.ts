// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { installedTools, recommendedTools } from './photo_tools'

describe('photo tools', () => {
  it('lists the catalog with what is installed, and only folders that are photo tools', () => {
    const tools = mkdtempSync(join(tmpdir(), 'vk-tools-'))
    mkdirSync(join(tools, 'sam21-tiny'))
    writeFileSync(join(tools, 'sam21-tiny', 'tool.json'), JSON.stringify({
      type: 'photo_tool', name: 'Select objects (SAM 2.1)', task: 'select', kind: 'segment', recommended: 'sam21-tiny', licence: 'Apache-2.0',
    }))
    mkdirSync(join(tools, 'mine'))
    writeFileSync(join(tools, 'mine', 'tool.json'), JSON.stringify({ type: 'photo_tool', name: 'Mine', kind: 'image', scale: 2, task: 'custom' }))
    mkdirSync(join(tools, 'not-a-tool'))
    writeFileSync(join(tools, 'not-a-tool', 'tool.json'), JSON.stringify({ type: 'lora' }))
    const installed = installedTools(tools)
    expect(installed.map((t) => t.name)).toEqual(['Upright', 'Horizon', 'Lens distortion', 'Mine', 'Select objects (SAM 2.1)'])
    expect(installed[3]).toMatchObject({ kind: 'image', scale: 2, runtime: 'onnx' })
    const recommended = recommendedTools(resolve('engines'), tools)
    expect(recommended.length).toBeGreaterThanOrEqual(6)
    expect(recommended.find((t) => t.id === 'sam21-tiny')).toMatchObject({ installed: true, runtime: 'onnx' })
    expect(recommended.find((t) => t.id === 'nafnet-deblur')).toMatchObject({ installed: false, licence: 'MIT', kind: 'image', runtime: 'onnx' })
    expect(recommended.find((t) => t.id === 'scunet-real')).toMatchObject({ task: 'denoise', runtime: 'torch' })
    expect(recommended.find((t) => t.id === 'fbcnn-color')).toMatchObject({ task: 'dejpeg', runtime: 'torch', quality: true })
    const scunet = recommended.find((t) => t.id === 'scunet-real')
    expect(scunet).toMatchObject({ defaultLabel: 'Natural', quality: false })
    expect(scunet?.variants).toEqual([expect.objectContaining({ id: 'sharp', label: 'Sharp', sizeMb: 72 })])
    // Apple Vision: no download, so no size
    expect(recommended.find((t) => t.id === 'birefnet-lite')?.variants).toEqual([expect.objectContaining({ id: 'vision', label: 'Apple Vision (fast)', sizeMb: 0 })])
    expect(recommended.find((t) => t.id === 'swinir-real-x4')?.variants).toEqual([
      expect.objectContaining({ id: 'natural', label: 'Natural (slow)', sizeMb: 140, maxOutput: undefined, warning: undefined }),
      // SeedVR2: its own limit and a warning, both carried to the Enhance page
      expect.objectContaining({ id: 'detailed', label: 'Detailed (AI, very slow)', sizeMb: 6947, maxOutput: 2048, warning: expect.stringContaining('Invents detail') }),
    ])
    expect(installedTools(join(tools, 'missing')).map((t) => t.folder)).toEqual(['builtin:upright', 'builtin:level', 'builtin:lens'])
  })

  it('always offers the built-in Upright tool, which runs without a model', () => {
    const [first] = installedTools(join(tmpdir(), 'vk-no-tools'))
    expect(first).toMatchObject({ folder: 'builtin:upright', task: 'upright', kind: 'image', runtime: 'builtin', scale: 1, licence: 'PolyForm-Noncommercial-1.0.0' })
    expect(first.description.length).toBeGreaterThan(20)
    expect(installedTools(join(tmpdir(), 'vk-no-tools')).map((t) => [t.folder, t.task])).toEqual([['builtin:upright', 'upright'], ['builtin:level', 'level'], ['builtin:lens', 'lens']])
  })
})
