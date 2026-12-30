# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""LTX-2.3 on MLX: recognising its folder, the plan on 16 GB, clip length and size, the runtime extension's path, the
prompt encoded in two stages and the mp4 writer (PyAV and MLX are not in the Diffusers runtime: stand-ins)."""
import json
import os
import sys
import types

import numpy as np
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "mlx"))
import importer  # noqa: E402
import ltx23  # noqa: E402
import registry  # noqa: E402

SPLIT = {"format": "split", "model_version": "2.3.0", "components": ["connector"], "transformer_variants": ["distilled"]}
SIZES = {"transformer-distilled.safetensors": 11322002285, "connector.safetensors": 6344495512,
         "vae_decoder.safetensors": 814349531, "vae_encoder.safetensors": 637885319,
         "audio_vae.safetensors": 106509048, "vocoder.safetensors": 258313851,
         "spatial_upscaler_x2_v1_1.safetensors": 995745061}


def test_an_ltx_2_3_folder_is_recognised_by_its_split_format():
    assert registry.detect_ltx(SPLIT, list(SIZES)) == "ltx23"
    assert registry.detect_ltx({"format": "flux3-mlx"}) is None
    with pytest.raises(registry.UnsupportedModel):
        registry.detect_ltx(SPLIT, ["transformer-dev.safetensors"])


def test_a_local_folder_is_inspected_as_ltx23(tmp_path):
    (tmp_path / "split_model.json").write_text(json.dumps(SPLIT))
    for name in SIZES:
        (tmp_path / name).write_bytes(b"0")
    (tmp_path / "._split_model.json").write_bytes(b"exfat")
    info = importer.inspect_ltx("dir", str(tmp_path))
    assert info["arch"] == "ltx23" and info["layout"] == "folder" and info["download_bytes"] == 0
    assert importer.inspect_ltx("dir", str(tmp_path / "nothing")) is None


def test_only_what_the_distilled_path_reads_is_downloaded(monkeypatch):
    repo = dict(SIZES, **{"transformer-dev.safetensors": 11322002285, "ltx-2.3-22b-distilled-lora-384.safetensors": 7605507256,
                          "split_model.json": 1893, "config.json": 951, "LICENSE": 19197})
    monkeypatch.setattr(importer, "_hf_json", lambda ref, name, token=None: SPLIT)
    monkeypatch.setattr(importer, "_hf_repo_info", lambda ref, token=None: (None, repo))
    monkeypatch.setattr(importer, "_hashes", lambda ref, files: {})
    info = importer.inspect_ltx("hf", "dgrauet/ltx-2.3-mlx-q4")
    assert "transformer-dev.safetensors" not in info["files"]
    assert not any("lora" in f for f in info["files"])
    assert set(SIZES) <= set(info["files"]) and "LICENSE" in info["files"]
    assert round(info["download_bytes"] / 1e9, 1) == 20.5


# split_model.json and file sizes of dgrauet/ltx-2.5-mlx-q4 as downloaded (2026-12-19): no "format" or
# "model_version", the recipe names the version
SPLIT25 = {"recipe": "ltx-2.5", "source": "Lightricks/LTX-2.5", "license": "other",
           "license_name": "ltx-2-community-license-agreement", "gated": True,
           "transformer_variants": ["dev", "distilled"], "quantized": True, "quantization_bits": 4,
           "lora": ["ltx-2.5-22b-distilled-lora-450-bf16.safetensors"]}
SIZES25 = {"transformer-distilled.safetensors": 11320034990, "connector.safetensors": 4032375032,
           "text_encoder.safetensors": 10563078719, "vae_decoder_av.safetensors": 834306031,
           "vae_decoder_conv.safetensors": 814351176, "vae_encoder_av.safetensors": 637886990,
           "vae_encoder_conv.safetensors": 637887026, "audio_vae.safetensors": 106510725,
           "vocoder.safetensors": 258315820, "spatial_upscaler_x2_v1_0.safetensors": 995745333,
           "duration_head.safetensors": 3808462}
TEXT25 = {"split_model.json": 1028, "embedded_config.json": 2557, "quantize_config.json": 213,
          "text_encoder_config.json": 4377, "tokenizer.json": 32169626, "tokenizer_config.json": 2749,
          "chat_template.jinja": 17466, "processor_config.json": 1382, "generation_config.json": 255,
          "spatial_upscaler_x2_v1_0_config.json": 275, "LICENSE": 30399, "README.md": 2409}


def test_ltx25_pack_is_recognised():
    assert registry.detect_ltx({"format": "split", "model_version": "2.5.0"}, list(registry.LTX25_FILES)
                               + ["text_encoder_config.json"]) == "ltx25"
    assert registry.detect_ltx(SPLIT25, list(SIZES25) + list(TEXT25)) == "ltx25"
    assert registry.detect_ltx({"format": "split", "model_version": "2.3.0"}, list(registry.LTX23_FILES)) == "ltx23"
    assert registry.ARCHS["ltx25"]["base_repo"] == "dgrauet/ltx-2.5-mlx-q4" and registry.ARCHS["ltx25"]["gated"]


def test_ltx25_names_its_own_licence():
    a = registry.ARCHS["ltx25"]
    assert a["license"] == "LTX-2.x Community License"
    assert a["licence"] == {"name": "LTX-2.x Community License Agreement",
                            "url": "https://github.com/Lightricks/LTX-2/blob/main/LICENSE-2_x"}
    assert registry.ARCHS["ltx23"]["licence"]["url"].endswith("/LICENSE-2")


def test_ltx25_without_text_encoder_says_so(tmp_path):
    files = [f for f in list(SIZES25) + list(TEXT25) if f != "text_encoder.safetensors"]
    with pytest.raises(registry.UnsupportedModel, match="text_encoder.safetensors"):
        registry.detect_ltx(SPLIT25, files)
    for name in files:  # an unfinished download: no crash on loading
        (tmp_path / name).write_bytes(b"0")
    (tmp_path / "split_model.json").write_text(json.dumps(SPLIT25))
    with pytest.raises(registry.UnsupportedModel, match="text_encoder.safetensors"):
        importer.inspect_ltx("dir", str(tmp_path))


def test_ltx25_import_takes_the_distilled_files_only(monkeypatch):
    left_out = {"transformer-dev.safetensors": 11320034990, "ltx-2.5-22b-distilled-lora-450-bf16.safetensors": 8900000000,
                "temporal_upscaler_x2_v1_0.safetensors": 260000000, "temporal_upscaler_x2_v1_0_config.json": 275}
    repo = dict(SIZES25, **TEXT25, **left_out)
    monkeypatch.setattr(importer, "_hf_json", lambda ref, name, token=None: SPLIT25)
    monkeypatch.setattr(importer, "_hf_repo_info", lambda ref, token=None: (None, repo))
    monkeypatch.setattr(importer, "_hashes", lambda ref, files: {})
    info = importer.inspect_ltx("hf", "dgrauet/ltx-2.5-mlx-q4")
    assert info["arch"] == "ltx25"
    assert not set(left_out) & set(info["files"])
    assert set(SIZES25) | set(TEXT25) == set(info["files"])
    assert round(info["download_bytes"] / 1e9, 1) == round(sum(SIZES25.values()) / 1e9, 1) == 30.2
    assert info["components"]["text_encoder"] == pytest.approx(5.28, abs=0.01)  # Gemma 4 from the pack, then the connector


def test_ltx2_comfy_file_points_to_the_mlx_pack():
    keys = ["model.diffusion_model.adaln_single.linear.weight", "model.diffusion_model.audio_adaln_single.linear.weight",
            "model.diffusion_model.transformer_blocks.0.attn1.to_q.weight"]
    for shapes in ({k: [4096, 4096] for k in keys}, {k.split("model.diffusion_model.")[1]: [4096, 4096] for k in keys}):
        with pytest.raises(registry.UnsupportedModel, match="dgrauet/ltx-2.5-mlx-q4"):
            registry.detect_from_single_file(shapes)
    # PixArt and LTX-Video 0.9 share adaln_single + transformer_blocks but have no sound branch
    video_only = {"adaln_single.linear.weight": [4096, 4096], "transformer_blocks.0.attn1.to_q.weight": [4096, 4096]}
    with pytest.raises(registry.UnsupportedModel, match="Could not recognise"):
        registry.detect_from_single_file(video_only)


def test_ltx25_recipe_alone_is_recognised_and_a_full_folder_imports(tmp_path):
    assert registry.detect_ltx({"recipe": "ltx-2.5"}, list(SIZES25) + list(TEXT25)) == "ltx25"
    assert registry.detect_ltx({"recipe": "ltx-2.3"}) is None  # 2.3 only by format + model_version, as before
    for name in list(SIZES25) + list(TEXT25):
        (tmp_path / name).write_bytes(b"0")
    (tmp_path / "split_model.json").write_text(json.dumps(SPLIT25))
    info = importer.inspect_ltx("dir", str(tmp_path))
    assert info["arch"] == "ltx25" and info["layout"] == "folder" and info["download_bytes"] == 0


def test_the_plans_on_16_and_24_gb():
    """LTX-2.5 encodes with Gemma 4 alone (staged_encode frees it before the rest loads): 9.0 GB peak on 16 GB (7dr).
    LTX-2.3's plan stays as before."""
    def plan(sizes, arch, ram):
        p = importer.make_plan({"arch": arch, "components": importer._ltx_components(sizes, arch),
                                "denoiser": "transformer"}, ram_gb=ram)
        return p["fits"], p["min_ram_gb"], p["est_peak_gb"]
    assert plan(SIZES, "ltx23", 16) == (True, 16, 11.8)  # as before LTX-2.5 (52965fc)
    assert plan(SIZES, "ltx23", 24) == (True, 16, 15.6)
    fits, min_ram, peak = plan(SIZES25, "ltx25", 16)
    assert fits and min_ram <= 16 and 9.0 <= peak
    assert plan(SIZES25, "ltx25", 24)[0]


def test_it_fits_a_16_gb_mac_and_the_plan_stays_above_the_measured_peak():
    info = {"arch": "ltx23", "components": importer._ltx_components(SIZES, "ltx23"), "denoiser": "transformer"}
    plan = importer.make_plan(info, ram_gb=16)
    assert plan["fits"]
    assert 8.0 <= plan["est_peak_gb"] <= plan["budget_gb"]  # 7cp: 8.0 GB measured in all
    assert not importer.make_plan(info, ram_gb=8)["fits"]


def test_clip_length_and_size_on_ltx_grids():
    assert [ltx23.frames_for(s) for s in (1, 2, 5)] == [25, 49, 121]  # 8n + 1 frames at 24 fps
    assert ltx23.snap(768, 512) == (768, 512)
    assert ltx23.snap(864, 480) == (896, 512)  # the app's 480p 16:9 size, onto 64 px
    assert ltx23.snap(100, 100) == (256, 256)


def test_the_runtime_extension_is_found_beside_the_venv(tmp_path):
    for pkg in ("ltx-core-mlx", "ltx-pipelines-mlx", "ltx-trainer"):
        (tmp_path / "extensions" / "ltx-2-mlx" / "packages" / pkg / "src").mkdir(parents=True)
    paths = ltx23.extension_paths(prefix=str(tmp_path / "venv"))
    assert [os.path.basename(os.path.dirname(p)) for p in paths] == ["ltx-core-mlx", "ltx-pipelines-mlx"]


@pytest.fixture
def auto_duration(monkeypatch):
    """ltx-2-mlx's AutoDuration (ltx_pipelines_mlx.utils.types) as a stand-in."""
    class AutoDuration:
        def __init__(self, min_seconds=1.0, max_seconds=20.0):
            self.min_seconds, self.max_seconds = min_seconds, max_seconds
    for name in ("ltx_pipelines_mlx", "ltx_pipelines_mlx.utils"):
        monkeypatch.setitem(sys.modules, name, types.ModuleType(name))
    monkeypatch.setitem(sys.modules, "ltx_pipelines_mlx.utils.types", types.SimpleNamespace(AutoDuration=AutoDuration))
    return AutoDuration


def test_auto_length_only_for_ltx25_and_clamped(auto_duration):
    auto = ltx23.frames_request({"video_auto": True, "video_seconds": 5}, 24, "ltx25")
    assert isinstance(auto, auto_duration) and (auto.min_seconds, auto.max_seconds) == (1.0, ltx23.LTX25_MAX_SECONDS)
    # 30 fps: the same clamp in seconds (ltx-2-mlx turns it into frames on the 8k + 1 grid)
    assert ltx23.frames_request({"video_auto": True}, 30, "ltx25").max_seconds == ltx23.LTX25_MAX_SECONDS
    # an LTX-2.3 job keeps its fixed length even with video_auto set
    assert ltx23.frames_request({"video_auto": True, "video_seconds": 5}, 24, "ltx23") == ltx23.frames_for(5, 24)
    assert ltx23.frames_request({"video_seconds": 5}, 24, "ltx25") == ltx23.frames_for(5, 24)


def test_auto_length_at_1080p_clamped_to_10_seconds(auto_duration):
    # 1080p on 24 GB: 10 s at most (MEASUREMENTS 7dx); 720p and the 1080p square keep their own clamp
    assert ltx23.frames_request({"video_auto": True, "width": 1920, "height": 1088}, 24, "ltx25").max_seconds == ltx23.LTX25_1080P_MAX_SECONDS == 10
    assert ltx23.frames_request({"video_auto": True, "width": 1088, "height": 1088}, 24, "ltx25").max_seconds == 10
    assert ltx23.frames_request({"video_auto": True, "width": 1280, "height": 704}, 24, "ltx25").max_seconds == ltx23.LTX25_MAX_SECONDS
    assert ltx23.frames_request({"video_auto": True, "width": 704, "height": 1280}, 24, "ltx25").max_seconds == ltx23.LTX25_MAX_SECONDS
    assert ltx23.frames_request({}, 24, "ltx23") == ltx23.frames_for(2, 24)  # the engine's default length


def _mlx_engine(monkeypatch, tmp_path, arch):
    """The MLX engine (loaded by path: the Diffusers engine has a main.py too) with a model.json of arch."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("mlx_main_ltx", os.path.join(os.path.dirname(__file__), "..", "..",
                                                                               "mlx", "main.py"))
    mlx_main = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mlx_main)
    monkeypatch.setattr(mlx_main.protocol, "log", lambda *a: None)
    monkeypatch.setattr(mlx_main.protocol, "result", lambda *a: None)
    (tmp_path / "weights").mkdir()
    (tmp_path / "model.json").write_text(json.dumps({"arch": arch, "weights_dir": "weights"}))
    eng = mlx_main.MlxEngine.__new__(mlx_main.MlxEngine)
    eng.reader, eng.unload, eng._state = None, lambda: None, lambda s: None
    return eng


def test_ltx25_runs_without_the_gemma_helper(monkeypatch, tmp_path):
    calls = []
    monkeypatch.setattr(ltx23, "run", lambda job, weights, gemma, images, **kw: calls.append((weights, gemma, kw["arch"]))
                        or "v.mp4")
    for name in ("helpers", "pinned"):  # the Gemma 3 helper belongs to LTX-2.3 only
        monkeypatch.setitem(sys.modules, name, types.SimpleNamespace(
            catalog=lambda: pytest.fail("helper looked up"), ready=lambda *a: pytest.fail("helper checked")))
    eng = _mlx_engine(monkeypatch, tmp_path, "ltx25")
    assert eng.generate({"model_dir": str(tmp_path), "prompt": "a fox"}) == ["v.mp4"]
    assert calls == [(str(tmp_path / "weights"), None, "ltx25")]


def test_ltx23_still_takes_the_gemma_helper(monkeypatch, tmp_path):
    calls = []
    monkeypatch.setattr(ltx23, "run", lambda job, weights, gemma, images, **kw: calls.append((gemma, kw["arch"])) or "v.mp4")
    monkeypatch.setitem(sys.modules, "helpers", types.SimpleNamespace(
        catalog=lambda: [{"id": ltx23.GEMMA_HELPER, "repo": "r"}], folder_of=lambda h: "/gemma"))
    monkeypatch.setitem(sys.modules, "pinned", types.SimpleNamespace(ready=lambda repo, folder: True))
    eng = _mlx_engine(monkeypatch, tmp_path, "ltx23")
    assert eng.generate({"model_dir": str(tmp_path)}) == ["v.mp4"] and calls == [("/gemma", "ltx23")]


def test_a_gpu_timeout_while_encoding_is_said_plainly(monkeypatch, tmp_path):
    # the measurement series' one-off (2026-12-20): Metal's watchdog during Gemma 4's eval in staged_encode
    def timeout(*a, **kw):
        raise RuntimeError("[METAL] Command buffer execution failed: Caused GPU Timeout Error "
                           "(00000002:kIOGPUCommandBufferCallbackErrorTimeout).")
    monkeypatch.setattr(ltx23, "run", timeout)
    eng = _mlx_engine(monkeypatch, tmp_path, "ltx25")
    with pytest.raises(RuntimeError, match="^macOS stopped the video .* Try again"):
        eng.generate({"model_dir": str(tmp_path), "prompt": "a chef chops onions", "video_auto": True})


@pytest.mark.parametrize("kind", ["gemma3", "gemma4"])
def test_gemma_is_freed_before_the_connector_loads(monkeypatch, kind):
    """kind gemma4: the 2.5 pack's own text encoder (ltx-2-mlx's PromptEncoder picks it in load())."""
    events = []
    monkeypatch.setitem(sys.modules, "mlx", types.ModuleType("mlx"))
    core = types.ModuleType("mlx.core")
    core.eval = lambda *a: events.append("eval")
    monkeypatch.setitem(sys.modules, "mlx.core", core)
    for name in ("ltx_core_mlx", "ltx_core_mlx.utils"):
        monkeypatch.setitem(sys.modules, name, types.ModuleType(name))
    memory = types.ModuleType("ltx_core_mlx.utils.memory")
    memory.aggressive_cleanup = lambda: events.append("cleanup")
    monkeypatch.setitem(sys.modules, "ltx_core_mlx.utils.memory", memory)

    class Encoder:
        _text_encoder = _feature_extractor = None

        def load(self):  # as ltx-2-mlx's PromptEncoder.load: each part only when it is missing
            self._encoder_kind = kind
            if self._text_encoder is None:
                events.append("load gemma")
                self._text_encoder = types.SimpleNamespace(encode_all_layers=lambda p, max_length: (["h"], "m"))
            if self._feature_extractor is None:
                assert self._text_encoder is not None
                events.append("load connector")
                self._feature_extractor = lambda h, attention_mask: ("video", "audio")

    enc = Encoder()
    assert ltx23.staged_encode(enc, "a fox") == ("video", "audio")
    assert events == ["load gemma", "eval", "cleanup", "load connector"]
    assert enc._text_encoder is None


class _Av(types.ModuleType):
    """Records what ltx23.write_mp4 asks of PyAV."""

    def __init__(self):
        super().__init__("av")
        self.log = {"video": 0, "audio": 0, "codecs": [], "metadata": {}}
        av = self

        class Stream:
            def __init__(self, codec):
                self.codec = codec

            def encode(self, frame=None):
                if frame is not None:
                    av.log[frame.kind] += 1
                return []

        class Container:
            metadata = av.log["metadata"]

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def add_stream(self, codec, rate=None):
                av.log["codecs"].append((codec, rate))
                return Stream(codec)

            def mux(self, packets):
                pass

        self.open = lambda path, mode, format=None: Container()
        self.VideoFrame = types.SimpleNamespace(from_ndarray=lambda a, format: types.SimpleNamespace(kind="video", shape=a.shape))
        self.AudioFrame = types.SimpleNamespace(
            from_ndarray=lambda a, format, layout: types.SimpleNamespace(kind="audio", shape=a.shape, layout=layout))


def test_the_mp4_gets_every_frame_the_sound_and_the_ai_notice(monkeypatch):
    av = _Av()
    monkeypatch.setitem(sys.modules, "av", av)
    chunks = [np.zeros((1, 3, n, 64, 96), np.float32) for n in (17, 16, 16)]  # tiled_decode's (B, 3, T, H, W)
    wave = np.zeros((1, 2, 48000 * 2), np.float32)
    assert ltx23.write_mp4("x.mp4", iter(chunks), wave, 24, "AI generated with VulKara (model: LTX-2.3)") == 49
    assert av.log["video"] == 49 and av.log["audio"] == -(-96000 // 1024)
    assert av.log["codecs"] == [("aac", 48000), ("h264_videotoolbox", 24)]
    assert av.log["metadata"]["comment"] == "AI generated with VulKara (model: LTX-2.3)"
    av.log.update(video=0, audio=0, codecs=[])
    assert ltx23.write_mp4("y.mp4", iter(chunks), None, 24, "n") == 49  # without sound: no audio stream
    assert av.log["codecs"] == [("h264_videotoolbox", 24)] and av.log["audio"] == 0


def test_a_failed_encode_leaves_no_video_behind(tmp_path):
    import pytest
    path = str(tmp_path / "ltx23_x.mp4")

    def broken(part):
        open(part, "wb").write(b"half a video")
        raise RuntimeError("encoder failed")
    with pytest.raises(RuntimeError):
        ltx23.written(path, broken)
    assert list(tmp_path.iterdir()) == []

    def good(part):
        open(part, "wb").write(b"video")
        return 49
    assert ltx23.written(path, good) == 49
    assert [p.name for p in tmp_path.iterdir()] == ["ltx23_x.mp4"]


def test_frame_counts_for_long_clips_and_30_fps():
    """LTX takes 8n + 1 frames: the counts of the measured clips (MEASUREMENTS 7cy)."""
    assert [ltx23.frames_for(s) for s in (5, 10, 20)] == [121, 241, 481]
    assert ltx23.frames_for(5, 30) == 153


def test_streamed_forwards_keep_the_adaln_lazy_with_the_eager_block(monkeypatch):
    """ltx-2-mlx switches the AdaLN dedupe off under block streaming (the compiled block takes no carrier), so the
    full-size pass needed one 9 × 4096 float32 buffer per token: 15.9 GB for 1080p 20 s, over the M2's 14.3 GB.
    The engine runs the eager block with the dedupe on instead (same latent bit for bit, MEASUREMENTS 7dp)."""
    model = types.SimpleNamespace(_ADALN_DEDUPE=True, _ADALN_LAZY=True)
    seen = []

    class LTXModel:
        def __call__(self, *a, **kw):
            seen.append((model._ADALN_DEDUPE, model._ADALN_LAZY))
            return "out"

    class StreamingLTXModel:  # as the package: both flags off around the inner model
        def __init__(self):
            object.__setattr__(self, "_shared_block", "eager")
            object.__setattr__(self, "_compiled_block", "compiled")

        def __call__(self, *a, **kw):
            model._ADALN_DEDUPE = model._ADALN_LAZY = False
            try:
                return LTXModel()(*a, **kw)
            finally:
                model._ADALN_DEDUPE = model._ADALN_LAZY = True

    model.LTXModel = LTXModel
    streaming = types.SimpleNamespace(StreamingLTXModel=StreamingLTXModel)
    for name, mod in (("ltx_core_mlx", types.ModuleType("ltx_core_mlx")), ("ltx_core_mlx.loader", types.ModuleType("l")),
                      ("ltx_core_mlx.loader.block_streaming", streaming), ("ltx_core_mlx.model", types.ModuleType("m")),
                      ("ltx_core_mlx.model.transformer", types.ModuleType("t")),
                      ("ltx_core_mlx.model.transformer.model", model)):
        monkeypatch.setitem(sys.modules, name, mod)
    ltx23.lazy_adaln()
    ltx23.lazy_adaln()  # twice: still one patch
    s = StreamingLTXModel()
    assert s("x") == "out" and seen == [(True, True)]
    assert object.__getattribute__(s, "_compiled_block") == "eager"
    assert (model._ADALN_DEDUPE, model._ADALN_LAZY) == (True, True)


def test_a_repo_missing_files_names_its_ltx_version(monkeypatch):
    sizes = {f: 1 for f in registry.LTX25_FILES if f != "vocoder.safetensors"}
    sizes["text_encoder_config.json"] = 1
    monkeypatch.setattr(importer, "_hf_json", lambda ref, name, token=None: {"recipe": "ltx-2.5"})
    monkeypatch.setattr(importer, "_hf_repo_info", lambda ref, token=None: (None, sizes))
    with pytest.raises(registry.UnsupportedModel, match="LTX-2.5 folder lacks vocoder"):
        importer.inspect_ltx("hf", "x/y")  # the folder check comes first: files is the repo list
    monkeypatch.setattr(registry, "detect_ltx", lambda split, files=None: "ltx25")
    with pytest.raises(registry.UnsupportedModel, match=r"^This LTX-2\.5 repo lacks vocoder\.safetensors$"):
        importer.inspect_ltx("hf", "x/y")


def test_split_model_json_that_is_no_object_is_no_ltx():
    for split in ([1, 2], "2.5", 3, None):
        assert registry.detect_ltx(split, []) is None


# MEASUREMENTS 7dr (Mac mini M4 16 GB, LTX-2.5): frames, stage 1 per step, what came after stage 1 (3 stage-2 steps and
# the decode), in seconds
SERIES = [(49, 17.5, 3 * 42 + 23), (49, 16.6, 61 + 33 + 33 + 15), (121, 24.9, 3 * 101 + 54), (121, 21.0, 3 * 78 + 36),
          (241, 47.9, 3 * 250 + 108), (241, 40.7, 3 * 173 + 71), (481, 102.0, 3 * 687 + 212), (481, 75.8, 3 * 448 + 139)]


# MEASUREMENTS 7dv (Mac mini M4 16 GB, LTX-2.3): frames, width, height, stage 1 per step, what came after stage 1, in s
SERIES_23 = [(49, 704, 704, 19.3, 149), (121, 704, 704, 25.0, 354), (241, 704, 704, 47.8, 846),
             (49, 768, 512, 18.5, 114), (121, 768, 512, 22.5, 268), (241, 768, 512, 37.2, 579)]


@pytest.mark.parametrize("arch,frames,width,height,stage1,rest",
                         [("ltx25", f, 704, 704, s, r) for f, s, r in SERIES] + [("ltx23", *run) for run in SERIES_23])
def test_the_time_left_after_stage_1_follows_the_measured_runs(arch, frames, width, height, stage1, rest):
    """The queue counts the time left from the progress; stage 2 and the decode grow with the length (LTX-2.5 20 s: one
    stage-2 step 6.7 stage-1 steps), counted as equal steps the app showed 5 min left where 38 were. LTX-2.3 also grows
    with the picture: with LTX-2.5's weights a 768 x 512 2 s clip showed twice the time left."""
    stage2, decode = ltx23.step_weights(frames, width, height, arch)
    assert abs((3 * stage2 + decode) * stage1 / rest - 1) < 0.2


def test_ltx23_weights_stay_at_least_one_step_for_tiny_clips():
    assert min(ltx23.step_weights(1, 256, 256, "ltx23")) >= 1


def _reports(frames, broken_off):
    """The progress the two denoising loops report through ltx23._Steps. LTX-2.5's ancestral loop breaks off at its last
    step (no report after it), LTX-2.3's runs out (one more report at its end); traced on the Mac mini 2026-12-26."""
    seen = []
    tracker = ltx23.ProgressTracker(ltx23.step_weights(frames, 704, 704, "ltx25"), seen.append)
    for n in (8, 3):
        for i, _ in enumerate(ltx23._Steps(range(n), on_step=tracker.step)):
            if broken_off and i == n - 1:
                break
    return seen, tracker


@pytest.mark.parametrize("broken_off", [True, False])
def test_progress_counts_the_steps_done_in_each_loop_by_their_weight(broken_off):
    """Each report says how many steps of its loop are done (before step i: i). Counted over all reports instead, LTX-2.5
    stood still for a whole stage-2 step and LTX-2.3 jumped one ahead."""
    seen, tracker = _reports(481, broken_off)
    stage2, decode = ltx23.step_weights(481, 704, 704, "ltx25")
    total = 8 + 3 * stage2 + decode
    end = 0 if broken_off else 1  # the report after the last step
    want = [100 * i / total for i in range(8 + end)] + [100 * (8 + i * stage2) / total for i in range(3 + end)]
    assert seen == pytest.approx(want)
    assert all(b >= a for a, b in zip(seen, seen[1:])) and seen[-1] < 100
    tracker.decoding()  # the decode starts: all denoising done, the rest is the decode's share
    assert seen[-1] == pytest.approx(100 * (8 + 3 * stage2) / total)
