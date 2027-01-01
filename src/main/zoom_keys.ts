// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// ⌘+ / ⌘− / ⌘0 over a zoomable picture zoom that picture instead of the window. The page reports whether the pointer
// is over one (zoom:hover); 'before-input-event' comes before the page's keydown and the menu shortcuts, so
// preventDefault keeps the window zoom (menu roles) from also firing. Anywhere else the keys act as before.

import type { WebContents } from 'electron'
import { zoomKeyOf } from '@shared/zoom_keys'

export { zoomKeyOf, type ZoomDir, type ZoomInput } from '@shared/zoom_keys'

// per window (webContents id): the pointer is over a zoomable picture
const hovering = new Set<number>()

export function setZoomHover(id: number, on: boolean): void {
  if (on) hovering.add(id)
  else hovering.delete(id)
}

export function attachZoomKeys(wc: WebContents): void {
  const id = wc.id
  const clear = (): void => void hovering.delete(id)
  wc.on('before-input-event', (event, input) => {
    const dir = hovering.has(id) ? zoomKeyOf(input) : undefined
    if (!dir) return
    event.preventDefault()
    wc.send('zoom:key', dir)
  })
  wc.on('blur', clear)
  wc.on('did-start-loading', clear)
  wc.on('destroyed', clear)
}
