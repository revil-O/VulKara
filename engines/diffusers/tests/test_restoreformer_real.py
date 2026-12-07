# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""RestoreFormer++ with the real, SHA-pinned release weights: a fixed worn face (an AI-made example picture, cropped,
softened and noised) must come out as the stored picture. The reference was made once with OUR loader and code (CPU,
fp32) and looked at in full size: it freezes today's output (a regression test, not proof against the original code of
wzhouxiff/RestoreFormerPlusPlus). Skipped without the weights (CI, build machine); VK_RESTOREFORMER_CKPT points to
another file."""
import os
import sys

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import paths  # noqa: E402
import restore  # noqa: E402

FIXTURES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "restoreformer")
CKPT = os.environ.get("VK_RESTOREFORMER_CKPT") or os.path.join(
    paths.helpers_dir("annotators"), "faces", restore.RF_HELPER, restore.RF_MODEL)

pytestmark = pytest.mark.skipif(not os.path.isfile(CKPT), reason="needs the RestoreFormer++ weights of the helper folder")


def _rgb(name):
    return np.asarray(Image.open(os.path.join(FIXTURES, name)).convert("RGB"))


def test_real_weights_give_the_reference_face():
    import restoreformer
    x, ref = _rgb("face_in.png"), _rgb("face_ref.png").astype(float)
    out = restore._restore_face(restoreformer.load(CKPT, restore.RF_FILES[restore.RF_MODEL][1]), x, 0.9, "cpu")
    assert out.shape == (512, 512, 3) and out.dtype == np.uint8
    assert out.std() > 20 and np.abs(out.astype(float) - x).mean() > 3  # a picture, and not the input given back
    diff = np.abs(out.astype(float) - ref)
    # same machine and torch: identical; other torch builds drift by a few levels, a wrong head count or attention
    # level moves the picture by far more (mean 7 levels from its input alone)
    assert diff.mean() < 1.0 and diff.max() < 32
