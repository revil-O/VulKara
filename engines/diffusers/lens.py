# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""Lens distortion removed (Enhance: the built-in tool "Lens distortion"), without a model.

One radial model for the whole picture, the division model about its middle: a picture point p_d (r_d its distance
from the middle, on the half diagonal) shows the straight-line point p_d / (1 - λ r_d²); λ > 0 is barrel, λ < 0
pincushion distortion. λ is estimated from the photo's long edge chains (Canny, one orientation at a time, small gaps
at crossings bridged): the λ that makes them straightest. The picture is resampled once (cv2.remap) and its empty
edges, which pincushion correction leaves, are dealt with by edges.finish.
"""
import math

import cv2
import numpy as np

import edges as edges_mod
import upright

TOOL_ID = "builtin:lens"
MANIFEST = {"name": "Lens distortion", "task": "lens", "kind": "image"}

LAMBDA_MAX = 0.4  # λ at strength 100: the corners move by 1 / (1 - 0.4) = 1.67 times, beyond any usual lens
MIN_CHAIN = 0.08  # share of the diagonal a chain must span to count
MIN_CHAINS = 3  # fewer chains: no estimate
MIN_GAIN = 0.10  # the best λ must make the chains this much straighter than λ = 0, or nothing is changed
MAX_BEND = 0.1  # a chain whose width (rms across) is more than this share of its length (rms along) is no line
BRIDGE = 11  # px (on the work copy) along its direction a chain is extended to bridge crossings
MAX_POINTS = 200_000  # chain points the estimate works with (more only cost time)
MAP_PIXELS = 12_000_000  # larger pictures get their map computed smaller and enlarged
STRAIGHT = 0.5  # strength: a smaller correction is not made


def _kernels():
    """Line kernels along an edge whose gradient points at 0°, 45°, 90° and 135° (image y downwards)."""
    eye = np.eye(BRIDGE, dtype=np.uint8)
    line = np.zeros((BRIDGE, BRIDGE), np.uint8)
    line[:, BRIDGE // 2] = 1
    return [line, np.fliplr(eye), line.T.copy(), eye]


def chains(rgb):
    """The long edge chains as (points (n, 2) on the half diagonal about the middle, chain index (n,)), or None."""
    h, w = rgb.shape[:2]
    edges, scale = upright.edge_map(rgb)
    grey = cv2.resize(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), edges.shape[::-1], interpolation=cv2.INTER_AREA)
    gx, gy = cv2.Sobel(grey, cv2.CV_32F, 1, 0), cv2.Sobel(grey, cv2.CV_32F, 0, 1)
    sector = np.round(np.degrees(np.arctan2(gy, gx)) % 180 / 45).astype(np.int32) % 4
    half = math.hypot(w, h) / 2
    centre = np.array([(w - 1) / 2, (h - 1) / 2])
    min_span = MIN_CHAIN * 2 * half * scale
    pts, ids = [], []
    for s, kernel in enumerate(_kernels()):
        # an edge's own orientation only: corners and crossings split the chains, the line kernel joins them again
        mask = cv2.dilate(((edges > 0) & (sector == s)).astype(np.uint8), kernel)
        contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
        for c in contours:
            p = c.reshape(-1, 2).astype(np.float64)
            if len(p) < 10 or math.hypot(*np.ptp(p, 0)) < min_span:
                continue
            ev = np.linalg.eigvalsh(np.cov(p.T))
            if ev[0] > (MAX_BEND ** 2) * ev[1]:  # a blob of texture, or a curve
                continue
            pts.append(((p + 0.5) / scale - 0.5 - centre) / half)
            ids.append(np.full(len(p), len(ids)))
    if len(pts) < MIN_CHAINS:
        return None
    pts, ids = np.concatenate(pts), np.concatenate(ids)
    if len(pts) > MAX_POINTS:
        keep = np.random.default_rng(0).choice(len(pts), MAX_POINTS, replace=False)
        pts, ids = pts[keep], ids[keep]
    return pts, ids


def bend(pts, ids, lam):
    """How far the chains, undistorted with lam, are from straight: per chain its points' squared distances to their
    fitted line over the squared spread along it (scale free, so shrinking the picture does not count), summed with
    each chain weighted by its points."""
    u = pts / (1 - lam * (pts * pts).sum(1))[:, None]
    n = np.bincount(ids)
    mx, my = np.bincount(ids, u[:, 0]) / n, np.bincount(ids, u[:, 1]) / n
    dx, dy = u[:, 0] - mx[ids], u[:, 1] - my[ids]
    a, b, c = np.bincount(ids, dx * dx), np.bincount(ids, dx * dy), np.bincount(ids, dy * dy)
    root = np.sqrt(((a - c) / 2) ** 2 + b * b)
    return float((n * ((a + c) / 2 - root) / ((a + c) / 2 + root)).sum())


def estimate(rgb):
    """(found, λ): the λ in [-LAMBDA_MAX, LAMBDA_MAX] that straightens the chains most (a coarse scan, then golden
    section search around its best)."""
    found = chains(rgb)
    if found is None:
        return False, 0.0
    pts, ids = found
    grid = np.linspace(-LAMBDA_MAX, LAMBDA_MAX, 17)
    costs = [bend(pts, ids, g) for g in grid]
    i = int(np.argmin(costs))
    lo, hi = grid[max(0, i - 1)], grid[min(len(grid) - 1, i + 1)]
    ratio = (math.sqrt(5) - 1) / 2
    x1, x2 = hi - ratio * (hi - lo), lo + ratio * (hi - lo)
    f1, f2 = bend(pts, ids, x1), bend(pts, ids, x2)
    while hi - lo > 1e-5:
        if f1 < f2:
            hi, x2, f2 = x2, x1, f1
            x1 = hi - ratio * (hi - lo)
            f1 = bend(pts, ids, x1)
        else:
            lo, x1, f1 = x1, x2, f2
            x2 = lo + ratio * (hi - lo)
            f2 = bend(pts, ids, x2)
    lam = (lo + hi) / 2
    if bend(pts, ids, lam) > (1 - MIN_GAIN) * costs[len(grid) // 2]:  # the middle of the scan is λ = 0
        return False, 0.0
    return True, lam


def _maps(w, h, lam, mw, mh):
    """Where each pixel of an mw × mh grid over the corrected picture takes its colour from in the w × h photo."""
    half = math.hypot(w, h) / 2
    xs = ((np.arange(mw, dtype=np.float32) + 0.5) * w / mw - 0.5 - (w - 1) / 2) / half
    ys = ((np.arange(mh, dtype=np.float32) + 0.5) * h / mh - 0.5 - (h - 1) / 2) / half
    px, py = np.meshgrid(xs, ys)
    # the inverse of r_u = r_d / (1 - λ r_d²); where it has no solution (strong pincushion, far out) the point lies at
    # 2 r_u, outside the photo, which keeps the map smooth for enlarging
    f = 2 / (1 + np.sqrt(np.maximum(0, 1 + 4 * lam * (px * px + py * py))))
    return (px * f * half + (w - 1) / 2).astype(np.float32), (py * f * half + (h - 1) / 2).astype(np.float32)


def undistort(rgb, amount=None, edges="crop", stop=None, report=None, note=None):
    """(photo, found, strength applied, -100…100; positive = barrel corrected). amount given: exactly that strength.
    Without clear lines, or at strength 0, the photo comes back as it is (RGB even with edges "open").
    (None, False, 0.0) when stop() asks to end."""
    if amount is not None:
        found, strength = True, max(-100.0, min(100.0, float(amount)))
    else:
        if report:
            report("Looking for straight lines")
        found, lam = estimate(rgb)
        strength = lam / LAMBDA_MAX * 100
    if not found:
        return rgb, False, 0.0
    if abs(strength) < STRAIGHT:
        return rgb, True, strength
    if stop and stop():
        return None, False, 0.0
    h, w = rgb.shape[:2]
    k = min(1.0, math.sqrt(MAP_PIXELS / (w * h)))
    mx, my = _maps(w, h, strength / 100 * LAMBDA_MAX, max(1, round(w * k)), max(1, round(h * k)))
    if k < 1:
        mx, my = cv2.resize(mx, (w, h), interpolation=cv2.INTER_LINEAR), cv2.resize(my, (w, h), interpolation=cv2.INTER_LINEAR)
    warped = cv2.remap(rgb, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    valid = (mx >= 0) & (mx <= w - 1) & (my >= 0) & (my <= h - 1)
    return edges_mod.finish(warped, valid, edges, report, note), True, strength
