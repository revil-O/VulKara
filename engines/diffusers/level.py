# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""A tilted horizon levelled (Enhance: the built-in tool "Level horizon"), without a model.

The nearly horizontal and nearly vertical line segments of the photo are found (upright.segments: Canny,
probabilistic Hough) and each one's direction refitted to its edge pixels. Its deviation from its axis is the same angle
when the whole photo is turned, so the length-weighted median of the deviations is the tilt. Horizontals and verticals
are judged apart: a group counts only when its lines agree and spread over the picture, and horizontals that run
together towards a point near the picture are perspective (a platform, a street), not a horizon. When the horizontals
disagree (waves, rocks), one long straight line across the photo that parts lighter from darker still counts (a sea
horizon), unless the verticals across the picture disagree with it. The photo is turned about its middle by that angle
and its empty corners are dealt with by edges.finish.
"""
import math

import cv2
import numpy as np

import edges as edges_mod
import upright

TOOL_ID = "builtin:level"
MANIFEST = {"name": "Level horizon", "task": "level", "kind": "image"}

MAX_ANGLE = 15  # degrees: lines further from horizontal or vertical do not count, and no larger turn is made
MIN_LINES = 4  # fewer lines: the photo has no clear horizon or verticals
MAX_SPREAD = 3.0  # degrees: lines disagreeing more than this (weighted median distance) give no estimate
BAND = 1.5  # px (on the work copy) around a segment whose edge pixels refine its direction
STRAIGHT = 0.05  # degrees: a smaller turn is not made
NEAR_LIMIT = 2  # degrees: a tilt this close to MAX_ANGLE is more likely a slanted subject than a tilted camera
MIN_COVER = 0.25  # a group's lines must reach over at least this share of the width (a lone tower's crown does not)
# horizontals meeting closer than this many picture sizes from its middle, and differing by more than MAX_SPREAD in
# direction, run together in perspective
CONVERGE = 3
# share of edge pixels above which the lines are chance alignments in texture (noise, gravel), not lines; very textured
# photos (foliage, gravel) are left unchanged on purpose: a wrong turn is worse than none
BUSY = 0.3
# a single straight, nearly level line (or pieces of one line) reaching over this share of the width is a horizon even
# when the other horizontals (waves, rocks) disagree: a sea horizon is one line among much texture
LINE_COVER = 0.4
LINE_TOL = 2  # px (on the work copy) a piece may lie off the line and still belong to it
SIDE = range(2, 6)  # px (on the work copy) either side of the line over which the brightness is averaged
STEP = 8  # grey levels: a smaller difference across the line is no boundary
MIN_SIDES = 0.8  # share of the line along which the same side must be lighter
FILL = 0.7  # share of the stretch from its first to its last piece the pieces of one line must cover (no far gaps)
MAX_PIECES = 200  # the longest pieces carry a horizon; more only cost time (each is matched against all others)


def _weighted_median(values, weights):
    order = np.argsort(values)
    cum = np.cumsum(weights[order])
    return float(values[order][np.searchsorted(cum, cum[-1] / 2)])


def _directions(edges, scale, segs):
    """(dx, dy) of each segment, refitted to the edge pixels within BAND of it: probabilistic Hough walks along its
    1° angle steps, so its endpoints lean towards them (3.7° came out as 3.8°)."""
    h, w = edges.shape
    out = []
    for s in segs:
        x1, y1, x2, y2 = s * scale
        d = np.array([x2 - x1, y2 - y1])
        d /= np.linalg.norm(d)
        x0, y0 = max(0, int(min(x1, x2)) - 2), max(0, int(min(y1, y2)) - 2)
        ys, xs = np.nonzero(edges[y0:min(h, int(max(y1, y2)) + 3), x0:min(w, int(max(x1, x2)) + 3)])
        pts = np.stack([xs + x0, ys + y0], 1).astype(np.float32)
        near = pts[np.abs((pts[:, 0] - x1) * d[1] - (pts[:, 1] - y1) * d[0]) <= BAND]
        if len(near) >= 10:
            d = cv2.fitLine(near, cv2.DIST_L2, 0, 0.01, 0.01)[:2, 0]
        out.append(d)
    return np.array(out)


def _converging(segs, dev, weights, w, h):
    """The point near the picture most horizontals run towards (lines in perspective), else None."""
    v, agreeing = upright.vanishing_point(segs)
    if v is None or abs(v[2]) < 1e-12 or math.hypot(v[0] / v[2] - w / 2, v[1] / v[2] - h / 2) > CONVERGE * max(w, h):
        return None
    idx = [k for k, s in enumerate(segs) if any(s is a for a in agreeing)]
    return v if np.ptp(dev[idx]) > MAX_SPREAD and weights[idx].sum() >= 0.25 * weights.sum() else None


def _sides(grey, pieces):
    """Share of the points along the pieces where one side is lighter than the other by more than STEP grey levels, the
    same side throughout: a horizon parts sky from sea or land, a line through texture (or a drawn line) does not."""
    h, w = grey.shape
    diff = []
    for s in pieces:
        if s[2] < s[0]:
            s = s[[2, 3, 0, 1]]  # all pieces left to right, so "one side" is the same side for all
        d = s[2:] - s[:2]
        n = max(1, int(math.hypot(*d)))
        unit = np.array([-d[1], d[0]]) / n
        p = s[:2] + np.linspace(0, 1, n)[:, None] * d

        def band(sign):
            pts = [np.clip(np.rint(p + sign * k * unit), 0, [w - 1, h - 1]).astype(int) for k in SIDE]
            return np.mean([grey[q[:, 1], q[:, 0]] for q in pts], 0)
        diff.append(band(1) - band(-1))
    diff = np.concatenate(diff)
    return max(np.mean(diff > STEP), np.mean(diff < -STEP))


def _horizon_line(rgb, edges, scale):
    """Pieces [(x1, y1, x2, y2)] of the straight, nearly level line reaching furthest across the photo, if it reaches
    over LINE_COVER of the width and parts lighter from darker (_sides), else []. Found again at 0.1° steps: at the 1°
    steps of segments() a long line a few degrees off level drifts off its own pixels and falls apart, and its pieces
    are lost among texture."""
    eh, ew = edges.shape
    found = cv2.HoughLinesP(edges, 1, np.pi / 1800, ew // 10, minLineLength=ew // 10, maxLineGap=max(8, ew // 100))
    pieces = [s for s in (found.reshape(-1, 4).astype(np.float64) if found is not None else [])
              if abs((math.degrees(math.atan2(s[3] - s[1], s[2] - s[0])) + 90) % 180 - 90) <= MAX_ANGLE]
    pieces = sorted(pieces, key=lambda s: -math.hypot(s[2] - s[0], s[3] - s[1]))[:MAX_PIECES]
    lines = []  # (width reached, pieces) of the line through each piece
    for s in pieces:
        n = np.array([s[1] - s[3], s[2] - s[0]]) / math.hypot(s[2] - s[0], s[3] - s[1])  # unit normal of its line
        on = [t for t in pieces if max(abs(n @ (t[:2] - s[:2])), abs(n @ (t[2:] - s[:2]))) <= LINE_TOL]
        spans = sorted((min(t[0], t[2]), max(t[0], t[2])) for t in on)
        cover, end = 0.0, -math.inf  # overlaps counted once
        for a, b in spans:
            cover, end = cover + max(0.0, b - max(a, end)), max(end, b)
        if cover >= LINE_COVER * ew and cover >= FILL * (end - spans[0][0]):
            lines.append((cover, on))
    if not lines:
        return []
    grey = cv2.resize(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), (ew, eh), interpolation=cv2.INTER_AREA)
    for _, on in sorted(lines, key=lambda c: -c[0]):
        if _sides(grey, on) >= MIN_SIDES:
            return [t / scale for t in on]
    return []


def tilt(rgb):
    """(found, deviation in degrees) of the photo's lines from level; positive: turned clockwise on screen (image y
    points down), so a turn of the same size anticlockwise levels it."""
    h, w = rgb.shape[:2]
    vertical = upright.segments(rgb, MAX_ANGLE)
    # horizontal lines are the vertical ones of the transposed photo, with x and y swapped back
    horizontal = [s[[1, 0, 3, 2]] for s in upright.segments(np.ascontiguousarray(rgb.transpose(1, 0, 2)), MAX_ANGLE)]
    if len(vertical) + len(horizontal) < MIN_LINES:
        return False, 0.0
    edges, scale = upright.edge_map(rgb)
    if np.count_nonzero(edges) > BUSY * edges.size:
        return False, 0.0
    d = _directions(edges, scale, vertical + horizontal)
    # the direction's angle folded to (-45°, 45°]: a turned photo moves horizontals and verticals by the same amount
    dev_all = (np.degrees(np.arctan2(d[:, 1], d[:, 0])) + 45) % 90 - 45
    groups = []  # (deviations, weights, median) of each group that counts
    upright_mid = None  # median of the verticals when they spread over the picture, whether or not they agree
    level_counts = False  # whether the horizontals count as a group
    vp = None  # the point the horizontals run towards in perspective
    for segs, dev in ((vertical, dev_all[:len(vertical)]), (horizontal, dev_all[len(vertical):])):
        if len(segs) < 2:
            continue
        weights = np.array([np.hypot(s[2] - s[0], s[3] - s[1]) for s in segs])
        xs = [x for s in segs for x in (s[0], s[2])]
        mid = _weighted_median(dev, weights)
        if max(xs) - min(xs) < MIN_COVER * w:
            continue
        if segs is vertical:
            upright_mid = mid
        else:
            vp = _converging(segs, dev, weights, w, h)
        if _weighted_median(np.abs(dev - mid), weights) > MAX_SPREAD or vp is not None:
            continue
        groups.append((dev, weights, mid))
        level_counts = segs is horizontal
    lone = False  # whether the horizontals are one horizon line
    if not level_counts and (line := _horizon_line(rgb, edges, scale)):
        dl = _directions(edges, scale, line)
        dev = (np.degrees(np.arctan2(dl[:, 1], dl[:, 0])) + 45) % 90 - 45
        weights = np.array([np.hypot(s[2] - s[0], s[3] - s[1]) for s in line])
        mid = _weighted_median(dev, weights)
        ends = np.concatenate([t.reshape(2, 2) for t in line])
        span = np.concatenate([ends[ends[:, 0].argmin()], ends[ends[:, 0].argmax()]])
        in_perspective = vp is not None and upright._agrees(span, vp)  # one of the lines running together
        if not in_perspective and (upright_mid is None or abs(upright_mid - mid) <= MAX_SPREAD):  # verticals agree
            groups.append((dev, weights, mid))
            lone = True
    if not groups or (not lone and sum(len(g[0]) for g in groups) < MIN_LINES):
        return False, 0.0
    if len(groups) == 2 and abs(groups[0][2] - groups[1][2]) > MAX_SPREAD:  # horizontals and verticals disagree
        return False, 0.0
    mid = _weighted_median(np.concatenate([g[0] for g in groups]), np.concatenate([g[1] for g in groups]))
    if abs(mid) > MAX_ANGLE - NEAR_LIMIT:
        return False, 0.0
    return True, mid


def level(rgb, angle=None, edges="crop", stop=None, report=None, note=None):
    """(photo, found, angle turned in degrees; positive = clockwise). angle given: exactly that turn (within ±MAX_ANGLE).
    Without clear lines the photo comes back as it is. (None, False, 0.0) when stop() asks to end."""
    if angle is not None:
        found, turn = True, max(-MAX_ANGLE, min(MAX_ANGLE, float(angle)))
    else:
        found, dev = tilt(rgb)
        turn = -dev
    if not found:
        return rgb, False, 0.0
    if abs(turn) < STRAIGHT:
        return rgb, True, turn
    if stop and stop():
        return None, False, 0.0
    h, w = rgb.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), -turn, 1.0)  # OpenCV turns positive angles anticlockwise
    warped = cv2.warpAffine(rgb, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    valid = cv2.warpAffine(np.full((h, w), 255, np.uint8), m, (w, h), flags=cv2.INTER_NEAREST) > 0
    return edges_mod.finish(np.ascontiguousarray(warped), valid, edges, report, note), True, turn
