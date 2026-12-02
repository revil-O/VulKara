# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""ComfyUI runtime: Anima detection, workflows, Civitai companion files."""
import importlib.util
import os

import civitai
import importer
import registry


def _workflows():
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                        "comfy", "workflows.py")
    spec = importlib.util.spec_from_file_location("comfy_workflows", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_anima_is_recognised_with_and_without_prefix():
    keys = {"llm_adapter.blocks.0.cross_attn.q_proj.weight": [1], "blocks.0.self_attn.q_proj.weight": [1]}
    assert registry.detect_from_single_file(keys, "anima-base.safetensors")[:2] == ("anima", "comfy_files")
    prefixed = {"model.diffusion_model." + k: v for k, v in keys.items()}
    arch, layout, overrides, _ = registry.detect_from_single_file(prefixed, "anima-turbo-v1.1.safetensors")
    assert (arch, layout) == ("anima", "comfy_files")
    cosmos_style = {"net." + k: v for k, v in keys.items()}  # fine-tunes saved with the Cosmos prefix
    assert registry.detect_from_single_file(cosmos_style, "miaomiao.safetensors")[:2] == ("anima", "comfy_files")
    assert overrides == {"num_steps": 10, "guidance_scale": 1.0}  # Turbo: CFG 1, 8-12 steps
    # "all in one": text encoder and VAE in the same file, under the SD 1.x names
    aio = {**prefixed, "cond_stage_model.qwen3_06b.transformer.model.norm.weight": [1],
           "first_stage_model.decoder.conv1.weight": [1]}
    assert registry.detect_from_single_file(aio, "anima-v1-turbo-aio.safetensors")[:2] == ("anima", "comfy_files")
    spec = registry.ARCHS["anima"]
    assert spec["runtime"] == "comfyui" and set(spec["comfy"]["base_files"]) == {"text_encoder", "vae"}


def test_anima_fits_16_gb():
    info = {"arch": "anima", "components": dict(registry.ARCHS["anima"]["fallback_params"]), "denoiser": "transformer"}
    assert importer.make_plan(info, ram_gb=16)["fits"]  # about 9 GB peak, from 14 GB RAM


def test_workflow_text_to_image_image_to_image_and_loras():
    wf = _workflows()
    files = {"diffusion_model": "m__diffusion_model.safetensors", "text_encoder": "m__text_encoder.safetensors",
             "vae": "m__vae.safetensors"}
    comfy = registry.ARCHS["anima"]["comfy"]
    job = {"prompt": "a cat", "negative_prompt": "blurry", "width": 1024, "height": 768, "steps": 30, "cfg": 4.0, "seed": 5}
    g = wf.build(job, files, comfy)
    assert g["unet"]["inputs"]["unet_name"] == files["diffusion_model"]
    assert g["clip"]["inputs"] == {"clip_name": files["text_encoder"], "type": "stable_diffusion", "device": "default"}
    assert g["latent"]["class_type"] == "EmptyLatentImage" and g["latent"]["inputs"]["height"] == 768
    s = g["sample"]["inputs"]
    assert (s["sampler_name"], s["scheduler"], s["denoise"], s["model"]) == ("er_sde", "simple", 1.0, ["unet", 0])
    # image to image with a LoRA and the app's sampler names
    g = wf.build(dict(job, strength=0.6, sampler="DPM++ 2M", sigma_schedule="Karras"), files, comfy,
                 loras=[("tattoo.safetensors", 0.8)], input_image="in.png")
    assert g["latent"]["class_type"] == "VAEEncode" and g["image"]["inputs"]["image"] == "in.png"
    s = g["sample"]["inputs"]
    assert (s["sampler_name"], s["scheduler"], s["denoise"], s["model"]) == ("dpmpp_2m", "karras", 0.6, ["lora0", 0])
    assert g["pos"]["inputs"]["clip"] == ["lora0", 1]


def test_a_staged_plan_frees_the_text_encoder_before_the_sampler():
    wf = _workflows()
    files = {"diffusion_model": "m.safetensors", "text_encoder": "te.safetensors", "vae": "v.safetensors"}
    comfy = registry.ARCHS["lumina2"]["comfy"]
    job = {"prompt": "a cat", "negative_prompt": "blurry", "width": 1024, "height": 1024, "steps": 40, "cfg": 4.0, "seed": 5}
    g = wf.build(job, files, comfy, free_text_encoder=True)
    assert "clip" not in g and "pos" not in g and g["enc"]["inputs"] == {
        "clip_name": "te.safetensors", "type": "lumina2", "text": "a cat", "negative": "blurry"}
    assert (g["sample"]["inputs"]["positive"], g["sample"]["inputs"]["negative"]) == (["enc", 0], ["enc", 1])
    # a LoRA patches the text encoder too: then the standard nodes
    assert g["enc"]["class_type"] == "VulKaraEncodeAndFree"
    assert "enc" not in wf.build(job, files, comfy, loras=[("l.safetensors", 1.0)], free_text_encoder=True)


def test_civitai_brings_the_versions_text_encoder_and_vae(monkeypatch):
    def f(name, ftype, primary=False):
        return {"name": name, "type": ftype, "primary": primary, "downloadUrl": "u/" + name, "sizeKB": 1000,
                "metadata": {"format": "SafeTensor", "fp": "bf16"}}
    model = {"type": "Checkpoint", "name": "MiaoMiao", "modelVersions": [{"id": 9, "name": "Anima1.3", "baseModel": "Anima",
             "files": [f("vae.safetensors", "VAE"), f("model.safetensors", "Model", True), f("txt.safetensors", "Text Encoder")]}]}
    monkeypatch.setattr(civitai, "_get_json", lambda url, token=None: model)
    c = civitai.resolve("https://civitai.com/models/1/m")
    assert (c["arch"], c["file_name"]) == ("anima", "model.safetensors")
    assert sorted((e["part"], e["file_name"]) for e in c["extras"]) == [("text_encoder", "txt.safetensors"),
                                                                       ("vae", "vae.safetensors")]


def _wan_keys(out_channels):
    return {"patch_embedding.weight": [3072, 48, 1, 2, 2], "head.modulation": [1, 2, 3072],
            "head.head.weight": [out_channels * 4, 3072], "blocks.0.self_attn.q.weight": [3072, 3072]}


def test_wan22_5b_is_recognised_and_14b_refused():
    arch, layout, _, _ = registry.detect_from_single_file(_wan_keys(48), "wan2.2_ti2v_5B_fp16.safetensors")
    assert (arch, layout) == ("wan22_ti2v", "comfy_files")
    prefixed = {"model.diffusion_model." + k: v for k, v in _wan_keys(48).items()}
    assert registry.detect_from_single_file(prefixed, "x.safetensors")[0] == "wan22_ti2v"
    spec = registry.ARCHS["wan22_ti2v"]
    assert spec["kind"] == "video" and spec["runtime"] == "comfyui" and spec["comfy"]["clip_type"] == "wan"
    try:
        registry.detect_from_single_file(_wan_keys(16), "wan2.2_i2v_high_noise_14B.safetensors")
        assert False, "14B accepted"
    except registry.UnsupportedModel as e:
        assert "5B" in str(e)


def test_wan22_14b_gguf_is_recognised_and_needs_the_high_noise_file():
    # GGUF lists dimensions innermost first (as read from the real QuantStack file)
    keys = {"patch_embedding.weight": [2, 2, 1, 36, 5120], "head.modulation": [5120, 2, 1],
            "head.head.weight": [5120, 64], "blocks.0.self_attn.q.weight": [5120, 5120]}
    arch, layout, _, _ = registry.detect_from_single_file(keys, "HighNoise/Wan2.2-I2V-A14B-HighNoise-Q4_K_M.gguf")
    assert (arch, layout) == ("wan22_i2v_14b", "comfy_files")
    for name in ("LowNoise/Wan2.2-I2V-A14B-LowNoise-Q4_K_M.gguf", "wan2.1_i2v_480p_14B.gguf"):
        try:
            registry.detect_from_single_file(keys, name)
            assert False, name
        except registry.UnsupportedModel:
            pass
    base = registry.ARCHS["wan22_i2v_14b"]["comfy"]["base_files"]
    assert set(base) == {"diffusion_model_low", "lora_high", "lora_low", "text_encoder", "vae"}
    assert importer.base_file_source("QuantStack/x", base["vae"])[0] == "Comfy-Org/Wan_2.2_ComfyUI_Repackaged"
    assert importer.base_file_source("QuantStack/x", base["diffusion_model_low"]) == ("QuantStack/x", base["diffusion_model_low"])


def test_video_frames_are_4n_plus_1():
    wf = _workflows()
    assert [wf.video_frames(s, 24) for s in (2, 3.5, 5)] == [45, 81, 117]
    assert all((wf.video_frames(s, 24) - 1) % 4 == 0 for s in (0.1, 1, 2.2, 7))


def test_workflow_image_to_video():
    wf = _workflows()
    files = {"diffusion_model": "w__diffusion_model.safetensors", "text_encoder": "w__text_encoder.safetensors",
             "vae": "w__vae.safetensors"}
    comfy = registry.ARCHS["wan22_ti2v"]["comfy"]
    job = {"prompt": "she smiles", "negative_prompt": "static", "width": 832, "height": 480, "steps": 30, "cfg": 5.0,
           "seed": 3, "frames": 49, "fps": 24}
    g = wf.build_video(job, files, comfy, input_image="start.png")
    assert g["clip"]["inputs"]["type"] == "wan"
    assert g["shift"]["inputs"] == {"model": ["unet", 0], "shift": 8.0}
    lat = g["latent"]["inputs"]
    assert g["latent"]["class_type"] == "Wan22ImageToVideoLatent"
    assert (lat["width"], lat["height"], lat["length"], lat["start_image"]) == (832, 480, 49, ["image", 0])
    s = g["sample"]["inputs"]
    assert (s["model"], s["latent_image"], s["sampler_name"]) == (["shift", 0], ["latent", 0], "uni_pc")
    assert g["video"]["inputs"] == {"images": ["decode", 0], "fps": 24.0}
    assert g["save"]["class_type"] == "SaveVideo" and g["save"]["inputs"]["video"] == ["video", 0]
    for node in g.values():  # every link points to an existing node
        for v in node["inputs"].values():
            if isinstance(v, list):
                assert v[0] in g, v
    assert "start_image" not in wf.build_video(job, files, comfy)["latent"]["inputs"]  # text to video


def test_workflow_two_stage_14b_video():
    wf = _workflows()
    files = {"diffusion_model": "w__diffusion_model.gguf", "diffusion_model_low": "w__diffusion_model_low.gguf",
             "lora_high": "w__lora_high.safetensors", "lora_low": "w__lora_low.safetensors",
             "text_encoder": "w__text_encoder.safetensors", "vae": "w__vae.safetensors"}
    spec = registry.ARCHS["wan22_i2v_14b"]
    d = spec["defaults"]
    job = {"prompt": "she smiles", "negative_prompt": "static", "width": 832, "height": 480, "steps": d["num_steps"],
           "cfg": d["guidance_scale"], "seed": 3, "frames": 49, "fps": d["fps"]}
    g = wf.build_video(job, files, spec["comfy"], input_image="start.png")
    assert g["unet_high"]["class_type"] == g["unet_low"]["class_type"] == "UnetLoaderGGUFAdvanced"
    assert g["unet_low"]["inputs"]["patch_on_device"] is True
    assert g["lora_low"]["inputs"] == {"model": ["unet_low", 0], "lora_name": "w__lora_low.safetensors", "strength_model": 1.0}
    assert g["i2v"]["class_type"] == "WanImageToVideo" and g["i2v"]["inputs"]["start_image"] == ["image", 0]
    hi, lo = g["sample_high"]["inputs"], g["sample_low"]["inputs"]
    assert (hi["start_at_step"], hi["end_at_step"], hi["add_noise"], hi["return_with_leftover_noise"]) == (0, 2, "enable", "enable")
    assert (lo["start_at_step"], lo["add_noise"], lo["latent_image"], lo["model"]) == (2, "disable", ["sample_high", 0], ["shift_low", 0])
    assert (hi["cfg"], hi["sampler_name"], hi["steps"]) == (1.0, "euler", 4)
    assert g["video"]["inputs"]["fps"] == 16.0 and g["decode"]["inputs"]["samples"] == ["sample_low", 0]
    for node in g.values():
        for v in node["inputs"].values():
            if isinstance(v, list):
                assert v[0] in g, v


def test_upscale_workflow():
    workflows = _workflows()
    g = workflows.build_upscale("in.png", "RealESRGAN_x4plus.safetensors")
    assert g["image"]["inputs"]["image"] == "in.png"
    assert g["model"]["inputs"]["model_name"] == "RealESRGAN_x4plus.safetensors"
    assert g["up"]["inputs"] == {"upscale_model": ["model", 0], "image": ["image", 0]}
    assert g["save"]["inputs"]["images"] == ["up", 0] and "scaled" not in g
    # twice the size: four times, then half
    g = workflows.build_upscale("in.png", "m.safetensors", factor=2)
    assert g["scaled"]["inputs"]["scale_by"] == 0.5 and g["save"]["inputs"]["images"] == ["scaled", 0]
    # any factor in between: 2.2 times is four times, then 0.55
    g = workflows.build_upscale("in.png", "m.safetensors", factor=2.2)
    assert abs(g["scaled"]["inputs"]["scale_by"] - 0.55) < 1e-9
    assert "scaled" not in workflows.build_upscale("in.png", "m.safetensors", factor=4.0)


def test_a_large_picture_is_made_smaller_before_upscaling_and_measured_on_the_original():
    plan = _workflows().upscale_plan
    # small enough: as it is, the factor as asked
    assert plan((1000, 800), 2.0) == ((1000, 800), (2000, 1600))
    # 4096 × 3072 at × 2: the model gets 2048 × 1536 and enlarges it 4 times -> 8192 × 6144 = twice the original
    assert plan((4096, 3072), 2.0) == ((2048, 1536), (8192, 6144))
    # 3072 × 2048 at × 2: the model gets 2048 × 1365; the result is exactly 6144 × 4096 (not 3 × 1365 = 4095)
    assert plan((3072, 2048), 2.0) == ((2048, 1365), (6144, 4096))
    # more than four times what the model gets is not possible: four times
    assert plan((8192, 4096), 4.0) == ((2048, 1024), (8192, 4096))
    g = _workflows().build_upscale("in.png", "m.safetensors", size=(6144, 4096))
    assert g["scaled"]["class_type"] == "ImageScale" and (g["scaled"]["inputs"]["width"], g["scaled"]["inputs"]["height"]) == (6144, 4096)


def _lumina_keys(width=2304):
    return {"model.diffusion_model.x_embedder.weight": [width, 64], "model.diffusion_model.noise_refiner.0.attention.qkv.weight": [1],
            "model.diffusion_model.context_refiner.0.attention.qkv.weight": [1], "model.diffusion_model.cap_embedder.1.weight": [1],
            "model.diffusion_model.layers.0.attention.qkv.weight": [1]}


def test_lumina2_and_its_fine_tunes_are_recognised():
    arch, layout, overrides, _ = registry.detect_from_single_file(_lumina_keys(), "lumina_2_model_bf16.safetensors")
    assert (arch, layout, overrides) == ("lumina2", "comfy_files", {})
    spec = registry.ARCHS["lumina2"]
    assert spec["defaults"]["prompt_prefix"].endswith("<Prompt Start> ") and spec["comfy"]["clip_type"] == "lumina2"
    # NetaYume / Neta Lumina: their own system prompt for anime and the makers' steps and CFG
    neta = registry.detect_from_single_file(_lumina_keys(), "Unet/v4/NetaYumev4_unet.safetensors")[2]
    assert neta["prompt_prefix"].startswith("You are an assistant designed to generate anime images") and neta["num_steps"] == 40
    # real Z-Image files carry the two pad tokens (without them the file is Ming-Image)
    z_keys = {**_lumina_keys(3840), "model.diffusion_model.x_pad_token": [1], "model.diffusion_model.cap_pad_token": [1]}
    assert registry.detect_from_single_file(z_keys, "z.safetensors")[0] == "z_image"
    # GGUF from a repository, before the download: by its name
    assert importer._guess_from_name("immac/netayume-lumina-image-2.0-gguf/x-Q8_0.gguf")[:2] == ("lumina2", "comfy_files")
    assert registry.family_label("lumina") == "Lumina 2" and "lumina" not in registry.FOREIGN_FAMILIES


def test_lumina2_fits_16_gb_and_civitai_knows_it():
    info = {"arch": "lumina2", "components": dict(registry.ARCHS["lumina2"]["fallback_params"]), "denoiser": "transformer"}
    assert importer.make_plan(info, ram_gb=16)["fits"]
    assert civitai.arch_of("Lumina") == "lumina2"


def test_auraflow_pony_v7_gguf_is_recognised_and_its_prompt_padded():
    keys = {"cond_seq_linear.weight": [2048, 3072], "double_layers.0.attn.w1q.weight": [3072, 3072],
            "register_tokens": [1, 8, 3072]}
    assert registry.detect_from_single_file(keys, "gguf/base-v7-Q8_0.gguf")[:2] == ("auraflow", "comfy_files")
    try:
        registry.detect_from_single_file({"model." + k: v for k, v in keys.items()}, "pony-v7-base.safetensors")
        assert False, "diffusers-style single file must be refused"
    except registry.UnsupportedModel as e:
        assert "GGUF" in str(e)
    assert importer._guess_from_name("purplesmartai/pony-v7-base/gguf/base-v7-Q8_0.gguf")[0] == "auraflow"
    assert civitai.arch_of("Pony V7") == "auraflow" and civitai.arch_of("AuraFlow") == "auraflow"
    assert civitai.arch_of("Pony") == "sdxl"  # V6 stays SDXL
    wf = _workflows()
    files = {"diffusion_model": "d.gguf", "text_encoder": "t.safetensors", "vae": "v.safetensors"}
    g = wf.build({"prompt": "a fox", "width": 1024, "height": 1024, "steps": 30, "cfg": 3.5, "seed": 1}, files,
                 registry.ARCHS["auraflow"]["comfy"], loras=[("l.safetensors", 1.0)])
    assert g["t5"]["inputs"] == {"clip": ["clip", 0], "min_padding": 768, "min_length": 768}
    assert g["lora0"]["inputs"]["clip"] == ["t5", 0] and g["unet"]["class_type"] == "UnetLoaderGGUFAdvanced"
    assert registry.family_label("auraflow") == "AuraFlow (Pony V7)"


def test_auraflow_diffusers_repos_run_on_the_diffusers_runtime():
    import samplers
    pony = registry.detect_from_model_index({"_class_name": "AuraFlowPipeline"}, {}, "purplesmartai/pony-v7-base")
    assert pony == ("auraflow_diffusers", {})
    assert registry.detect_from_model_index({"_class_name": "AuraFlowPipeline"}, {}, "fal/AuraFlow-v0.3")[1] == \
        {"num_steps": 50}  # fal's model card
    spec = registry.ARCHS["auraflow_diffusers"]
    assert spec["family"] == "auraflow" and not spec.get("runtime") and spec["call_kwargs"]["max_sequence_length"] == 768
    assert "flow_euler" in samplers.for_family("auraflow")
    info = {"arch": "auraflow_diffusers", "components": dict(spec["fallback_params"]), "denoiser": "transformer",
            "layout": "repo"}
    assert importer.make_plan(info, ram_gb=16)["fits"]  # 8 bit
    assert registry.family_label("auraflow") == "AuraFlow (Pony V7)"


def test_a_misnamed_variant_index_gets_the_name_diffusers_reads(tmp_path):
    (tmp_path / "transformer").mkdir()
    (tmp_path / "transformer" / "diffusion_pytorch_model.safetensors.fp16.index.json").write_text("{}")
    importer._name_variant_indexes(tmp_path, "fp16")
    assert (tmp_path / "transformer" / "diffusion_pytorch_model.safetensors.index.fp16.json").read_text() == "{}"


def test_a_gguf_transformer_counts_by_its_size(monkeypatch):
    monkeypatch.setattr(importer, "_hf_gguf_shapes", lambda ref, file, token: {
        "cond_seq_linear.weight": [2048, 3072], "double_layers.0.attn.w1q.weight": [3072, 3072]})
    monkeypatch.setattr(importer, "_hf_repo_info", lambda repo, token: (None, {
        "gguf/base-v7-Q8_0.gguf": 7_350_000_000, "text_encoder/model.fp16.safetensors": 2_950_000_000,
        "vae/diffusion_pytorch_model.fp16.safetensors": 167_000_000}))
    monkeypatch.setattr(importer, "_hf_file_size", lambda *a, **k: 7_350_000_000, raising=False)

    class _Api:  # no network: the real call hung for minutes where IPv6 is broken
        def __init__(self, token=None): pass
        def model_info(self, ref, files_metadata=True):
            return type("I", (), {"siblings": [type("S", (), {"rfilename": "gguf/base-v7-Q8_0.gguf", "size": 7_350_000_000})()]})()
    import huggingface_hub
    monkeypatch.setattr(huggingface_hub, "HfApi", _Api)
    info = importer.inspect("hf", "purplesmartai/pony-v7-base", "gguf/base-v7-Q8_0.gguf")
    assert info["arch"] == "auraflow" and abs(info["components"]["transformer"] - 3.675) < 0.01
    assert importer.make_plan(info, ram_gb=16)["fits"]


def test_a_civitai_gguf_card_counts_the_file_on_the_comfyui_runtime():
    # the finder's card (dry run) has only the file size: Pony V7 Q8_0 (7.3 GB) fits 16 GB, as after the install
    info = {"arch": "auraflow", "components": registry.ARCHS["auraflow"]["fallback_params"], "denoiser": "transformer",
            "layout": "single_denoiser", "denoiser_fixed_gb": 7_350_000_000 / 1024 ** 3}
    assert importer.make_plan(info, ram_gb=16)["fits"]
    assert not importer.make_plan(dict(info, denoiser_fixed_gb=None), ram_gb=16)["fits"]  # 16 bit: 13.7 GB


def _comfy_main(monkeypatch):
    here = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "comfy")
    monkeypatch.syspath_prepend(here)
    spec = importlib.util.spec_from_file_location("comfy_main", os.path.join(here, "main.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_comfyui_streams_a_gguf_model_only_where_shared_would_not_hold_it(monkeypatch):
    main = _comfy_main(monkeypatch)
    monkeypatch.delenv("VK_COMFY_STREAMING", raising=False)
    monkeypatch.delenv("VK_MEMORY_RESERVE_GB", raising=False)
    pony = {"arch": "auraflow", "components": {"transformer": 3.67, "text_encoder": 1.47, "vae": 0.08}}
    gguf = {"diffusion_model": "pony__diffusion_model.gguf"}
    # SHARED with the text encoder dropped after encoding (--cache-ram): 10.6 GB on 16 GB, faster than LOW_VRAM (7ae)
    assert main.memory_mode(pony, gguf, 16) == "SHARED"
    assert main.memory_mode(pony, gguf, 14) == "LOW_VRAM"
    assert main.memory_mode(pony, gguf, 24) == "SHARED"
    # a video model keeps its text encoder counted (two experts, not measured staged): Wan 2.2 14B streams on 24 GB
    wan = {"arch": "wan22_i2v_14b", "components": {"transformer": 5.4, "text_encoder": 2.9, "vae": 0.13}}
    assert main.memory_mode(wan, {"diffusion_model": "high.gguf"}, 24) == "LOW_VRAM"
    assert main.memory_mode(pony, {"diffusion_model": "x.safetensors"}, 14) == "SHARED"  # read into memory anyway
    monkeypatch.setenv("VK_COMFY_STREAMING", "off")
    assert main.memory_mode(pony, gguf, 14) == "SHARED"


def test_a_comfyui_gguf_too_large_for_memory_is_planned_streamed(monkeypatch):
    monkeypatch.delenv("VK_COMFY_STREAMING", raising=False)
    monkeypatch.delenv("VK_MEMORY_RESERVE_GB", raising=False)
    # a 13 GB GGUF (Wan 2.2 14B in Q6, say): no room on 16 GB, streamed from its file it fits
    info = {"arch": "auraflow", "components": {"transformer": 6.5, "text_encoder": 1.47, "vae": 0.08},
            "denoiser": "transformer", "file": "big.gguf"}
    plan = importer.make_plan(info, ram_gb=16)
    assert plan["fits"] and plan["streamed"]
    assert not importer.make_plan(dict(info, file="big.safetensors"), ram_gb=16)["fits"]
    monkeypatch.setenv("VK_COMFY_STREAMING", "off")
    assert not importer.make_plan(info, ram_gb=16)["fits"]


def _moss_keys():
    return {"shared_block_modulation.weight": [3072, 256], "layers.0.proj.ffn_up_gate.weight": [16384, 3072],
            "layers.0.proj.ffn_up_gate.comfy_quant": [32], "video_embedder.weight": [3072, 128]}


def test_moss_image_is_recognised_and_its_workflow_follows_the_maker():
    assert registry.detect_from_single_file(_moss_keys(), "moss_image_sft_int8_convrot.safetensors")[:2] == \
        ("moss_image", "comfy_files")
    dmd = registry.detect_from_single_file(_moss_keys(), "Spectrallic/x/moss_image_sft_8stepdmd_int8_convrot.safetensors")
    assert dmd[2] == {"num_steps": 8, "guidance_scale": 1.0}
    spec = registry.ARCHS["moss_image"]
    assert spec["runtime"] == "comfyui" and spec["defaults"]["num_steps"] == 50 and spec["defaults"]["guidance_scale"] == 3.0
    assert civitai.arch_of("MOSS-Image") == "moss_image"
    workflows = _workflows()
    job = {"prompt": "a sign reading \"Hi\"", "negative_prompt": "", "width": 1024, "height": 768, "steps": 50, "cfg": 3.0, "seed": 1}
    g = workflows.build(job, {"diffusion_model": "m.safetensors", "text_encoder": "te.safetensors", "vae": "v.safetensors"},
                        spec["comfy"])
    assert g["clip"]["inputs"]["type"] == "moss_image" and g["latent"]["class_type"] == "EmptyFlux2LatentImage"
    assert g["slg"]["inputs"]["single_layers"] == "22" and g["sample"]["inputs"]["model"] == ["slg", 0]
    assert (g["sample"]["inputs"]["sampler_name"], g["sample"]["inputs"]["scheduler"]) == ("euler", "simple")
    # other models keep their plain latent and no layer skipping
    other = workflows.build(job, {"diffusion_model": "m", "text_encoder": "t", "vae": "v"}, registry.ARCHS["anima"]["comfy"])
    assert other["latent"]["class_type"] == "EmptyLatentImage" and "slg" not in other


def test_ming_image_workflow_follows_the_maker():
    spec = registry.ARCHS["ming_image"]
    assert spec["runtime"] == "comfyui" and spec["license"] == "MIT" and spec["user_loras"] is False
    assert (spec["defaults"]["num_steps"], spec["defaults"]["guidance_scale"]) == (12, 1.0)
    job = {"prompt": "a sign reading \"Hi\"", "negative_prompt": "", "width": 1024, "height": 768, "steps": 12, "cfg": 1.0, "seed": 1}
    g = _workflows().build(job, {"diffusion_model": "m.gguf", "text_encoder": "te.safetensors", "vae": "v.safetensors"},
                           spec["comfy"])
    assert g["clip"]["class_type"] == "CLIPLoader" and g["clip"]["inputs"]["clip_name"] == "te.safetensors"
    assert g["latent"]["class_type"] == "EmptyLatentImage"
    assert (g["sample"]["inputs"]["sampler_name"], g["sample"]["inputs"]["scheduler"]) == ("euler", "simple")
    assert g["sample"]["inputs"]["cfg"] == 1.0 and g["sample"]["inputs"]["steps"] == 12


def test_ming_image_img2img_workflow():
    spec = registry.ARCHS["ming_image"]
    assert spec["img2img"] is True
    job = {"prompt": "a poster", "negative_prompt": "", "width": 1024, "height": 1024, "steps": 12, "cfg": 1.0, "seed": 1,
           "strength": 0.8}
    g = _workflows().build(job, {"diffusion_model": "m.safetensors", "text_encoder": "te.safetensors", "vae": "v.safetensors"},
                           spec["comfy"], input_image="in.png")
    assert g["latent"]["class_type"] == "VAEEncode" and g["image"]["inputs"]["image"] == "in.png"
    assert g["sample"]["inputs"]["denoise"] == 0.8 and g["sample"]["inputs"]["latent_image"] == ["latent", 0]


def _fibo_keys():
    return {"perceiver.latent_queries": [512, 3072], "layers.0.attention.qkv.weight": [9216, 3072],
            "layers.0.feed_forward.w13.weight": [19456, 3072], "final_layer.linear.weight": [128, 3072]}


def test_fibo2_is_recognised_and_edits_through_its_own_encode_node():
    turbo = registry.detect_from_single_file(_fibo_keys(), "Comfy-Org/Fibo-2.0/fibo2_edit_turbo_int8_convrot.safetensors")
    assert turbo[:3] == ("fibo2", "comfy_files", {})
    dev = registry.detect_from_single_file(_fibo_keys(), "Comfy-Org/Fibo-2.0/fibo2_dev_int8_convrot.safetensors")
    assert dev[2] == {"num_steps": 50, "guidance_scale": 5.0}
    spec = registry.ARCHS["fibo2"]
    assert spec["runtime"] == "comfyui" and (spec["defaults"]["num_steps"], spec["defaults"]["guidance_scale"]) == (4, 1.0)
    assert civitai.arch_of("Fibo 2") == "fibo2"
    workflows = _workflows()
    job = {"prompt": "make it a snowy night", "negative_prompt": "", "width": 1024, "height": 768, "steps": 4, "cfg": 1.0, "seed": 1}
    files = {"diffusion_model": "m.safetensors", "text_encoder": "te.safetensors", "vae": "v.safetensors"}
    g = workflows.build(job, files, spec["comfy"], input_image="in.png")
    enc, sample = g["enc"]["inputs"], g["sample"]["inputs"]
    assert g["enc"]["class_type"] == "TextEncodeFibo2" and enc["images.image_1"] == ["image", 0] and enc["vae"] == ["vae", 0]
    assert (enc["width"], enc["height"]) == (1024, 768) and g["clip"]["inputs"]["type"] == "fibo2"
    assert (sample["positive"], sample["negative"], sample["latent_image"]) == (["enc", 0], ["enc", 1], ["enc", 2])
    assert sample["denoise"] == 1.0 and "pos" not in g and "latent" not in g
    # text to image: the same node without a picture
    assert "images.image_1" not in workflows.build(job, files, spec["comfy"])["enc"]["inputs"]
    # further pictures to edit with it: <image_2> ...
    several = workflows.build(job, files, spec["comfy"], input_image="in.png", references=["b.png", "c.png"])
    assert several["enc"]["inputs"]["images.image_3"] == ["image3", 0] and several["image3"]["inputs"]["image"] == "c.png"


def test_a_masked_edit_greys_the_part_and_keeps_the_rest():
    import masks
    from PIL import Image, ImageDraw
    picture = Image.new("RGB", (256, 256), (10, 200, 30))
    mask = Image.new("L", (256, 256), 0)
    ImageDraw.Draw(mask).rectangle((96, 96, 160, 160), fill=255)
    grown = masks.grow_mask(mask, 48)
    greyed = masks.grey_out(picture, grown)
    assert greyed.getpixel((128, 128)) == (128, 128, 128) and greyed.getpixel((5, 5)) == (10, 200, 30)
    painted = masks.blend_into(picture, Image.new("RGB", (512, 512), (250, 0, 0)), grown)
    assert painted.size == (256, 256) and painted.getpixel((5, 5)) == (10, 200, 30) and painted.getpixel((128, 128))[0] > 240


def test_a_file_comfyui_quantized_tells_its_format_and_counts_by_size(tmp_path, monkeypatch):
    import json as _json
    import struct

    def quantized(name, fmt):
        blob = _json.dumps({"format": fmt}).encode()
        header = {"l.weight": {"dtype": "I8", "shape": [4, 4], "data_offsets": [0, 16]},
                  "l.comfy_quant": {"dtype": "U8", "shape": [len(blob)], "data_offsets": [16, 16 + len(blob)]}}
        data = _json.dumps(header).encode()
        (tmp_path / name).write_bytes(struct.pack("<Q", len(data)) + data + b"\0" * 16 + blob)
        return str(tmp_path / name)

    assert registry.file_precision(quantized("dit.safetensors", "int8_tensorwise")) == "8 bit (int8)"
    assert registry.file_precision(quantized("te.safetensors", "asym_w4a8_int8")) == "4 bit (W4A8)"

    class _Meta:
        tensors = {k: type("T", (), {"shape": v, "dtype": "I8"})() for k, v in _moss_keys().items()}

    class _Api:
        def __init__(self, token=None): pass
        def model_info(self, ref, files_metadata=True):
            return type("I", (), {"siblings": [type("S", (), {"rfilename": "diffusion_models/m.safetensors", "size": 5_413_698_958})()]})()
        def parse_safetensors_file_metadata(self, ref, file):
            return _Meta()
    import huggingface_hub
    monkeypatch.setattr(huggingface_hub, "HfApi", _Api)
    monkeypatch.setattr(importer, "_hf_repo_info", lambda repo, token: (None, {
        "text_encoders/qwen3.5_9b_w4a8_gptq.safetensors": 7_343_591_088, "vae/flux2-vae_small.safetensors": 249_521_340}))
    info = importer.inspect("hf", "Comfy-Org/MOSS-Image", "diffusion_models/m.safetensors")
    assert info["arch"] == "moss_image" and abs(info["components"]["transformer"] - 2.71) < 0.01
    assert info["base_files"]["text_encoder"].endswith("w4a8_gptq.safetensors")
    # ComfyUI's FP8 files are computed in 16 bit on the Mac: counted by their parameters, not by the file's size
    _Meta.tensors = {k: type("T", (), {"shape": v, "dtype": "F8_E4M3"})() for k, v in _moss_keys().items()}
    fp8 = importer.inspect("hf", "Comfy-Org/MOSS-Image", "diffusion_models/m.safetensors")
    assert fp8["components"]["transformer"] < 0.1


def test_fibo2_saved_by_mflux_runs_on_mlx_and_fits_16_gb(tmp_path):
    import json as _json
    assert registry.detect_mflux({"model_name": "fibo-2.0-edit-turbo"}) == ("fibo2_mlx", {})
    assert registry.detect_mflux({"model_name": "fibo-2.0-dev"})[1] == {"num_steps": 50, "guidance_scale": 5.0}
    assert registry.detect_mflux({"model_name": "z-image"}) is None
    (tmp_path / "mflux_model.json").write_text(_json.dumps({"model_name": "fibo-2.0-edit-turbo", "quantize": 8}))
    for part, gb in (("transformer", 8.64), ("text_encoder", 4.61), ("vae", 0.17)):
        (tmp_path / part).mkdir()
        with open(tmp_path / part / "0.safetensors", "wb") as f:
            f.truncate(int(gb * 1e9))  # sparse: only the size counts
    info = importer.inspect("dir", str(tmp_path))
    assert info["arch"] == "fibo2_mlx" and info["layout"] == "folder"
    assert abs(info["components"]["transformer"] - 4.32) < 0.01
    small = importer.make_plan(info, ram_gb=16)
    assert small["fits"] and small["staged_text_encoder"] and small["est_peak_gb"] < 12  # measured 11.0 GB (7aj)
    assert registry.ARCHS["fibo2_mlx"]["runtime"] == "mlx" and registry.ARCHS["fibo2_mlx"]["inpaint"]
    assert registry.ARCHS["fibo2_mlx"]["edit_gb"] > 2  # an edit's picture: 13.2-13.4 GB on the Mac mini (7bf)


def test_ming_plan_per_memory_size():
    # int8 image part (6.15 GB file counts 3.08), W4A8 text encoder (12.81 GB file counts 6.41), VAE
    info = {"arch": "ming_image", "denoiser": "transformer",
            "components": {"transformer": 3.08, "text_encoder": 6.41, "vae": 0.13}}
    p16 = importer.make_plan(info, ram_gb=16)
    assert p16["fits"] and p16["text_may_swap"] and p16["staged_text_encoder"]
    assert not importer.make_plan(info, ram_gb=24)["text_may_swap"]
    assert not importer.make_plan(info, ram_gb=24).get("default_side")
    for ram in (32, 64):
        p = importer.make_plan(info, ram_gb=ram)
        assert p["fits"] and not p["text_may_swap"] and p["default_side"] == 2048
    # other families are untouched
    moss = {"arch": "moss_image", "denoiser": "transformer", "components": {"transformer": 2.71, "text_encoder": 4.0, "vae": 0.1}}
    assert "text_may_swap" not in importer.make_plan(moss, ram_gb=16)


def test_ming_fallback_params_plan_per_memory_size():
    # the finder's dry run plans from the registry's fallback sizes
    info = {"arch": "ming_image", "denoiser": "transformer", "components": registry.ARCHS["ming_image"]["fallback_params"]}
    p16 = importer.make_plan(info, ram_gb=16)
    assert p16["fits"] and p16["text_may_swap"]
    assert importer.make_plan(info, ram_gb=24)["text_may_swap"] is False


def test_ming_engine_plans_the_image_part_on_16gb(monkeypatch):
    """The engine plans as the import does (_swap_plan): a Ming-Image GGUF runs in SHARED on 16 GB and the job tells
    only the text encoder's swap, not a shortage of the 14.1 GB the text encoder alone would need."""
    import memory
    main = _comfy_main(monkeypatch)
    monkeypatch.delenv("VK_COMFY_STREAMING", raising=False)
    monkeypatch.delenv("VK_MEMORY_RESERVE_GB", raising=False)
    monkeypatch.setattr(memory, "free_gb", lambda held_gb=0.0: 11.0)  # a 16 GB Mac with the app open
    for transformer in (2.35, 3.09):  # Q4_K_S GGUF (4.7 GB), int8 (6.18 GB)
        m = {"arch": "ming_image", "components": {"transformer": transformer, "text_encoder": 6.41, "vae": 0.13},
             "plan": {"text_may_swap": True}}
        assert main.memory_mode(m, {"diffusion_model": "ming.gguf"}, 16) == "SHARED"
        plan = main.shared_plan(m, 16)
        assert plan["fits"] and plan["staged_text_encoder"]
        short = memory.short_of(memory.peak_at(plan, 1024, 1024), 0, total_gb=16)
        assert memory.job_notes(m, short) == [memory.TEXT_SWAP_NOTE]
        # 32 GB: both fit, the plan keeps the text encoder counted
        assert main.shared_plan(m, 32)["text_gb"] > 0 and not main.shared_plan(m, 32)["text_may_swap"]


def test_ming_job_notes_text_swap_on_16gb():
    import memory
    notes = memory.job_notes({"plan": {"text_may_swap": True}}, short=None)
    assert notes == [memory.TEXT_SWAP_NOTE]
    assert memory.job_notes({"plan": {}}, short=None) == []
    assert memory.job_notes({}, short=None) == []
    # a shortage is told as well, the swap note does not replace it
    assert memory.job_notes({"plan": {"text_may_swap": True}}, short="short") == ["short", memory.TEXT_SWAP_NOTE]
