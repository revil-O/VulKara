// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// How a press on a zoomed picture moves it (ZoomPan).

/** pixels a left-button press may move before it drags the picture; less stays a click (selecting on Enhance) */
export const DRAG_SLOP = 4

/** Space or the middle button move it at once; the left button only where the page allows it, after the slop. */
export function panMode(button: number, space: boolean, drag: boolean): 'now' | 'slop' | undefined {
  if (space || button === 1) return 'now'
  return drag && button === 0 ? 'slop' : undefined
}

export const pastSlop = (dx: number, dy: number): boolean => Math.hypot(dx, dy) > DRAG_SLOP

/** No button pressed any more: the release went elsewhere (a ctrl-click menu, ⌘Tab), so the drag is over. */
export const dragOver = (ev: { buttons: number }): boolean => ev.buttons === 0
