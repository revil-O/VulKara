# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""The security checks for older packages (compat.py): no pickles of the user's below PyTorch 2.6, no chat-template
file names before transformers 5.10, no folders with Python files before diffusers 0.38."""
import importlib.metadata as md

import pytest

import compat


@pytest.mark.parametrize("torch_version, safe", [("2.2.2", False), ("2.5.1", False), ("2.6.0", True), ("2.14.1+cpu", True)])
def test_pickles_only_from_pytorch_2_6(monkeypatch, torch_version, safe):
    real = md.version
    monkeypatch.setattr(md, "version", lambda p: torch_version if p == "torch" else real(p))
    assert compat.pickle_safe() is safe
    if safe:
        compat.refuse_pickle("/x/model.ckpt")
    else:
        with pytest.raises(ValueError, match="model.ckpt.*safetensors"):
            compat.refuse_pickle("/x/model.ckpt")


@pytest.mark.parametrize("transformers_version, dropped", [("4.57.6", True), ("5.10.0", False)])
def test_chat_templates_are_dropped_before_saving_on_old_transformers(monkeypatch, transformers_version, dropped):
    import types
    real = md.version
    monkeypatch.setattr(md, "version", lambda p: transformers_version if p == "transformers" else real(p))
    tok = types.SimpleNamespace(chat_template={"../../escape": "x"})
    pipe = types.SimpleNamespace(components={"tokenizer": tok, "unet": object(), "scheduler": None})
    compat.drop_chat_templates(pipe)
    assert (tok.chat_template is None) == dropped


@pytest.mark.parametrize("diffusers_version, refused", [("0.35.2", True), ("0.38.0", False)])
def test_a_folder_with_python_files_is_refused_on_old_diffusers(monkeypatch, tmp_path, diffusers_version, refused):
    real = md.version
    monkeypatch.setattr(md, "version", lambda p: diffusers_version if p == "diffusers" else real(p))
    (tmp_path / "unet").mkdir()
    (tmp_path / "unet" / "config.json").write_text("{}")
    compat.refuse_code(str(tmp_path))  # no Python file: fine on every version
    (tmp_path / "None.py").write_text("print('owned')")
    if refused:
        with pytest.raises(ValueError, match="Python files"):
            compat.refuse_code(str(tmp_path))
    else:
        compat.refuse_code(str(tmp_path))


def test_python_files_in_any_case_and_behind_links_are_found(monkeypatch, tmp_path):
    real = md.version
    monkeypatch.setattr(md, "version", lambda p: "0.35.2" if p == "diffusers" else real(p))
    (tmp_path / "x").mkdir()
    (tmp_path / "x" / "loop").symlink_to(tmp_path)  # a link loop must end
    compat.refuse_code(str(tmp_path))
    (tmp_path / "x" / "evil.PY").write_text("print('owned')")
    model = tmp_path / "model"
    model.mkdir()
    (model / "unet").symlink_to(tmp_path / "x")
    with pytest.raises(ValueError, match="Python files"):
        compat.refuse_code(str(model))
