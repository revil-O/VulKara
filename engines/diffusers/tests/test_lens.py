# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""Lens distortion removed (lens.py), with a drawn grid bent barrel- or pincushion-shaped."""
import cv2
import numpy as np

import lens
import photo_tools

W, H = 1200, 900
STEP = 150  # px between grid lines, which run through the middle
BACK = 235


def bent_grid(lam0, w=W, h=H):
    """A grid as the lens would show it: each picture point p_d shows the straight grid at p_d / (1 - lam0 r_d²)
    (division model, r on the half diagonal; lam0 > 0 barrel, < 0 pincushion). Drawn exactly, without resampling."""
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float64)
    cx, cy, half = (w - 1) / 2, (h - 1) / 2, np.hypot(w, h) / 2
    px, py = (xs - cx) / half, (ys - cy) / half
    k = 1 / (1 - lam0 * (px * px + py * py))
    xu, yu = px * k * half, py * k * half
    dist = np.minimum(np.abs((xu + STEP / 2) % STEP - STEP / 2), np.abs((yu + STEP / 2) % STEP - STEP / 2))
    grey = BACK - 200 * np.exp(-dist * dist / (2 * 1.2 ** 2))
    return np.dstack([grey] * 3).round().astype(np.uint8)


def worst_bend(out):
    """The largest deviation of any grid line from a straight line, in px per 1000 px of its length (out: RGBA with
    the empty edges open; rows or columns near a crossing line are left out)."""
    h, w = out.shape[:2]
    dark = BACK - out[..., :3].mean(2)
    alpha = out[..., 3] > 0
    cx, cy = (w - 1) / 2, (h - 1) / 2
    worst = 0.0
    for vertical in (True, False):
        img, ok, c, cross_c = (dark, alpha, cx, cy) if vertical else (dark.T, alpha.T, cy, cx)
        length, across = img.shape  # rows along the line, columns across
        for a in np.arange(-(c // STEP) * STEP, c, STEP):
            x = c + a
            if x < 10 or x > across - 11:
                continue
            x0, x1 = int(x) - 6, int(x) + 7
            along, pos = [], []
            for t in range(length):
                if abs((t - cross_c + STEP / 2) % STEP - STEP / 2) < 10 or not ok[t, x0:x1].all():
                    continue
                v = np.clip(img[t, x0:x1], 0, None)
                if v.sum() < 50:
                    continue
                along.append(t)
                pos.append((v * np.arange(x0, x1)).sum() / v.sum())
            if len(along) < 100:
                continue
            along, pos = np.array(along, float), np.array(pos)
            rest = pos - np.polyval(np.polyfit(along, pos, 1), along)
            worst = max(worst, np.abs(rest).max() * 1000 / (along[-1] - along[0]))
    return worst


def test_barrel_grid_is_straightened():
    out, found, amount = lens.undistort(bent_grid(0.15), edges="open")
    assert found
    assert abs(amount - 0.15 / lens.LAMBDA_MAX * 100) <= 0.15 / lens.LAMBDA_MAX * 10
    assert worst_bend(out) < 0.5
    assert worst_bend(np.dstack([bent_grid(0.02), np.full((H, W), 255, np.uint8)])) > 1  # the measure sees a small bend


def test_pincushion_too():
    out, found, amount = lens.undistort(bent_grid(-0.10), edges="open")
    assert found
    assert abs(amount + 0.10 / lens.LAMBDA_MAX * 100) <= 0.10 / lens.LAMBDA_MAX * 10
    assert worst_bend(out) < 0.5


def test_coarse_map_for_large_pictures(monkeypatch):
    monkeypatch.setattr(lens, "MAP_PIXELS", 300_000)  # the 1.08 MP grid takes the path of a picture over 12 MP
    out, found, amount = lens.undistort(bent_grid(0.15), amount=0.15 / lens.LAMBDA_MAX * 100, edges="open")
    assert found and out.shape == (H, W, 4)
    assert worst_bend(out) < 0.5


def test_amount_zero_changes_nothing():
    rgb = bent_grid(0.15)
    out, found, amount = lens.undistort(rgb, amount=0)
    assert amount == 0 and np.array_equal(out, rgb)


def test_hand_amount_is_used():
    out, found, amount = lens.undistort(bent_grid(0.15), amount=20, edges="open")
    assert found and amount == 20 and out.shape == (H, W, 4)


def test_no_lines_left_alone():
    rgb = np.random.default_rng(1).integers(0, 255, (H, W, 3), dtype=np.uint8)
    out, found, amount = lens.undistort(rgb)
    assert found is False and amount == 0 and np.array_equal(out, rgb)


def test_tiny_picture():
    rgb = np.random.default_rng(2).integers(0, 255, (30, 40, 3), dtype=np.uint8)
    out, found, _ = lens.undistort(rgb)
    assert found is False and np.array_equal(out, rgb)


def test_16_bit_and_rgba_input(tmp_path):
    rgb = bent_grid(0.15)
    rgb[60:120, 60:120] = 20  # a dark mark top left: the result must not come back turned or mirrored
    rgba16 = np.dstack([rgb, np.full((H, W), 255, np.uint8)]).astype(np.uint16) * 257
    path = tmp_path / "grid16.png"
    cv2.imwrite(str(path), cv2.cvtColor(rgba16, cv2.COLOR_RGBA2BGRA))
    notes = []
    job = {"photo_tool": {"folder": "builtin:lens"}, "input_image": str(path)}  # barrel: no empty edges, nothing filled
    from PIL import Image
    with Image.open(photo_tools.apply(job, str(tmp_path), note=notes.append)) as im:
        assert im.mode == "RGB" and im.size == (W, H)
        out = np.asarray(im)
    assert out[:H // 2, :W // 2].mean() < out[H // 2:, W // 2:].mean()
    assert any("Lens distortion corrected (strength" in n for n in notes), notes


def test_photo_tools_note_when_nothing_found(tmp_path):
    from PIL import Image
    path = tmp_path / "noise.png"
    Image.fromarray(np.random.default_rng(3).integers(0, 255, (H, W, 3), dtype=np.uint8)).save(path)
    notes = []
    job = {"photo_tool": {"folder": "builtin:lens"}, "input_image": str(path)}
    assert photo_tools.apply(job, str(tmp_path), note=notes.append)
    assert any(n.endswith("set the strength by hand.") for n in notes), notes
