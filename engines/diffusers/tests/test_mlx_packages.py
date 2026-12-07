# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""The two pre-quantized mflux packages (klein 4B, Z-Image Turbo): found by README and index, no mflux_model.json."""
import importlib.util
import json
import os
import sys
import types

import pytest

import importer
import memory
import registry


def _package(path, base_model, bits="4", library="mflux"):
    (path / "transformer").mkdir()
    (path / "README.md").write_text("---\nlicense: apache-2.0\nbase_model: %s\nlibrary_name: %s\n---\n# x\n" % (base_model, library))
    (path / "transformer" / "model.safetensors.index.json").write_text(
        json.dumps({"metadata": {"quantization_level": bits, "mflux_version": "0.18.0"}, "weight_map": {}}))
    return str(path)


def test_mflux_saved_klein_is_recognised():
    assert registry.detect_mflux_saved("black-forest-labs/FLUX.2-klein-4B")[0] == "flux2_klein_mlx"


def test_mflux_saved_z_image_turbo_is_recognised():
    assert registry.detect_mflux_saved("Tongyi-MAI/Z-Image-Turbo")[0] == "z_image_mlx"


def test_other_base_models_are_not_taken():
    assert registry.detect_mflux_saved("black-forest-labs/FLUX.2-klein-9B") is None
    assert registry.detect_mflux_saved("Tongyi-MAI/Z-Image") is None
    assert registry.detect_mflux_saved(None) is None


def test_local_folder_with_readme_and_no_mflux_model_json_is_inspected(tmp_path):
    info = importer.inspect_mflux("folder", _package(tmp_path, "Tongyi-MAI/Z-Image-Turbo"))
    assert info["arch"] == "z_image_mlx" and info["layout"] == "folder"


def test_readme_without_library_mflux_is_not_an_mflux_package(tmp_path):
    assert importer.inspect_mflux("folder", _package(tmp_path, "Tongyi-MAI/Z-Image-Turbo", library="diffusers")) is None


def test_other_bit_levels_are_refused_naming_the_bits(tmp_path):
    with pytest.raises(registry.UnsupportedModel, match="6 bit"):
        importer.inspect_mflux("folder", _package(tmp_path, "Tongyi-MAI/Z-Image-Turbo", bits="6"))


def test_archs_carry_the_makers_settings():
    klein, z = registry.ARCHS["flux2_klein_mlx"], registry.ARCHS["z_image_mlx"]
    assert (klein["defaults"]["num_steps"], klein["defaults"]["guidance_scale"]) == (4, 1.0)
    assert (z["defaults"]["num_steps"], z["defaults"]["guidance_scale"]) == (8, 0.0)
    assert klein["base_repo"] == "mflux-community/flux2-klein-4b-mflux-q4"
    assert z["base_repo"] == "mflux-community/z-image-turbo-mflux-q4"
    for spec in (klein, z):
        assert spec["runtime"] == "mlx" and spec["plan_on_disk"] and not spec["img2img"] and not spec["inpaint"]
        assert spec["license"] == "Apache-2.0"


# real file sizes of the two packages (bytes): transformer, text encoder, vae
@pytest.mark.parametrize("arch,sizes", [("flux2_klein_mlx", (2.18e9, 2.26e9, 0.166e9)),
                                        ("z_image_mlx", (3.49e9, 2.28e9, 0.174e9))])
def test_packages_plan_on_disk_fits_16gb(arch, sizes):
    comps = importer._mflux_components({"transformer/0.safetensors": sizes[0], "text_encoder/0.safetensors": sizes[1],
                                        "vae/0.safetensors": sizes[2]})
    spec = registry.ARCHS[arch]
    plan = memory.plan(comps, "transformer", spec["family"], 16, quant="none", allow_staging=True,
                       staging_frees_denoiser=True, activations_gb=spec["activations_gb"])
    assert plan["fits"] is True and not any(q != "none" for q in plan["quant"].values())


# ------------------------------------------------------------ the MLX engine loads the packages

def _mlx_main():
    spec = importlib.util.spec_from_file_location("mlx_main", os.path.join(os.path.dirname(__file__), "..", "..", "mlx", "main.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


mlx_main = _mlx_main()
# mflux is not in the test runtime: its configs as sentinels, each the same object on every call
ModelConfig = types.SimpleNamespace(**{n: (lambda o=object(): o) for n in (
    "z_image", "z_image_turbo", "flux2_klein_4b", "flux2_klein_9b", "flux2_klein_base_4b", "flux2_klein_base_9b")})


class FakeModel:
    made = []

    def __init__(self, **kwargs):
        FakeModel.made.append(kwargs)
        self.bits = 4  # as mflux sets it from the weights' stored quantization
        self.text_encoder = object()


@pytest.fixture(autouse=True)
def fake_mflux(monkeypatch):
    monkeypatch.setitem(sys.modules, "mflux.models.common.config", types.SimpleNamespace(ModelConfig=ModelConfig))
    monkeypatch.setitem(sys.modules, "mflux.models.z_image", types.SimpleNamespace(ZImage=FakeModel))
    monkeypatch.setitem(sys.modules, "mflux.models.flux2.variants", types.SimpleNamespace(Flux2Klein=FakeModel))
    FakeModel.made = []


PACKAGE_COMPONENTS = importer._mflux_components({"transformer/0.safetensors": 3.49e9,
                                                 "text_encoder/0.safetensors": 2.28e9, "vae/0.safetensors": 0.174e9})


def _manifest(folder, arch="z_image_mlx", layout="repo"):
    spec = registry.ARCHS[arch]
    return {"arch": arch, "name": spec["label"], "layout": layout, "weights_dir": str(folder), "denoiser": "transformer",
            "components": PACKAGE_COMPONENTS, "defaults": dict(spec["defaults"])}


@pytest.mark.parametrize("arch,layout", [("z_image_mlx", "repo"), ("flux2_klein_mlx", "folder")])
def test_package_loads_without_quantizing_again(monkeypatch, tmp_path, arch, layout):
    monkeypatch.setattr(mlx_main, "compute_dtype", lambda family: "bfloat16")
    monkeypatch.setattr(mlx_main, "_set_precision", lambda dtype: None)
    monkeypatch.setattr(mlx_main, "_patch_fp8_loading", lambda: None)
    monkeypatch.setattr(mlx_main, "materialize", lambda *a, **k: [])
    monkeypatch.setattr(mlx_main, "free_buffers", lambda *a: None)
    monkeypatch.setattr(mlx_main.memory, "total_ram_gb", lambda: 16)
    monkeypatch.setattr(mlx_main.protocol, "log", lambda *a: None)
    monkeypatch.setattr(mlx_main, "low_ram", lambda *a: None)
    eng = mlx_main.MlxEngine.__new__(mlx_main.MlxEngine)
    eng.reader, eng.model, eng.key, eng.staged, eng.encoded, eng.lazy_denoiser = None, None, None, False, set(), False
    eng.disk_parts, eng.unload, eng._state, eng._cached_encodings = None, lambda: None, lambda s: None, lambda p: False
    package = tmp_path / "weights"
    package.mkdir()
    eng._ensure(str(tmp_path), _manifest(package, arch, layout), [], ("a cat",))
    (kwargs,) = FakeModel.made
    assert kwargs["quantize"] is None and kwargs["model_path"] == str(package)
    assert not any(p.name.startswith("mlx_q") for p in tmp_path.iterdir())  # no quantized copy saved
    assert eng.bit_sizes[0] == ("transformer", "4 bit")


def test_package_uses_the_base_config():
    assert mlx_main.model_class_and_config({"arch": "z_image_mlx", "defaults": {"guidance_scale": 0}})[1] is ModelConfig.z_image_turbo()
    klein = {"arch": "flux2_klein_mlx", "components": PACKAGE_COMPONENTS, "defaults": {"num_steps": 4}}
    assert mlx_main.model_class_and_config(klein)[1] is ModelConfig.flux2_klein_4b()


def test_choose_quant_of_a_package_is_none_and_fits_on_16gb(tmp_path):
    pkg_manifest = _manifest(tmp_path)
    bits, plan, quantize_te = mlx_main.choose_quant(pkg_manifest, ram_gb=16)
    assert bits is None and plan["fits"] and not quantize_te
    # measured footprint peak at 1024² (Mac mini M4 16 GB, 2026-12-06): 8.34 GB; the plan keeps the klein
    # package's room above its measurement (plan 7.7, measured 6.96)
    assert plan["est_peak_gb"] >= 8.34 + (7.7 - 6.96)


def test_z_image_package_keeps_turbo_shift_3(tmp_path):
    assert mlx_main.z_image_shift({"arch": "z_image_mlx", "defaults": {"guidance_scale": 0}, "weights_dir": str(tmp_path)}, str(tmp_path)) == 3.0


def test_package_runs_as_its_base_arch():
    assert mlx_main.arch_of({"arch": "z_image_mlx"}) == "z_image" and mlx_main.arch_of({"arch": "krea2"}) == "krea2"
    assert mlx_main.FAMILIES[mlx_main.arch_of({"arch": "flux2_klein_mlx"})] == "flux2"


def test_klein_package_takes_only_4b_loras():
    m = {"arch": "flux2_klein_mlx", "components": PACKAGE_COMPONENTS}
    assert registry.lora_mismatch({"family": "flux2", "variant": "klein9b", "name": "x"}, m)
    assert registry.lora_mismatch({"family": "flux2", "variant": "klein4b", "name": "x"}, m) is None


def test_z_image_package_loras_are_converted_as_for_z_image(monkeypatch, tmp_path):
    (tmp_path / "lora.json").write_text(json.dumps({"name": "x", "family": "z_image", "file": "x.safetensors"}))
    monkeypatch.setattr(mlx_main, "z_image_lora", lambda file, name: file + ".converted")
    (out,) = mlx_main.MlxEngine._resolve_loras([{"path": str(tmp_path)}], {"arch": "z_image_mlx"})
    assert out["file"].endswith("x.safetensors.converted")


@pytest.mark.parametrize("arch,img2img", [("flux2_klein_mlx", False), ("flux2_klein", True), ("flux2_dev", True)])
def test_img2img_in_the_manifest_follows_the_arch(tmp_path, monkeypatch, arch, img2img):
    """FLUX.2 models take a picture to start from, the klein package does not (its arch says img2img False)."""
    src = tmp_path / "x.gguf"
    src.write_bytes(b"0")
    for name in ("progress", "emit", "_add_preview"):
        monkeypatch.setattr(importer, name, lambda *a, **k: None)
    monkeypatch.setattr(importer, "_single_file_is_lora", lambda *a, **k: False)
    monkeypatch.setattr(importer, "inspect", lambda source, ref, **k: {
        "arch": arch, "denoiser": "transformer", "components": {"transformer": 1.1, "text_encoder": 1.1, "vae": 0.1},
        "layout": "folder", "source": source, "ref": ref})
    monkeypatch.setattr(importer, "_materialize", lambda info, target, token: {"layout": "folder"})
    monkeypatch.setattr(registry, "runtime_too_old", lambda arch: None)
    monkeypatch.setattr(memory, "total_ram_gb", lambda: 16.0)
    importer.run_import("file", str(src), "M", root=str(tmp_path / "models"))
    assert json.loads((tmp_path / "models" / "M" / "model.json").read_text())["img2img"] is img2img
