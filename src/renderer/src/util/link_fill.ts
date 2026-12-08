// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt

/** What a vulkara:// link does to the Models → Add form: fill it, ask first, leave it (same repository) or refuse (an import runs). */
export function linkFill(current: { ref: string; source: string }, repo: string, importing: boolean): 'fill' | 'ask' | 'busy' | 'same' {
  if (importing) return 'busy'
  const ref = current.ref.trim()
  if (!ref) return 'fill'
  return current.source === 'hf' && ref === repo ? 'same' : 'ask'
}
