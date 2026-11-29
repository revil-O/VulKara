// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { existsSync, mkdirSync, mkdtempSync, statSync, readdirSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../shared/develop'
import { loadPresets, loadSettings, removePreset, savePreset, saveSettings, settingsKey } from './develop_store'

let dir: string
let photo: string
beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), 'vk-develop-'))
  dir = join(root, 'data')
  const pdir = join(root, 'photos')
  mkdirSync(pdir)
  photo = join(pdir, 'a.dng')
  writeFileSync(photo, 'raw')
})

describe('develop store', () => {
  it('finds the settings of a photo only while it is unchanged', () => {
    saveSettings(dir, photo, { ...DEFAULT_SETTINGS, exposure: 1 })
    expect(loadSettings(dir, photo)?.exposure).toBe(1)
    utimesSync(photo, new Date(), new Date(Date.now() + 5000))
    expect(loadSettings(dir, photo)).toBeUndefined()
  })

  it('keeps the settings at develop/settings/<key>.json in the data folder', () => {
    saveSettings(dir, photo, DEFAULT_SETTINGS)
    const st = statSync(photo)
    expect(existsSync(join(dir, 'develop', 'settings', `${settingsKey(photo, st.size, st.mtimeMs)}.json`))).toBe(true)
  })

  it('never writes next to the photo', () => {
    saveSettings(dir, photo, DEFAULT_SETTINGS)
    expect(readdirSync(dirname(photo))).toEqual([basename(photo)])
  })

  it('keeps presets by name', () => {
    savePreset(dir, 'Studio', DEFAULT_SETTINGS)
    expect(Object.keys(loadPresets(dir))).toEqual(['Studio'])
    removePreset(dir, 'Studio')
    expect(loadPresets(dir)).toEqual({})
  })

  it('makes a 32 character key', () => {
    expect(settingsKey('/x', 1, 2)).toMatch(/^[0-9a-f]{32}$/)
  })
})
