# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""A tilted horizon levelled (level.py), with a drawn landscape turned a little."""
import math
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

import level
import photo_tools
import upright

W, H = 1200, 800
DOCS = Path(__file__).resolve().parents[3] / "docs" / "images"


def landscape(seed=5):
    """Sky over ground with a sharp horizon and a few fence posts, drawn larger than the picture so it can be turned."""
    rng = np.random.default_rng(seed)
    big_w, big_h = int(W * 1.4), int(H * 1.4)
    img = np.full((big_h, big_w, 3), (200, 215, 235), np.uint8)
    img[big_h // 2:] = (90, 120, 70)
    img += rng.integers(0, 10, img.shape, dtype=np.uint8)
    for x in range(big_w // 6, big_w, big_w // 6):
        cv2.line(img, (x, big_h // 2 - 180), (x, big_h // 2 + 220), (50, 40, 30), 8)
    return img


def tilted(deg, img=None):
    """The landscape (or another drawing 1.4 × W × H) turned deg degrees anticlockwise, cut to W × H around its middle
    (no empty corners)."""
    img = landscape() if img is None else img
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1.0)
    turned = cv2.warpAffine(img, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    y0, x0 = (h - H) // 2, (w - W) // 2
    return np.ascontiguousarray(turned[y0:y0 + H, x0:x0 + W])


def test_tilted_lines_are_levelled():
    out, found, angle = level.level(tilted(3.7), edges="crop")
    assert found and abs(angle - 3.7) <= 0.2
    found_after, rest = level.tilt(out)
    assert found_after and abs(rest) <= 0.2


def test_hand_angle_is_used():
    out, found, angle = level.level(tilted(3.7), angle=-2.0, edges="crop")
    assert found and angle == -2.0 and out.shape[2] == 3


def test_no_lines_left_alone():
    rgb = np.random.default_rng(1).integers(0, 255, (H, W, 3), dtype=np.uint8)
    out, found, angle = level.level(rgb)
    assert found is False and np.array_equal(out, rgb)


def test_tiny_picture():
    rgb = np.random.default_rng(2).integers(0, 255, (30, 40, 3), dtype=np.uint8)
    out, found, _ = level.level(rgb)
    assert found is False and np.array_equal(out, rgb)


def test_photo_tools_note_names_the_angle(tmp_path):
    path = tmp_path / "field.png"
    Image.fromarray(tilted(3.7)).save(path)
    notes = []
    job = {"photo_tool": {"folder": "builtin:level", "edges": "crop"}, "input_image": str(path)}
    assert photo_tools.apply(job, str(tmp_path), note=notes.append)
    assert any("levelled by 3.7°" in n for n in notes), notes


def test_a_level_photo_says_so_and_open_edges_stay_rgba(tmp_path):
    # a turn below STRAIGHT is not made: the note says the photo is level, without a sign or "0.0°"; "open" still RGBA
    path = tmp_path / "field.png"
    Image.fromarray(tilted(0)).save(path)
    for angle in (0.0, -0.01):
        notes = []
        job = {"photo_tool": {"folder": "builtin:level", "edges": "open", "auto": False, "angle": angle}, "input_image": str(path)}
        out = Image.open(photo_tools.apply(job, str(tmp_path), note=notes.append))
        assert out.mode == "RGBA" and out.getextrema()[3] == (255, 255)
        assert notes == ["The photo was left as it is: it is level already."], notes


def test_the_note_has_no_sign(tmp_path):
    path = tmp_path / "field.png"
    Image.fromarray(tilted(3.7)).save(path)
    notes = []
    job = {"photo_tool": {"folder": "builtin:level", "edges": "crop", "auto": False, "angle": -2.0}, "input_image": str(path)}
    assert photo_tools.apply(job, str(tmp_path), note=notes.append)
    assert "Horizon levelled by 2.0°." in notes, notes


def test_a_turn_near_the_limit_is_not_trusted():
    out, found, angle = level.level(tilted(14), edges="crop")
    assert found is False and angle == 0.0 and out.shape == (H, W, 3)


def leaning_tower():
    """A lone tower leaning ~30° before an empty sky (shot slanted on purpose, no horizon): its storeys and windows are
    far from level, only a few crown edges in one spot lean ~9° (a photo levelled by those turned 9°)."""
    rng = np.random.default_rng(7)
    img = np.full((H, W, 3), (205, 215, 230), np.uint8) + rng.integers(0, 8, (H, W, 3), dtype=np.uint8)
    tower = np.full((1400, 420, 3), (170, 120, 70), np.uint8)
    for y in range(0, 1400, 60):
        cv2.line(tower, (0, y), (420, y), (110, 75, 40), 4)
    for x in range(30, 420, 70):
        cv2.line(tower, (x, 0), (x, 1400), (90, 130, 150), 10)
    m = cv2.getRotationMatrix2D((210, 700), -30, 1.0)
    m[:, 2] += (W * 0.25 - 210, H * 0.75 - 700)
    mask = cv2.warpAffine(np.full(tower.shape[:2], 255, np.uint8), m, (W, H)) > 0
    img[mask] = cv2.warpAffine(tower, m, (W, H))[mask]
    for i in range(3):  # the crown's facets
        x = int(W * 0.4) + 18 * i
        cv2.line(img, (x, 150), (x + 22, 290), (120, 80, 45), 5)
    return img


def test_a_lone_slanted_tower_is_left_alone():
    img = leaning_tower()
    out, found, angle = level.level(img, edges="crop")
    assert found is False and angle == 0.0 and np.array_equal(out, img)


def platform():
    """A station platform seen along its length: edges, rails and roof lines run to a vanishing point left of the
    picture (perspective, not a horizon), with upright pillars across the width; drawn 1.4 × the picture."""
    rng = np.random.default_rng(9)
    bw, bh = int(W * 1.4), int(H * 1.4)
    img = np.full((bh, bw, 3), (150, 150, 150), np.uint8) + rng.integers(0, 10, (bh, bw, 3), dtype=np.uint8)
    vp = (-int(bw * 0.3), bh // 2)
    for dy in range(-440, 441, 110):
        cv2.line(img, vp, (bw, bh // 2 + dy), (40, 40, 40), 4)
    for x in range(int(bw * 0.2), int(bw * 0.85), int(bw * 0.13)):
        cv2.line(img, (x, int(bh * 0.15)), (x, int(bh * 0.9)), (230, 230, 230), 12)
    return img


def test_converging_horizontals_do_not_count_the_verticals_level():
    out, found, angle = level.level(tilted(3, platform()), edges="crop")
    assert found and abs(angle - 3) <= 0.5


def test_horizontals_and_verticals_that_disagree_leave_the_photo_alone():
    # the horizon is level but the posts lean 5°: the two groups contradict each other, so no turn is made
    img = np.full((H, W, 3), (200, 215, 235), np.uint8)
    img[H // 2:] = (90, 120, 70)
    for y in (H // 2 - 200, H // 2 + 150, H // 2 + 300):  # level fences, so both groups have lines
        cv2.line(img, (0, y), (W, y), (60, 50, 40), 6)
    for x in range(100, W, 200):
        cv2.line(img, (x, H // 2 - 250), (x + int(500 * math.tan(math.radians(5))), H // 2 + 250), (50, 40, 30), 8)
    out, found, angle = level.level(img, edges="crop")
    assert found is False and angle == 0.0 and np.array_equal(out, img)


def sea():
    """Sky over a sea full of short wave strokes (each a little off level, none lined up), drawn 1.4 × the picture: the
    horizon is the only long line."""
    rng = np.random.default_rng(11)
    bw, bh = int(W * 1.4), int(H * 1.4)
    top = bh * 2 // 5
    img = np.full((bh, bw, 3), (40, 80, 110), np.uint8)
    img[:top] = (205, 215, 230)
    for _ in range(1500):
        x, y, n = int(rng.integers(0, bw)), int(rng.integers(top + 10, bh)), rng.integers(20, 90)
        a = math.radians(rng.uniform(-12, 12))
        colour = (90, 140, 170) if rng.random() < 0.5 else (15, 40, 60)
        cv2.line(img, (x, y), (int(x + n * math.cos(a)), int(y + n * math.sin(a))), colour, 2)
    return img + rng.integers(0, 10, img.shape, dtype=np.uint8)


def test_a_lone_horizon_over_waves_is_levelled():
    out, found, angle = level.level(tilted(3.5, sea()), edges="crop")
    assert found and abs(angle - 3.5) <= 0.3


def turned_photo(name, deg):
    """A picture of the docs turned deg degrees anticlockwise, cut to the largest middle part without empty corners."""
    img = np.asarray(Image.open(DOCS / name).convert("RGB"))
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1.0)
    turned = cv2.warpAffine(img, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    t = math.radians(abs(deg))
    cw, ch = int(w - h * math.tan(t)) - 4, int(h - w * math.tan(t)) - 4  # empty corners reach this far in
    y0, x0 = (h - ch) // 2, (w - cw) // 2
    return np.ascontiguousarray(turned[y0:y0 + ch, x0:x0 + cw])


def test_the_sea_horizon_of_a_turned_photo_is_levelled():
    out, found, angle = level.level(turned_photo("lighthouse.jpg", 3.5), edges="crop")
    assert found and abs(angle - 3.5) <= 0.3


def test_a_long_slanted_edge_is_no_horizon_when_the_verticals_say_otherwise():
    # the planter's front edge reaches over half the picture at ~9°, but the door frame and posts stand upright
    img = np.asarray(Image.open(DOCS / "astronaut.jpg").convert("RGB"))
    out, found, angle = level.level(img, edges="crop")
    assert found is False and angle == 0.0


def street():
    """Light and dark bands running from a vanishing point left of the picture (road, kerb and wall edges in
    perspective), no upright lines; drawn 1.4 × the picture."""
    rng = np.random.default_rng(13)
    bw, bh = int(W * 1.4), int(H * 1.4)
    img = np.full((bh, bw, 3), 120, np.uint8)
    vp = (-int(bw * 0.3), bh // 2)
    ends = list(range(-440, 441, 110))
    for i, (a, b) in enumerate(zip(ends, ends[1:])):
        band = np.array([vp, (bw, bh // 2 + a), (bw, bh // 2 + b)], np.int32)
        cv2.fillPoly(img, [band], (70, 70, 70) if i % 2 else (190, 190, 190))
    return img + rng.integers(0, 10, img.shape, dtype=np.uint8)


def test_converging_edges_without_verticals_are_no_horizon():
    img = tilted(0, street())
    out, found, angle = level.level(img, edges="crop")
    assert found is False and angle == 0.0 and np.array_equal(out, img)


def test_the_light_side_is_the_same_whichever_way_a_piece_runs():
    grey = np.full((100, 200), 50, np.uint8)
    grey[:50] = 200  # light above the line y = 50
    pieces = [np.array([10.0, 50, 90, 50]), np.array([190.0, 50, 110, 50])]  # the second one runs right to left
    assert level._sides(grey, pieces) >= 0.95


def test_far_apart_pieces_on_one_line_are_no_horizon():
    # light boxes 11 % of the width with gaps as wide (window sills, fence boards): their top edges lie on one line and
    # together reach over half the width, but cover only half of the stretch they span
    bw, bh = int(W * 1.4), int(H * 1.4)
    img = np.full((bh, bw, 3), 60, np.uint8)
    for x in range(0, bw, int(bw * 0.22)):
        cv2.rectangle(img, (x, bh // 2), (x + int(bw * 0.11), bh // 2 + 25), (220, 220, 220), -1)
    img = tilted(4, img)
    edges, scale = upright.edge_map(img)
    assert level._horizon_line(img, edges, scale) == []
