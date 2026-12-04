# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""The empty edges of a warped photo (tilted horizon, straightened lines): filled, cropped away or left open."""
import cv2
import numpy as np
from PIL import Image

import restore

FILL_LIMIT = 0.12  # more empty area than this share of the frame is not filled (LaMa would invent too much)
GROW = 3  # px the filled area reaches into the picture, for a soft transition


def inner_box(valid):
    """The largest upright rectangle (x0, y0, x1, y1) inside the valid area, searched on a coarse grid."""
    h, w = valid.shape
    k = max(1, max(h, w) // 300)
    small = valid[::k, ::k]
    rows = []
    for r in small:
        xs = np.flatnonzero(r)
        rows.append((xs[0], xs[-1]) if len(xs) and xs[-1] - xs[0] + 1 == len(xs) else (None, None))
    best, box = 0, (0, 0, w, h)
    n = len(rows)
    for top in range(n):
        if rows[top][0] is None:
            continue
        left, right = rows[top]
        for bottom in range(top, n):
            if rows[bottom][0] is None:
                break
            left, right = max(left, rows[bottom][0]), min(right, rows[bottom][1])
            if right <= left:
                break
            area = (right - left + 1) * (bottom - top + 1)
            if area > best:
                best, box = area, (left * k, top * k, (right + 1) * k, (bottom + 1) * k)
    # one pixel in from each side: the edge rows of the grid may still touch the empty corner
    x0, y0, x1, y1 = box
    return x0 + k, y0 + k, min(w, x1) - k, min(h, y1) - k


def _tiles(empty):
    """Squares along the empty edges: side max(256, 3 x the fill depth), on a grid over the picture, so neither a wedge
    across the whole width nor a ring round all four sides (pincushion) becomes one square squeezed into LaMa's 512 px."""
    h, w = empty.shape
    depth = int(np.ceil(cv2.distanceTransform(empty, cv2.DIST_L2, 3).max()))  # furthest any empty pixel lies from the picture
    side = min(max(256, 3 * depth), max(w, h))
    return [restore.square(tx, ty, side, side, w, h) for ty in range(0, h, side) for tx in range(0, w, side)
            if empty[ty:ty + side, tx:tx + side].any()]


def finish(warped, valid, edges, report=None, note=None):
    """The warped photo (h, w, 3) with its empty edges (~valid) dealt with: "crop" (also for any other value), "fill" or
    "open" (RGBA)."""
    note = note or (lambda _text: None)
    if edges == "open":
        return np.dstack([warped, np.where(valid, 255, 0).astype(np.uint8)])
    if valid.all():  # nothing empty: nothing to fill or cut off
        return warped
    if edges == "fill":
        if (~valid).mean() > FILL_LIMIT:
            note("Edges cropped: too much empty area to fill")
        else:
            m = cv2.dilate((~valid).astype(np.uint8), np.ones((GROW * 2 + 1, GROW * 2 + 1), np.uint8))
            try:
                restore._lama_session(report)
            except Exception as e:  # no network for the first download, for instance
                note("Edges cropped: the filling model is not available (%s)" % (str(e).splitlines() or [type(e).__name__])[0][:80])
            else:  # errors of the fill itself are bugs: they propagate
                return restore.to_array(restore.fill(Image.fromarray(warped), m, report, _tiles(m)))
    x0, y0, x1, y1 = inner_box(valid)
    return warped[y0:y1, x0:x1]
