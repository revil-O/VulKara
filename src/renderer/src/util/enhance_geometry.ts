// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The settings of the built-in perspective tools on the Enhance page (engines/diffusers/upright.py, level.py, lens.py).
export type Edges = 'fill' | 'crop' | 'open'

/** Which extra fields a tool's task has. */
export const geometryFields = (task: string): { edges: boolean; angle: boolean; amount: boolean } => ({
  edges: ['upright', 'level', 'lens'].includes(task), angle: task === 'level', amount: task === 'lens',
})

/** How the empty corners may be handled; transparent ones need a single picture (a batch has no hand-over to Inpaint). */
export const edgeChoices = (batch: boolean): Edges[] => (batch ? ['crop', 'fill'] : ['crop', 'fill', 'open'])

/** The Inpaint mask of a picture with transparent corners: transparent or partly transparent = white (to change), the rest black, all opaque. */
export function alphaToMask(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length)
  for (let i = 0; i < rgba.length; i += 4) {
    out.fill(rgba[i + 3] < 255 ? 255 : 0, i, i + 3)
    out[i + 3] = 255
  }
  return out
}
