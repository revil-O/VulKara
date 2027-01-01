// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// One place that passes ⌘+ / ⌘− / ⌘0 (from the main process or the remote page) to the zoom surface under the pointer.
// A surface tells the main process while the pointer is over it, so the keys do not zoom the window then.

import type { ZoomDir } from '@shared/zoom_keys'

export interface ZoomTarget {
  zoomBy(k: number): void
  fit(): void
}

/** the step of the buttons */
export const ZOOM_STEP = 1.5

let hovered: ZoomTarget | undefined
let listening = false

const vkZoom = (): Window['vk']['zoom'] | undefined => (globalThis as { window?: Window }).window?.vk?.zoom

export function applyZoomKey(dir: ZoomDir): void {
  if (!hovered) return
  if (dir === 'fit') hovered.fit()
  else hovered.zoomBy(dir === 'in' ? ZOOM_STEP : 1 / ZOOM_STEP)
}

/** The main process forgets the pointer when the window loses the focus: tell it again when it comes back. */
export function onWindowFocus(): void {
  if (hovered) void vkZoom()?.hover(true)
}

export function registerZoom(target: ZoomTarget): { enter(): void; leave(): void; dispose(): void } {
  if (!listening) {
    listening = true
    vkZoom()?.onKey(applyZoomKey)
    ;(globalThis as { window?: Window }).window?.addEventListener?.('focus', onWindowFocus)
  }
  const leave = (): void => {
    if (hovered !== target) return
    hovered = undefined
    void vkZoom()?.hover(false)
  }
  return {
    enter: () => {
      hovered = target
      void vkZoom()?.hover(true)
    },
    leave,
    dispose: leave,
  }
}
