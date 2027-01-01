// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Which zoom step ⌘+ / ⌘− / ⌘0 ask for: the app's main process (before-input-event) and the remote web UI (keydown) share it.

export type ZoomDir = 'in' | 'out' | 'fit'
export interface ZoomInput {
  type: string
  key: string
  code: string
  meta: boolean
  control: boolean
  alt: boolean
}

/** The zoom step a key press asks for (keyDown with ⌘ only; ⌘= and the numpad keys count too). */
export function zoomKeyOf(input: ZoomInput): ZoomDir | undefined {
  if (input.type !== 'keyDown' || !input.meta || input.control || input.alt) return undefined
  if (input.key === '+' || input.key === '=' || input.code === 'NumpadAdd') return 'in'
  if (input.key === '-' || input.code === 'NumpadSubtract') return 'out'
  if (input.key === '0' || input.code === 'Numpad0') return 'fit'
  return undefined
}
