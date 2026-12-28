# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""Security checks for older packages than the lock has (a runtime installed before it and never synced). On the
locked set (PyTorch 2.6+, diffusers 0.38+, transformers 5.10+) every check here is a no-op."""
import importlib.metadata as md
import os


def _version(package):
    try:
        return tuple(int(p) for p in md.version(package).split("+")[0].split(".")[:2])
    except (md.PackageNotFoundError, ValueError):
        return (0, 0)


def pickle_safe():
    """Can torch.load(weights_only=True) be trusted with a file of the user's? Only from PyTorch 2.6 on: before, a
    crafted pickle runs code despite it (CVE-2025-32434)."""
    return _version("torch") >= (2, 6)


def refuse_pickle(path):
    if not pickle_safe():
        raise ValueError("%s is a PyTorch pickle file, which this build cannot read safely (its PyTorch is older than "
                         "2.6); use a .safetensors version of the model" % path.rsplit("/", 1)[-1])


def drop_chat_templates(pipe):
    """Before save_pretrained on transformers before 5.10: a tokenizer's chat_template keys become file names there
    (CVE-2026-9856, a crafted tokenizer_config.json writes outside the folder). Stable Diffusion tokenizers use none."""
    if (0, 0) < _version("transformers") < (5, 10):
        for part in (getattr(pipe, "components", None) or {}).values():
            if getattr(part, "chat_template", None):
                part.chat_template = None


def refuse_code(folder):
    """A model folder with Python files on diffusers before 0.38: it may run them despite trust_remote_code
    (CVE-2026-44513, -44827, -45804). Downloads never fetch .py files; the importer runs this on local folders."""
    if (0, 0) < _version("diffusers") < (0, 38):
        seen = set()
        # links are followed (diffusers follows them too), each real folder once so a link loop ends
        for root, dirs, names in os.walk(folder, followlinks=True):
            real = os.path.realpath(root)
            if real in seen:
                dirs[:] = []
                continue
            seen.add(real)
            if any(n.lower().endswith(".py") for n in names):  # APFS and exFAT ignore case: evil.PY loads as .py
                raise ValueError("This folder holds Python files, which this build's diffusers could run: remove them "
                                 "or import the model from Hugging Face")

