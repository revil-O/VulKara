# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
import os

import importer

INDEX = {"text_encoder": ["transformers", "CLIPTextModel"], "text_encoder_3": ["transformers", "T5EncoderModel"],
         "transformer": ["diffusers", "SD3Transformer2DModel"], "scheduler": ["diffusers", "Sched"]}


def test_variant_names():
    assert importer._variant_of("te/model.fp16.safetensors") == "fp16"
    assert importer._variant_of("te/model.fp16-00001-of-00002.safetensors") == "fp16"
    assert importer._variant_of("te/model.safetensors.index.fp16.json") == "fp16"
    assert importer._variant_of("te/model-00001-of-00002.safetensors") is None
    assert importer._variant_of("te/model.safetensors.index.json") is None
    assert importer._variant_of("fp16_models/model.safetensors") is None


def test_sharded_fp16_variant_is_not_downloaded_twice():
    """SD 3.5 Medium: plain and fp16 shards side by side (the fp16 names use "-" after fp16)."""
    files = ["model_index.json", "scheduler/scheduler_config.json",
             "text_encoder/config.json", "text_encoder/model.safetensors", "text_encoder/model.fp16.safetensors",
             "text_encoder_3/config.json",
             "text_encoder_3/model-00001-of-00002.safetensors", "text_encoder_3/model-00002-of-00002.safetensors",
             "text_encoder_3/model.fp16-00001-of-00002.safetensors",
             "text_encoder_3/model.fp16-00002-of-00002.safetensors",
             "text_encoder_3/model.safetensors.index.json", "text_encoder_3/model.safetensors.index.fp16.json",
             "transformer/config.json", "transformer/diffusion_pytorch_model.safetensors"]
    wanted, variant = importer._repo_plan_files(files, INDEX)
    assert variant is None
    te3 = [f for f in wanted if f.startswith("text_encoder_3/")]
    assert te3 == ["text_encoder_3/config.json", "text_encoder_3/model-00001-of-00002.safetensors",
                   "text_encoder_3/model-00002-of-00002.safetensors", "text_encoder_3/model.safetensors.index.json"]
    assert "text_encoder/model.fp16.safetensors" not in wanted


def test_fp16_only_repo_uses_the_variant():
    files = ["model_index.json", "text_encoder/config.json", "text_encoder/model.fp16.safetensors",
             "text_encoder_3/config.json", "text_encoder_3/model.fp16-00001-of-00002.safetensors",
             "text_encoder_3/model.fp16-00002-of-00002.safetensors", "text_encoder_3/model.safetensors.index.fp16.json",
             "transformer/config.json", "transformer/diffusion_pytorch_model.fp16.safetensors"]
    wanted, variant = importer._repo_plan_files(files, INDEX)
    assert variant == "fp16"
    assert "text_encoder_3/model.safetensors.index.fp16.json" in wanted


def test_civitai_api_key_is_not_sent_to_the_storage_redirect():
    import urllib.request
    import civitai
    h = civitai._DropAuthOnRedirect()
    req = civitai._request("https://civitai.com/api/download/models/1", token="secret")
    storage = h.redirect_request(req, None, 307, "Temporary Redirect", {}, "https://b2.civitai.com/file?X-Amz-Signature=1")
    assert not storage.has_header("Authorization")
    same_host = h.redirect_request(req, None, 307, "Temporary Redirect", {}, "https://civitai.com/api/download/models/2")
    assert same_host.get_header("Authorization") == "Bearer secret"
    assert isinstance(h, urllib.request.HTTPRedirectHandler)


def test_civitai_trigger_words_are_cleaned():
    import civitai
    assert civitai.clean_trigger_words(["t4tt00", "simple ", "a, b", "T4TT00", ""]) == ["t4tt00", "simple", "a", "b"]


def test_files_from_disk_get_the_authors_trigger_words_from_civitai(monkeypatch):
    import civitai
    monkeypatch.setattr(importer, "progress", lambda *a, **k: None)
    monkeypatch.setenv("VK_HASH_LOOKUPS", "1")  # allowed in Settings → Privacy
    found = {"model_id": 1, "version_id": 2, "name": "Tattoo design", "base_model": "SDXL 1.0",
             "trigger_words": ["Tattoo_gen"], "images": []}
    monkeypatch.setattr(civitai, "lookup_hash", lambda sha, token=None: found if sha == "abc" else None)
    m = {"sha256": "abc", "trigger_words": ["from_metadata"], "source": {"type": "file"}}
    importer._civitai_by_hash(m, None)
    assert m["trigger_words"] == ["Tattoo_gen"] and m["civitai"]["version_id"] == 2
    offline = {"sha256": "other", "trigger_words": ["from_metadata"], "source": {"type": "file"}}
    importer._civitai_by_hash(offline, None)
    assert offline["trigger_words"] == ["from_metadata"] and "civitai" not in offline


def _fake_import(tmp_path, monkeypatch):
    """run_import of a local file as far as the manifest, without reading weights."""
    import memory
    import registry
    src = tmp_path / "x.gguf"
    src.write_bytes(b"0")
    monkeypatch.setattr(importer, "progress", lambda *a, **k: None)
    monkeypatch.setattr(importer, "emit", lambda *a, **k: None)
    monkeypatch.setattr(importer, "_single_file_is_lora", lambda *a, **k: False)
    monkeypatch.setattr(importer, "inspect", lambda source, ref, **k: {
        "arch": "sd15", "denoiser": "unet", "components": {"unet": 0.9, "vae": 0.1}, "layout": "single_denoiser",
        "source": source, "ref": ref})
    monkeypatch.setattr(importer, "_materialize", lambda info, target, token: {"layout": "single_denoiser"})
    monkeypatch.setattr(importer, "_add_preview", lambda *a, **k: None)
    monkeypatch.setattr(registry, "runtime_too_old", lambda arch: None)
    monkeypatch.setattr(memory, "total_ram_gb", lambda: 15.9999)
    return str(src)


def test_an_import_says_which_mac_it_was_made_on(tmp_path, monkeypatch):
    """imported_on: the app's id of the Mac (a hash it passes in VK_MACHINE_ID) and its memory in whole GB, so that a
    folder copied to another Mac is told apart there (src/main/foreign_mac.ts)."""
    import json
    src = _fake_import(tmp_path, monkeypatch)
    monkeypatch.setenv("VK_MACHINE_ID", "0123456789abcdef")
    importer.run_import("file", src, "Here", root=str(tmp_path / "models"))
    m = json.loads((tmp_path / "models" / "Here" / "model.json").read_text())
    assert m["imported_on"] == {"machine": "0123456789abcdef", "ram_gb": 16}
    assert round(m["plan"]["ram_gb"]) == m["imported_on"]["ram_gb"]

    # run without the app (no id): the memory is still told
    monkeypatch.delenv("VK_MACHINE_ID")
    importer.run_import("file", src, "Elsewhere", root=str(tmp_path / "models"))
    m = json.loads((tmp_path / "models" / "Elsewhere" / "model.json").read_text())
    assert m["imported_on"] == {"ram_gb": 16}




def test_installs_need_50_gb_free_on_the_models_disk(tmp_path, monkeypatch):
    import collections
    import shutil
    import pytest
    import importer
    monkeypatch.setattr(importer, "MIN_INSTALL_FREE_GB", 50.0)
    monkeypatch.setattr(importer, "_important_free", lambda folder: None)  # macOS gives no figure: shutil's counts
    usage = collections.namedtuple("usage", "total used free")
    monkeypatch.setattr(shutil, "disk_usage", lambda p: usage(0, 0, 49 * 1024 ** 3))
    with pytest.raises(importer.NotEnoughSpace, match="Only 49 GB free"):
        importer.run_import("hf", "a/b", "b", dry_run=True, root=str(tmp_path / "not-made-yet"))
    # 50 GB free is enough
    monkeypatch.setattr(shutil, "disk_usage", lambda p: usage(0, 0, 50 * 1024 ** 3))
    importer.ensure_install_room(str(tmp_path))


def test_purgeable_space_counts_for_installs(tmp_path, monkeypatch):
    # Intel Mac 2026-11-23: 44 GB free by statfs, 142 GB by the Finder (local Time Machine snapshots)
    import collections
    import shutil
    import importer
    monkeypatch.setattr(importer, "MIN_INSTALL_FREE_GB", 50.0)
    usage = collections.namedtuple("usage", "total used free")
    monkeypatch.setattr(shutil, "disk_usage", lambda p: usage(0, 0, 44 * 1024 ** 3))
    monkeypatch.setattr(importer, "_important_free", lambda folder: 142 * 1024 ** 3)
    importer.ensure_install_room(str(tmp_path))
    assert importer.free_bytes(str(tmp_path)) == 142 * 1024 ** 3


def test_macos_answers_the_important_free_space(tmp_path):
    import shutil
    import importer
    got = importer._important_free(str(tmp_path))
    assert isinstance(got, int) and got > 0
    assert importer.free_bytes(str(tmp_path)) >= shutil.disk_usage(str(tmp_path)).free - 1024 ** 3


def test_an_mflux_repository_downloads_only_what_mflux_reads():
    import importer
    names = ["model_index.json", "transformer/0.safetensors", "text_encoder/config.json", "text_encoder/LICENSE",
             "tokenizer/tokenizer.json", "tokenizer/chat_template.jinja", "fonts/DejaVuSans.ttf",
             "fonts/Aileron-Regular.otf", "fonts/LICENSE-DejaVu.txt", "LICENSE.md", "NOTICE.md", "preview.jpg",
             "README.md", "gallery/a.png", "pytorch_model.bin", "handler.py", ".gitattributes"]
    assert importer.mflux_files(names) == sorted(
        ["model_index.json", "transformer/0.safetensors", "text_encoder/config.json", "text_encoder/LICENSE",
         "tokenizer/tokenizer.json", "tokenizer/chat_template.jinja", "fonts/DejaVuSans.ttf",
         "fonts/Aileron-Regular.otf", "fonts/LICENSE-DejaVu.txt", "LICENSE.md", "NOTICE.md"])


def test_a_gated_refusal_with_a_token_is_reported_as_the_token(monkeypatch):
    import pytest
    GatedRepoError = type("GatedRepoError", (Exception,), {})
    sent = []

    def refuse(*a, **kw):
        raise GatedRepoError("401 Client Error.")

    monkeypatch.setattr(importer, "run_import", refuse)
    monkeypatch.setattr(importer, "emit", lambda tag, payload: sent.append(payload["code"]))
    for token, code in (("hf_x", "TokenRejected"), (None, "GatedRepoError")):
        if token:
            monkeypatch.setenv("HF_TOKEN", token)
        else:
            monkeypatch.delenv("HF_TOKEN", raising=False)
        with pytest.raises(GatedRepoError):
            importer.main(["--source", "hf", "--ref", "black-forest-labs/FLUX.1-schnell"])
        assert sent[-1] == code


def test_hf_import_records_revision_and_file_hashes(tmp_path, monkeypatch):
    """source.revision / source.files: the repo commit and the Hub's LFS SHA-256 of the downloaded weight files, so the
    model updater can tell whether the weights changed upstream."""
    import json
    import maker_settings
    _fake_import(tmp_path, monkeypatch)
    monkeypatch.setattr(maker_settings, "from_hf", lambda *a, **k: {})
    monkeypatch.setattr(importer, "inspect", lambda source, ref, **k: {
        "arch": "sd15", "denoiser": "unet", "components": {"unet": 0.9}, "layout": "repo", "source": source, "ref": ref,
        "files": ["transformer/x.safetensors", "transformer/config.json", "text_encoder/y.safetensors"]})
    monkeypatch.setitem(importer._REPO_REV, "a/b", "c0ffee")
    monkeypatch.setitem(importer._LFS_SHA256, ("a/b", "transformer/x.safetensors"), "abc123")
    monkeypatch.setitem(importer._LFS_SHA256, ("a/b", "other.safetensors"), "not downloaded")
    importer.run_import("hf", "a/b", "M", root=str(tmp_path / "models"))
    src = json.loads((tmp_path / "models" / "M" / "model.json").read_text())["source"]
    assert src["revision"] == "c0ffee"
    assert src["files"] == {"transformer/x.safetensors": "abc123"}


def test_old_manifest_without_revision_still_loads(tmp_path, monkeypatch):
    import json
    src = _fake_import(tmp_path, monkeypatch)
    importer.run_import("file", src, "Old", root=str(tmp_path / "models"))
    s = json.loads((tmp_path / "models" / "Old" / "model.json").read_text())["source"]
    assert "revision" not in s and "files" not in s


def _stall_fast(monkeypatch, seconds=0.3):
    monkeypatch.setattr(importer._ProgressWatcher, "STALL_S", seconds)
    monkeypatch.setattr(importer._ProgressWatcher, "POLL_S", 0.1)


def test_a_stalled_download_is_tried_once_more_then_reported(tmp_path, monkeypatch):
    """No new bytes for STALL_S: the download is aborted (in its own thread only), tried once more, then
    DownloadStalled says so; a thread outside the download goes on untouched."""
    import threading
    import time
    import pytest
    _stall_fast(monkeypatch)
    (tmp_path / "part.incomplete").write_bytes(b"x" * 10)
    calls, other = [], {}

    def bystander():
        try:
            end = time.monotonic() + 2.5
            while time.monotonic() < end:
                time.sleep(0.01)
            other["ok"] = True
        except BaseException as e:  # noqa: BLE001 - what must not arrive here
            other["hit"] = e

    t = threading.Thread(target=bystander)
    t.start()

    def hangs():
        calls.append(1)
        end = time.monotonic() + 20
        while time.monotonic() < end:  # a download that never adds a byte
            time.sleep(0.01)
        return "never"

    start = time.monotonic()
    with pytest.raises(importer.DownloadStalled, match="No data arrived"):
        importer._watched(hangs, str(tmp_path), 100, "Downloading x")
    t.join()
    assert len(calls) == 2 and time.monotonic() - start < 8
    assert other == {"ok": True}
    assert (tmp_path / "part.incomplete").exists()  # the watcher deletes nothing


def test_a_growing_download_is_not_stalled(tmp_path, monkeypatch):
    import time
    _stall_fast(monkeypatch)
    f = tmp_path / "part.incomplete"
    calls = []

    def grows():
        calls.append(1)
        for _ in range(15):
            with open(f, "ab") as out:
                out.write(b"x")
            time.sleep(0.1)
        return "done"

    assert importer._watched(grows, str(tmp_path), 100, "Downloading x") == "done"
    assert calls == [1]


def test_a_stall_after_the_download_ended_is_dropped(tmp_path, monkeypatch):
    """The download returns while the watcher fires: nothing arrives later in the caller's code."""
    import time
    _stall_fast(monkeypatch, 0.05)
    w = importer._ProgressWatcher(str(tmp_path), 100, "x")
    with w:
        end = time.monotonic() + 0.5
        try:
            while time.monotonic() < end:
                time.sleep(0.01)
        except importer._Stall:
            pass
    time.sleep(0.3)  # an undelivered stall would surface in this loop
    assert w.stalled


def _silent_hub(after=1024 * 1024, rate=None, size=None):
    """A local Hugging Face stand-in: HEAD gives the file's metadata, GET sends `after` bytes and then nothing (the
    connection stays open); with `rate` (bytes/s) it sends the whole file at that pace instead. Returns (server,
    requests seen, stop event)."""
    import http.server
    import threading
    import time
    size, seen, stop = size or 4 * after, [], threading.Event()

    class H(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *a):
            pass

        def _head(self, status, length):
            self.send_response(status)
            self.send_header("X-Repo-Commit", "a" * 40)
            self.send_header("ETag", '"e1"')
            self.send_header("Content-Length", str(length))
            self.end_headers()

        def do_HEAD(self):
            self._head(200, size)

        def do_GET(self):
            if "/resolve/" not in self.path:  # huggingface_hub's other calls (1.33: /api/agent-harnesses)
                self._head(404, 0)
                return
            rng = self.headers.get("Range")
            seen.append(rng)
            start = int(rng.split("=")[1].split("-")[0]) if rng else 0
            self._head(206 if rng else 200, size - start)
            try:
                if rate and not rng:
                    piece = rate // 50
                    for _ in range(0, size, piece):
                        self.wfile.write(b"\0" * piece)
                        self.wfile.flush()
                        time.sleep(0.02)
                    return
                if not rng:
                    self.wfile.write(b"\0" * after)
                    self.wfile.flush()
            except OSError:
                return  # the client went away (a stopped download)
            stop.wait(30)  # silent, the socket stays open

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, seen, stop


def _against_silent_hub(tmp_path, body, stall_s=1, timeout=5, **hub):
    """Runs `body` (Python lines; `importer`, `Path` and `tmp` are there, the watcher stalls after `stall_s`) in a
    process of its own against _silent_hub(**hub): HF_ENDPOINT is read when huggingface_hub is imported. The hub's
    write chunk stays the importer's own. Returns (output, GETs seen)."""
    import os
    import subprocess
    import sys
    srv, seen, stop = _silent_hub(**hub)
    script = ("import sys; sys.path.insert(0, %r)\n"
              "from pathlib import Path\n"
              "import importer\n"
              "importer._ProgressWatcher.STALL_S = %r\n"
              "tmp = Path(%r)\n" % (os.path.dirname(os.path.dirname(os.path.abspath(__file__))), stall_s,
                                     str(tmp_path))) + body
    env = dict(os.environ, HF_ENDPOINT="http://127.0.0.1:%d" % srv.server_address[1], HF_HUB_DISABLE_XET="1",
               HF_HUB_DOWNLOAD_TIMEOUT=str(timeout), HF_HOME=str(tmp_path / "hf"), HF_HUB_OFFLINE="0")
    try:
        out = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, timeout=60)
    finally:
        stop.set()
        srv.shutdown()
    return out.stdout + out.stderr, seen


def _hub_starts_over():
    """huggingface_hub 1.x downloads into a file of its own per try and deletes it on an error: a retry starts over
    and no .incomplete stays behind; 0.36 (the Intel build's) keeps it and resumes."""
    import huggingface_hub
    return int(huggingface_hub.__version__.split(".")[0]) >= 1


def _assert_two_tries(tmp_path, seen):
    partial = list(tmp_path.rglob("*.incomplete"))
    if _hub_starts_over():
        assert seen == [None, None] and not partial
    else:
        assert seen == [None, "bytes=%d-" % (1024 * 1024)] and partial


def test_a_silent_server_ends_in_download_stalled_after_one_retry(tmp_path):
    """Integration: the real hf_hub_download against a local server that stops sending after 1 MB. With a short
    stall time the watcher aborts, tries once more and reports DownloadStalled."""
    out, seen = _against_silent_hub(tmp_path, (
        "try:\n"
        "    importer._download_single_file({'ref': 'org/repo', 'file': 'model.safetensors',"
        " 'download_bytes': 4 << 20}, tmp, None)\n"
        "except importer.DownloadStalled as e:\n"
        "    print('STALLED', e)\n"))
    assert "STALLED No data arrived while downloading model file" in out, out
    _assert_two_tries(tmp_path, seen)


_BASE_INFO = "info = {'base_files': {'text_encoder': 'te.safetensors'}, 'base_repo': 'org/repo'}\n"


def test_a_stopped_base_file_download_leaves_no_partial_file_and_raises_the_stop(tmp_path):
    """Download-Restpunkte (0.11.6): stopping a ComfyUI base-file download (Ming's text encoder) raises the engine's
    stop exception itself (no traceback: comfy/main.py catches StopRequested) and leaves no .incomplete in base/.cache.
    Real hf_hub_download (Xet off, as the app runs it)."""
    if not _hub_starts_over():
        import pytest
        pytest.skip("huggingface_hub 0.36 (Intel) takes no progress bar: the stop comes after the file")
    out, seen = _against_silent_hub(tmp_path, _BASE_INFO + (
        "class Stop(Exception): pass\n"
        "calls = []\n"
        "def report(stage, pct):\n"
        "    calls.append(stage)\n"
        "    if len(calls) > 1: raise Stop()  # the first call announces the download, the next comes from its bar\n"
        "try:\n"
        "    importer._comfy_base_files(info, tmp / 'M', None, report=report)\n"
        "except Stop:\n"
        "    print('STOPPED')\n"))
    assert "STOPPED" in out and "Traceback" not in out, out
    assert seen == [None] and (tmp_path / "M" / "base").is_dir()
    if _hub_starts_over():
        assert not list(tmp_path.rglob("*.incomplete"))


def test_base_files_load_with_a_hub_without_a_progress_bar_argument(tmp_path, monkeypatch):
    """huggingface_hub 0.36 (the Intel build's) has no tqdm_class on hf_hub_download: the base file still loads
    (on 1.x the bar reports and carries a stop, see above)."""
    import huggingface_hub

    def hub_036(repo_id, filename, *, local_dir=None, token=None):
        path = os.path.join(local_dir, filename)
        os.makedirs(local_dir, exist_ok=True)
        with open(path, "wb") as f:
            f.write(b"x")
        return path
    monkeypatch.setattr(huggingface_hub, "hf_hub_download", hub_036)
    files = importer._comfy_base_files({"base_files": {"text_encoder": "te.safetensors"}, "base_repo": "org/repo"},
                                       tmp_path / "M", None, report=lambda stage, pct: None)
    assert files == {"text_encoder": os.path.join("base", "te.safetensors")}


def test_a_stalled_base_file_download_ends_in_download_stalled(tmp_path):
    """The ComfyUI base files (Ming's 12.8 GB text encoder) have the same watcher; the engine's report is left to
    the download's own bar (a stop raised in the watcher's thread would end only that thread)."""
    out, seen = _against_silent_hub(tmp_path, _BASE_INFO + (
        "try:\n"
        "    importer._comfy_base_files(info, tmp / 'M', None, report=lambda stage, pct: None)\n"
        "except importer.DownloadStalled as e:\n"
        "    print('STALLED', e)\n"))
    assert "STALLED No data arrived while downloading te.safetensors" in out, out
    _assert_two_tries(tmp_path, seen)


_SINGLE_FILE = ("    importer._download_single_file({'ref': 'org/repo', 'file': 'model.safetensors',"
                " 'download_bytes': 12 << 20}, tmp, None)\n")


def test_a_slow_but_running_download_is_not_aborted(tmp_path):
    """A working download is never aborted: the hub's bytes must reach the disk well within STALL_S. Scaled from the
    real case (20 kB/s against 180 s): 1 s stall time, 2.5 MiB/s, 12 MiB. The hub's own 10 MiB write chunk would put
    the first byte on the disk after 4 s; the importer's 1 MiB chunk every 0.4 s."""
    out, seen = _against_silent_hub(tmp_path, "try:\n" + _SINGLE_FILE + "    print('DONE')\n"
                                    "except importer.DownloadStalled as e:\n    print('STALLED', e)\n",
                                    rate=5 * 512 * 1024, size=12 << 20)
    assert "DONE" in out and "STALLED" not in out, out
    assert seen == [None] and (tmp_path / "file" / "model.safetensors").stat().st_size == 12 << 20


def test_a_silent_socket_the_hub_gives_up_on_is_tried_once_more_then_download_stalled(tmp_path):
    """The common stall: a silent socket. The hub's own read timeout (5 retries) ends it before STALL_S; that counts as
    a stall too: one more try, then DownloadStalled (the app's translated reason, imports.ts REASONS)."""
    out, seen = _against_silent_hub(tmp_path, (
        "import time; time.sleep = lambda s: None  # the hub's 1 s pause between its read retries\n"
        "try:\n" + _SINGLE_FILE + "except importer.DownloadStalled as e:\n    print('STALLED', e)\n"),
        stall_s=600, timeout=1)
    assert "STALLED No data arrived while downloading model file, also on a second try" in out, out
    # two tries of ours, the hub's own resumes in between; 0.36 resumes our second try too (no second GET without Range)
    assert seen.count(None) == (2 if _hub_starts_over() else 1) and len(seen) > 2


def test_a_failing_progress_report_does_not_end_the_stall_check(tmp_path, monkeypatch):
    """The engines' reports (protocol.status) do not raise; if one did, the watcher keeps watching."""
    import time
    import pytest
    _stall_fast(monkeypatch)

    def report(stage, pct):
        raise RuntimeError("display broke")

    def hangs():
        end = time.monotonic() + 20
        while time.monotonic() < end:
            time.sleep(0.01)

    with pytest.raises(importer.DownloadStalled):
        importer._watched(hangs, str(tmp_path), 100, "Downloading x", report=report)


def test_a_timeout_wrapped_as_connection_error_counts_as_a_stall():
    """requests (hub 0.36, Intel) turns urllib3's ReadTimeoutError in the body into a ConnectionError (models.py
    `raise ConnectionError(e)` in its except): the timeout is found in the chain. A plain ConnectionError (server
    unreachable) stays one."""
    class ReadTimeoutError(Exception):
        pass

    class RequestsConnectionError(ConnectionError):
        pass

    try:
        try:
            raise ReadTimeoutError("Read timed out.")
        except ReadTimeoutError as e:
            raise RequestsConnectionError(e)
    except RequestsConnectionError as wrapped:
        assert importer._is_timeout(wrapped)
    assert not importer._is_timeout(RequestsConnectionError("Failed to establish a new connection"))
    assert not importer._is_timeout(ConnectionRefusedError())
    loop = ConnectionError("x")
    loop.__context__ = loop  # a chain that ends nowhere: the walk stays bounded
    assert not importer._is_timeout(loop)
