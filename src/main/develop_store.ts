// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type DevelopSettings, cleanSettings } from '../shared/develop'

// Size and mtime are part of the key, so settings only apply while the photo is unchanged.
export const settingsKey = (path: string, size: number, mtimeMs: number): string =>
  createHash('sha256').update(`${path}\0${size}\0${mtimeMs}`).digest('hex').slice(0, 32)

// Atomic write; everything lives in the data folder, never next to the photo.
function writeJson(file: string, data: unknown): void {
  mkdirSync(join(file, '..'), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(data))
  renameSync(tmp, file)
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

function fileOf(dir: string, path: string): string {
  const st = statSync(path)
  return join(dir, 'develop', 'settings', `${settingsKey(path, st.size, st.mtimeMs)}.json`)
}

export function loadSettings(dir: string, path: string): DevelopSettings | undefined {
  let file: string
  try {
    file = fileOf(dir, path)
  } catch {
    return undefined
  }
  return existsSync(file) ? cleanSettings(readJson(file)) : undefined
}

export function saveSettings(dir: string, path: string, s: DevelopSettings): void {
  writeJson(fileOf(dir, path), cleanSettings(s))
}

const presetFile = (dir: string): string => join(dir, 'develop', 'presets.json')

export function loadPresets(dir: string): Record<string, DevelopSettings> {
  const raw = readJson(presetFile(dir))
  const out: Record<string, DevelopSettings> = {}
  if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw)) out[k] = cleanSettings(v)
  return out
}

export function savePreset(dir: string, name: string, s: DevelopSettings): void {
  writeJson(presetFile(dir), { ...loadPresets(dir), [name]: cleanSettings(s) })
}

export function removePreset(dir: string, name: string): void {
  const all = loadPresets(dir)
  delete all[name]
  writeJson(presetFile(dir), all)
}
