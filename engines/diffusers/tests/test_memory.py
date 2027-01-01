# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
import pytest

import memory
import registry


def plan(arch, ram, **kw):
    spec = registry.ARCHS[arch]
    return memory.plan(spec["fallback_params"], spec["denoiser"], spec["family"], ram, **kw)


def test_sdxl_fits_everywhere_unquantized():
    for ram in (16, 24, 64):
        p = plan("sdxl", ram)
        assert p["fits"] and p["quant"]["unet"] == "none" and not p["staged_text_encoder"]


def test_flux1_on_24gb_is_quantized_and_fits():
    p = plan("flux1_schnell", 24)
    assert p["fits"]
    assert p["quant"]["transformer"] in ("q8", "q4")
    assert p["est_peak_gb"] <= memory.budget_gb(24)


def test_flux1_on_64gb_full_precision():
    p = plan("flux1_dev", 64)
    assert p["fits"] and p["quant"]["transformer"] == "none"


def test_flux2_dev_rejected_on_24gb():
    p = plan("flux2_dev", 24)
    assert not p["fits"] and p["min_ram_gb"] > 24
    assert plan("flux2_dev", 64, quant="q4")["fits"]  # 4 bit must be chosen explicitly
    assert plan("flux2_dev", 96)["fits"]


def test_flux2_klein_fits_16gb():
    assert plan("flux2_klein", 16)["fits"]


def test_gguf_denoiser_size_is_fixed():
    spec = registry.ARCHS["flux1_schnell"]
    p = memory.plan(spec["fallback_params"], "transformer", "flux1", 24, denoiser_fixed_gb=6.8)
    assert p["fits"] and p["quant"]["transformer"] == "gguf"


def test_forced_quant():
    p = plan("sdxl", 64, quant="q8")
    assert p["quant"]["unet"] == "q8"


def test_flux1_gguf_q8_fits_24gb_with_quantized_t5():
    spec = registry.ARCHS["flux1_dev"]
    p = memory.plan(spec["fallback_params"], "transformer", "flux1", 24, denoiser_fixed_gb=12.7)
    assert p["fits"] and p["quant"]["text_encoder_2"] in ("q8", "q4")


def test_budget_reserve():
    assert memory.budget_gb(16) == 12
    assert abs(memory.budget_gb(64) - 51.2) < 1e-6
    assert memory.budget_gb(memory.ram_needed_gb(20)) >= 20 - 1e-9


def test_auto_never_picks_quanto_4bit():
    for arch in registry.ARCHS:
        spec = registry.ARCHS[arch]
        for ram in (8, 16, 24, 48, 96):
            p = memory.plan(spec["fallback_params"], spec["denoiser"], spec["family"], ram)
            assert "q4" not in p["quant"].values(), (arch, ram, p)


def test_sdxl_vae_stays_in_bfloat16_when_it_encodes_a_picture():
    # img2img / inpaint would move it to float32 and back for every picture (force_upcast); bfloat16 has the range
    import torch
    from diffusers import AutoencoderKL

    import engine
    vae = AutoencoderKL(block_out_channels=(8,), norm_num_groups=8, latent_channels=4, force_upcast=True)
    vae.to(torch.float16)
    engine._bf16_vae(vae)
    assert vae.dtype == torch.bfloat16 and not vae.config.force_upcast
    latents = vae.encode(torch.zeros(1, 3, 16, 16, dtype=torch.float16)).latent_dist.mode()
    assert latents.dtype == torch.bfloat16 and vae.dtype == torch.bfloat16
    engine._bf16_vae(vae)  # a second time changes nothing
    assert vae.encode(torch.zeros(1, 3, 16, 16, dtype=torch.float16)).latent_dist.mode().dtype == torch.bfloat16
    # the SDXL inpainting VAE sets no force_upcast: its float16 input is cast as well
    plain = AutoencoderKL(block_out_channels=(8,), norm_num_groups=8, latent_channels=4, force_upcast=False)
    plain.to(torch.float16)
    engine._bf16_vae(plain)
    assert plain.encode(torch.zeros(1, 3, 16, 16, dtype=torch.float16)).latent_dist.mode().dtype == torch.bfloat16


def test_benchmarks_learn_the_bit_size_of_a_weights_file(tmp_path):
    import json as _json
    import struct

    def safetensors(name, dtypes):
        header = {"w%d" % i: {"dtype": d, "shape": [1], "data_offsets": [0, 1]} for i, d in enumerate(dtypes)}
        data = _json.dumps(header).encode()
        (tmp_path / name).write_bytes(struct.pack("<Q", len(data)) + data + b"\0")
        return str(tmp_path / name)

    assert registry.file_precision(safetensors("fp8.safetensors", ["F8_E4M3", "F32"])) == "8 bit (FP8)"
    assert registry.file_precision(safetensors("bf16.safetensors", ["BF16", "F32"])) == "16 bit"
    assert registry.file_precision(str(tmp_path / "missing.gguf")) == "?"
    import protocol
    sent = []
    protocol.event, old = (lambda name, **f: sent.append((name, f))), protocol.event
    try:
        protocol.precision([("transformer", "8 bit"), ("text_encoder_2", "16 bit")])
    finally:
        protocol.event = old
    assert sent == [("precision", {"message": "transformer 8 bit, text encoder 2 16 bit"})]


def test_benchmarks_get_the_plans_peak_at_the_pictures_size():
    p = memory.plan({"transformer": 6.0, "text_encoder": 4.0, "vae": 0.08}, "transformer", "z_image", 48)
    assert memory.peak_at(p, 1024, 1024) == p["est_peak_gb"]
    # a quarter of the pixels: a quarter of the activations; smaller still counts as a quarter
    assert abs(memory.peak_at(p, 512, 512) - (p["denoise_peak_gb"] - 0.75 * p["activations_gb"])) < 1e-9
    assert memory.peak_at(p, 256, 256) == memory.peak_at(p, 512, 512)
    # staged (the text encoder only for encoding): encoding both may be the peak, whatever the size
    staged = memory.plan({"transformer": 6.0, "text_encoder": 4.0, "vae": 0.08}, "transformer", "z_image", 26)
    assert staged["est_peak_gb"] > staged["denoise_peak_gb"] and memory.peak_at(staged, 512, 512) == staged["est_peak_gb"]
    # further pictures of an edit add to the denoising peak
    assert abs(memory.peak_at(p, 1024, 1024, 2 * 2.2) - (p["denoise_peak_gb"] + 4.4)) < 1e-9
    # a ControlNet stays loaded through the encoding too
    assert abs(memory.peak_at(staged, 512, 512, resident_gb=3.0) - (staged["est_peak_gb"] + 3.0)) < 1e-9


def test_the_engines_measure_their_own_footprint_over_a_job():
    import mmap
    import protocol
    sent = []
    protocol.event, old = (lambda name, **f: sent.append((name, f))), protocol.event
    try:
        fp = protocol.Footprint()
        fp.start()
        protocol.planned(3.456)
        m = mmap.mmap(-1, 300 * 1024 * 1024)
        for i in range(0, len(m), 16384):
            m[i] = 1
        fp.report()
        m.close()
    finally:
        protocol.event = old
    # the plan as soon as it is known (the monitor window), then the job's footprint with it
    assert sent[0] == ("planned", {"gb": 3.46})
    name, f = sent[1]
    assert name == "footprint" and f["peak_gb"] >= 0.29 and f["plan_gb"] == 3.46 and f["read_gb"] >= 0
    # another process's footprint (ComfyUI's server, what it holds counts as free for its next job)
    import os
    assert protocol.footprint_gb(os.getpid()) > 0 and protocol.footprint_gb(os.getppid()) > 0


def test_attention_with_a_head_size_mps_does_not_fuse_is_padded_to_the_same_result():
    import pytest
    torch = pytest.importorskip("torch")
    if not torch.backends.mps.is_available():
        pytest.skip("needs MPS")
    import torch.nn.functional as F
    import engine
    q, k, v = (torch.randn(2, 8, 1024, 40, device="mps", dtype=torch.float16) for _ in range(3))
    plain = F.scaled_dot_product_attention(q, k, v)
    engine.fused_attention()
    padded = F.scaled_dot_product_attention(q, k, v)
    assert getattr(F.scaled_dot_product_attention, "vk_padded", False) and padded.shape == plain.shape
    assert (padded - plain).abs().max().item() < 1e-3


def test_qwen_image21_runs_in_stages_on_16gb_instead_of_streaming():
    comps = {"text_encoder": 8.77, "transformer": 7.12, "vae": 0.34}  # Qwen-Image 2.1
    assert not memory.plan(comps, "transformer", "qwen_image21", 16)["fits"]  # the engine streamed it before (7s, 7w)
    p = memory.fitting_plan(comps, "transformer", "qwen_image21", 16)
    assert p["fits"] and p["releases_denoiser"] and p["staged_text_encoder"]
    assert p["quant"] == {"transformer": "q8", "text_encoder": "q8"}
    # bigger Macs keep the denoiser while encoding; a plan that fits as it is stays as it is
    assert not memory.fitting_plan(comps, "transformer", "qwen_image21", 24).get("releases_denoiser")
    sdxl = {"unet": 2.6, "text_encoder": 0.8, "vae": 0.1}
    assert memory.fitting_plan(sdxl, "unet", "sdxl", 16) == memory.plan(sdxl, "unet", "sdxl", 16)


def test_staging_that_frees_the_denoiser_still_counts_a_second_one():
    # Ideogram 4: encoding frees the transformer, its unconditional twin (4 B, 8 bit) stays loaded beside the encoder
    comps = {"transformer": 4.0, "unconditional_transformer": 4.0, "text_encoder": 12.0, "vae": 0.1}
    p = memory.plan(comps, "transformer", "ideogram4", 24, quant="q8", allow_staging=True, staging_frees_denoiser=True)
    assert p["staged_text_encoder"] and p["est_peak_gb"] >= p["text_gb"] + 4.0


def test_the_memory_note_is_graded_by_how_much_is_short(monkeypatch):
    # within the noise: no note; a small shortage: idle programs swap; a large one: the picture itself (7az)
    monkeypatch.setattr(memory, "free_gb", lambda held=0.0: 10.0)
    assert memory.short_of(12.0, 0, total_gb=24) is None
    small = memory.short_of(14.1, 0, total_gb=24)
    assert small.startswith("Only 10.0 GB of memory free for the planned 14.1 GB (other programs or engines hold 14.0 GB)")
    assert small.endswith("the picture is usually as fast")
    assert memory.short_of(20.1, 0, total_gb=24).endswith("this picture may take many times longer, close other programs or wait for the other engine's job")
    # a 16 GB Mac: the strong note from 4 GB short (7ba), the mild one below
    assert memory.short_of(14.1, 0, total_gb=16).endswith("this picture may take many times longer, close other programs or wait for the other engine's job")
    assert memory.short_of(13.5, 0, total_gb=16).endswith("the picture is usually as fast")


def test_auto_keeps_16_bit_only_with_room_under_the_budget():
    # AuraFlow on 24 GB: 16 bit would plan 18.7 GB under a 19.2 GB budget, the weights were read again every step
    comps = {"text_encoder": 1.22, "transformer": 6.86, "vae": 0.08}
    p = memory.plan(comps, "transformer", "auraflow", 24)
    assert p["quant"]["transformer"] == "q8"
    assert memory.plan(comps, "transformer", "auraflow", 32)["quant"]["transformer"] == "none"
    assert memory.plan(comps, "transformer", "auraflow", 24, quant="none")["quant"]["transformer"] == "none"


def test_a_4_bit_denoiser_comes_before_streaming_with_the_text_encoder_kept_in_8_bit_or_more():
    # FLUX.2 [klein] 9B on 16 GB: streamed 16 bit took the SSD's time (MEASUREMENTS 7be); 4 bit in memory instead
    comps = {"text_encoder": 8.19, "transformer": 9.08, "vae": 0.08}
    p = memory.fitting_plan(comps, "transformer", "flux2", 16)
    assert p["fits"] and p["quant"]["transformer"] == "q4" and p["quant"]["text_encoder"] != "q4"
    # a forced level stays as asked
    assert memory.fitting_plan(comps, "transformer", "flux2", 16, quant="none")["quant"]["transformer"] == "none"


def test_chroma_is_streamed_rather_than_held_in_4_bit():
    # Chroma1-Flash painted noise from a 4 bit transformer on a 16 GB Mac mini, streamed 16 bit was clean (7cr)
    comps = dict(registry.ARCHS["chroma"]["fallback_params"])
    assert not memory.fitting_plan(comps, "transformer", "chroma", 16)["fits"]  # the engine streams it
    assert memory.fitting_plan(comps, "transformer", "flux1", 16)["quant"]["transformer"] == "q4"


def test_sd35_large_is_streamed_rather_than_shrunk_close_to_the_budget():
    # 8 bit in memory left 0.4 GB on a 16 GB Mac mini and swapped 5 GB at every load; streamed 16 bit none (7cr)
    import importer
    for arch, ram, streamed in (("sd35_large", 16, True), ("sd35_large", 32, False), ("sd35_medium", 16, False)):
        info = {"arch": arch, "components": registry.ARCHS[arch]["fallback_params"], "denoiser": "transformer", "layout": "repo"}
        p = importer.make_plan(info, "auto", ram)
        assert bool(p.get("streamed")) is streamed, (arch, ram)
        if streamed:
            assert p["quant"]["transformer"] == "none"
    # a level the user chose stays as asked
    tight = {"quant": {"transformer": "q8"}, "budget_gb": 12.0, "est_peak_gb": 11.6}
    assert memory.stream_first(registry.ARCHS["sd35_large"], tight, "transformer")
    assert not memory.stream_first(registry.ARCHS["sd35_large"], tight, "transformer", quant="q8")



def test_a_job_hears_once_when_other_programs_push_it_into_the_swap():
    reads = iter([10.0, 10.5, 70.0, 130.0])  # GB read back from the swap: at the start, after step 2, 3, 4
    watch = memory.SwapWatch(read=lambda: next(reads))
    assert watch.check(1) is None  # the first step warms up
    assert watch.check(2) is None  # 0.25 GB per step: a quiet Mac
    note = watch.check(3)
    assert note and "60 GB back from the swap during 3 steps" in note
    assert watch.check(4) is None  # once per job


def test_a_job_too_big_for_the_mac_is_not_told_to_blame_other_programs():
    reads = iter([10.0, 70.0])
    note = memory.SwapWatch(read=lambda: next(reads), too_big=True).check(3)
    assert note and "needs more memory than the Mac has free" in note and "other programs" not in note


def test_a_job_right_after_its_conversion_names_the_conversion():
    reads = iter([10.0, 70.0])
    note = memory.SwapWatch(read=lambda: next(reads), too_big=True, converted=True).check(3)
    assert note and "one-time conversion" in note and "other programs" not in note


def test_a_successful_conversion_is_counted(monkeypatch):
    import quantize_once

    class Done:
        returncode = 0

        def poll(self):
            return 0

    monkeypatch.setattr(quantize_once.subprocess, "Popen", lambda *a, **k: Done())
    before = quantize_once.runs
    assert quantize_once.run({"kind": "component"})
    assert quantize_once.runs == before + 1


def test_without_vm_stat_no_note_and_no_error():
    watch = memory.SwapWatch(read=lambda: None)
    assert watch.check(5) is None


def test_the_real_swap_figure_reads_on_this_mac():
    assert memory.swapped_in_gb() >= 0


def test_a_dangling_helpers_link_is_named(monkeypatch, tmp_path):
    import paths
    (tmp_path / "annotators").symlink_to(tmp_path / "gone")
    monkeypatch.setenv("VK_HELPERS_DIR", str(tmp_path))
    with pytest.raises(FileNotFoundError, match="annotators is a link to .*gone, which does not exist"):
        paths.helpers_dir("annotators")


def test_importing_memory_does_not_load_pytorch():
    """The MLX engine imports memory.py and has no use for PyTorch."""
    import os
    import subprocess
    import sys
    code = "import sys, memory; print('torch' in sys.modules)"
    out = subprocess.run([sys.executable, "-c", code], cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                         capture_output=True, text=True, check=True)
    assert out.stdout.strip() == "False"


def test_sdxl_is_never_planned_staged_on_a_tiny_budget():
    """The engine can not encode an SDXL prompt in a stage of its own: on 4 GB it is refused, not planned staged
    (it failed with "Staged encoding is not supported for sdxl", App-Test 0.11.21)."""
    p = plan("sdxl", 4)
    assert not p["staged_text_encoder"] and not p["fits"]


def test_staged_families_are_the_ones_the_engine_can_encode_alone():
    import os
    import re
    src = open(os.path.join(os.path.dirname(__file__), "..", "engine.py"), encoding="utf-8").read()
    body = src[src.index("def _encode("):src.index("Staged encoding is not supported")]
    found = set(re.findall(r'family == "(\w+)"', body)) | {f for t in re.findall(r"family in \(([^)]*)\)", body)
                                                           for f in re.findall(r'"(\w+)"', t)}
    assert found == memory.STAGED_FAMILIES
