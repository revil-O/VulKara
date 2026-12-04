# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""Empty edges of a warped photo: filled, cropped or left open (edges.py). LaMa is replaced by a deterministic stand-in
(grey in the hole), so the tests check edges.py's logic, not the model."""
import cv2
import numpy as np
import pytest

import edges
import restore

W, H = 800, 600


class FakeLama:
    def get_inputs(self):
        return [type("I", (), {"name": n})() for n in ("image", "mask")]

    def run(self, _out, feed):
        image, hole = feed["image"], feed["mask"]
        return [np.where(hole > 0, 0.5, image)]


@pytest.fixture(autouse=True)
def fake_lama(monkeypatch):
    monkeypatch.setattr(restore, "_lama_session", lambda report=None: FakeLama())


def rotated(deg):
    yy, xx = np.mgrid[0:H, 0:W]
    img = np.stack([40 + xx * 200 // W, 40 + yy * 200 // H, np.full((H, W), 90)], -1).astype(np.uint8)
    m = cv2.getRotationMatrix2D((W / 2, H / 2), deg, 1.0)
    warped = cv2.warpAffine(img, m, (W, H))
    valid = cv2.warpAffine(np.ones((H, W), np.uint8), m, (W, H), flags=cv2.INTER_NEAREST) > 0
    return warped, valid


def test_fill_keeps_size_and_leaves_no_empty_corner():
    warped, valid = rotated(4)
    out = edges.finish(warped, valid, "fill")
    assert out.shape == (H, W, 3)
    assert not (out[~valid] == 0).all(axis=1).any()


def test_fill_changes_nothing_inside():
    warped, valid = rotated(4)
    out = edges.finish(warped, valid, "fill")
    inner = cv2.erode(valid.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    assert np.array_equal(out[inner], warped[inner])


def test_crop_has_no_empty_pixel():
    warped, valid = rotated(4)
    x0, y0, x1, y1 = edges.inner_box(valid)
    out = edges.finish(warped, valid, "crop")
    assert out.shape == (y1 - y0, x1 - x0, 3)
    assert valid[y0:y1, x0:x1].all()


def test_an_unknown_or_missing_choice_crops():
    warped, valid = rotated(4)
    x0, y0, x1, y1 = edges.inner_box(valid)
    for mode in ("bogus", None):
        assert edges.finish(warped, valid, mode).shape == (y1 - y0, x1 - x0, 3)


def test_open_gives_alpha():
    warped, valid = rotated(4)
    out = edges.finish(warped, valid, "open")
    assert out.shape[2] == 4
    assert np.array_equal(out[..., 3] == 0, ~valid)


def test_too_much_empty_area_is_cropped():
    warped, valid = rotated(20)
    notes = []
    out = edges.finish(warped, valid, "fill", note=notes.append)
    assert out.shape[0] < H and out.shape[1] < W
    assert len(notes) == 1 and "cropped" in notes[0]


def test_without_lama_it_crops(monkeypatch):
    def boom(report=None):
        raise OSError("offline")
    monkeypatch.setattr(restore, "_lama_session", boom)
    warped, valid = rotated(4)
    notes = []
    out = edges.finish(warped, valid, "fill", note=notes.append)
    assert out.shape[0] < H
    assert "not available" in notes[0]


def test_empty_error_message_still_crops(monkeypatch):
    def boom(report=None):
        raise OSError()
    monkeypatch.setattr(restore, "_lama_session", boom)
    warped, valid = rotated(4)
    notes = []
    out = edges.finish(warped, valid, "fill", note=notes.append)
    assert out.shape[0] < H
    assert "OSError" in notes[0]


def test_a_fully_valid_picture_is_given_back_whole():
    warped, _ = rotated(4)
    valid = np.ones((H, W), bool)
    for mode in ("fill", "crop"):
        assert edges.finish(warped, valid, mode) is warped
    out = edges.finish(warped, valid, "open")
    assert out.shape == (H, W, 4) and (out[..., 3] == 255).all()


def test_pincushion_ring_is_filled_in_small_tiles(monkeypatch):
    # pincushion correction empties a ring along all four sides: one connected area as large as the picture, which
    # must not become one square squeezed into LaMa's 512 px
    import lens
    boxes = []
    real = restore.fill

    def spy(img, m, report=None, b=None):
        boxes.extend(b or [])
        return real(img, m, report, b)
    monkeypatch.setattr(restore, "fill", spy)
    img = rotated(0)[0]
    out, found, _ = lens.undistort(img, amount=-20, edges="fill")
    assert found and out.shape == img.shape and boxes
    assert max(x1 - x0 for x0, _y0, x1, _y1 in boxes) <= max(W, H) / 2


def test_error_of_the_fill_itself_is_not_disguised(monkeypatch):
    def boom(*_a, **_k):
        raise ValueError("bug")
    monkeypatch.setattr(restore, "fill", boom)
    warped, valid = rotated(4)
    with pytest.raises(ValueError):
        edges.finish(warped, valid, "fill")
