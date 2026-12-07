# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""Model radar: classification of new models from recorded API answers (tests/fixtures/radar)."""
import json
import os

import net
import previews
import pytest
import radar
import urllib.request

FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "radar")


def load(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return json.load(f)


def hf(repo, origin="hf"):
    for name in ("hf_new.json", "hf_trending.json", "comfy_org.json"):
        for m in load(name):
            if m["id"] == repo:
                return m, origin
    raise KeyError(repo)


def item(repo, origin="hf"):
    return radar.normalize_hf(*hf(repo, origin))


def test_curated_16gb_is_stage_a():
    it = item("Tongyi-MAI/Z-Image-Turbo")
    out = radar.classify(it, {"Tongyi-MAI/Z-Image-Turbo": {"tested": "Mac mini M4 16 GB"}})
    assert out["stage"] == "A"


def test_curated_24gb_is_stage_b():
    it = item("Tongyi-MAI/Z-Image-Turbo")
    assert radar.classify(it, {"Tongyi-MAI/Z-Image-Turbo": {"tested": "M2 24 GB"}})["stage"] == "B"


def test_ming_from_comfy_org_is_guess():
    out = radar.classify(item("Comfy-Org/Ming-Image", "comfy-org"), {})
    assert (out["stage"], out["family"]) == ("guess", "ming_image")


def test_tags_alone_never_stage_c():
    items = [radar.normalize_hf(m, "hf") for n in ("hf_new.json", "hf_trending.json") for m in load(n)]
    items += [radar.normalize_hf(m, "comfy-org") for m in load("comfy_org.json")]
    items = [radar.classify(i, {}) for i in items if i]
    assert items and all(i["stage"] in {"A", "B", "D", "guess", "unknown"} for i in items)


def test_foreign_family_is_d():
    it = {"id": "hf:x/HiDream-I1", "source": "hf", "ref": "HiDream-ai/HiDream-I1-Full", "gated": False,
          "base_model": None, "class_name": None}
    assert radar.classify(it, {})["stage"] == "D"


def test_unknown_comfy_org_model_is_d():
    out = radar.classify(item("Comfy-Org/Fibo-2.0", "comfy-org") | {"base_model": None, "ref": "Comfy-Org/X"}, {})
    assert out["stage"] == "D"


def test_noise_is_dropped():
    for repo in ("TSFEWAFA/Moss-image-nsfw-uncensored-lora", "GALACTUS06/omniverse-design-sd15-lora",
                 "Kazzze/sketchpaint-style-lora-noobai", "supermansundies/Minimax-H3-Image-Pose-Transfer-Lora"):
        assert item(repo) is None, repo
    for repo in ("Comfy-Org/Ming-3.0-TTS", "Comfy-Org/WeVisOne-VL"):
        assert item(repo, "comfy-org") is None, repo
    for repo in ("MiniMax-Music-3", "Pixal3D", "RT-DETR", "marigold-v2-0", "RelayVSR", "SeedVR2", "Wan-Animate-2",
                 "LongCat-Video-Avatar"):
        assert item("Comfy-Org/" + repo, "comfy-org") is None, repo
    assert item("mradermacher/Pictor-27B-GGUF") is None  # library transformers


def test_comfy_org_image_models_stay():
    for repo in ("Ming-Image", "Qwen-Image-2.1", "Fibo-2.0", "MiniMax-H3-Image"):
        assert item("Comfy-Org/" + repo, "comfy-org") is not None, repo


def test_comfy_org_split_files_layout_is_kept():
    for repo in ("Z-Image", "Qwen-Image"):
        it = item("Comfy-Org/" + repo, "comfy-org")
        assert it is not None, repo
        assert radar.classify(it, {})["stage"] in ("guess", "A", "B", "D"), repo


def test_lora_only_as_whole_word():
    raw = {"id": "x/Flora-v1", "library_name": "diffusers", "tags": ["diffusers"], "createdAt": "2026-12-01"}
    assert radar.normalize_hf(raw, "hf")["ref"] == "x/Flora-v1"
    assert radar.normalize_hf({**raw, "id": "x/style-lora-v1"}, "hf") is None


def test_gated_without_info_is_unknown():
    it = item("black-forest-labs/FLUX.1-dev")
    assert it["gated"] is True
    out = radar.classify({**it, "base_model": None, "class_name": None, "ref": "x/y"}, {})
    assert out["stage"] == "unknown"
    assert radar.classify(it, {})["stage"] in {"guess", "unknown"}


def test_quantization_folds_into_base():
    items = [item("unsloth/Qwen-Image-2.1-GGUF"), item("Qwen/Qwen-Image-2.1")]
    out = radar.merge(items)
    assert [i["ref"] for i in out] == ["Qwen/Qwen-Image-2.1"]
    assert out[0]["derivatives"] == 1


def test_merge_same_id_once():
    a = item("Qwen/Qwen-Image-2.1")
    assert len(radar.merge([a, dict(a)])) == 1


def test_civitai_known_base_dropped():
    sdxl = [m for m in load("civitai_models.json")["items"] if m["id"] == 277058][0]
    known = set(load("civitai_enums.json")["BaseModel"])
    assert radar.normalize_civitai(sdxl, known) is None


def test_civitai_new_base_kept():
    m = [m for m in load("civitai_models.json")["items"] if m["id"] == 3045541][0]
    out = radar.normalize_civitai(m, set(load("civitai_enums.json")["BaseModel"]))
    assert out["id"] == "civitai:base:MiniMax H3 Image" and out["source"] == "civitai"
    assert radar.classify(out, {})["stage"] == "unknown"


def test_civitai_base_new_in_enums_kept():
    m = [m for m in load("civitai_models.json")["items"] if m["id"] == 277058][0]
    out = radar.normalize_civitai(m, set())
    assert out["id"] == "civitai:base:SDXL 1.0"
    assert radar.classify(out, {})["family"] == "sdxl"


def test_mflux_new_models_parsed():
    out = radar.parse_mflux(load("mflux_releases.json"))
    assert [i["id"] for i in out] == ["mflux:FIBO 2", "mflux:Anima", "mflux:MOSS-Image-SFT", "mflux:Iris-3B"]
    stages = {i["title"]: radar.classify(i, {})["stage"] for i in out}
    assert stages == {"FIBO 2": "guess", "Anima": "guess", "MOSS-Image-SFT": "guess", "Iris-3B": "D"}


# --- Abruf (run) mit Fake-fetch ---
import io
import time
import urllib.error

NOW = int(time.time())
HF_URL = "https://huggingface.co/api/models"


def _fake(handler):
    calls = []

    def fetch(url):
        calls.append(url)
        return handler(url)
    fetch.calls = calls
    return fetch


def _body(obj):
    return json.dumps(obj).encode()


def _std(url, hf_rows=None, civ=None, headers=None):
    h = headers or {}
    if "api/models?author=Comfy-Org" in url:
        return 200, h, _body(load("comfy_org.json"))
    if "api/models?" in url:
        return 200, h, _body(hf_rows if hf_rows is not None else load("hf_new.json"))
    if "mflux" in url:
        return 200, h, _body(load("mflux_releases.json"))
    if url.endswith("/enums"):
        return 200, h, _body(load("civitai_enums.json"))
    if "civitai.com/api/v1/models" in url:
        return 200, h, _body(civ if civ is not None else load("civitai_models.json"))
    return 404, {}, b""


def _run(fetch, since=NOW - 3600, known=frozenset({"SDXL 1.0"}), safe=False, curated=None):
    return radar.run(since, curated or {}, set(known), safe, fetch=fetch)


def test_paging_stops_at_since():
    old = {"id": "a/old-model", "library_name": "diffusers", "tags": [], "createdAt": "2020-01-01T00:00:00.000Z"}
    new = dict(old, id="a/new-model", createdAt="2099-01-01T00:00:00.000Z")
    link = {"link": '<https://huggingface.co/api/models?cursor=2>; rel="next"'}
    fetch = _fake(lambda u: _std(u, hf_rows=[new, old], headers=link))
    _run(fetch)
    assert sum("cursor=2" in u for u in fetch.calls) == 0  # page 1 had an older entry
    fetch = _fake(lambda u: _std(u, hf_rows=[new], headers=link))
    _run(fetch)
    assert sum("cursor=2" in u for u in fetch.calls) >= 1


def test_the_new_list_reads_ten_pages_the_others_five():
    new = {"id": "a/new-model", "library_name": "diffusers", "tags": [], "createdAt": "2099-01-01T00:00:00.000Z"}
    fetch = _fake(lambda u: _std(u, hf_rows=[new], headers={"link": '<%s&cursor=2>; rel="next"' % u}))
    _run(fetch)
    per_list = {}
    for u in fetch.calls:
        if "huggingface.co" in u:
            key = ("comfy" if "Comfy-Org" in u else "trending" if "trendingScore" in u else "gguf" if "filter=gguf" in u
                   else "new")
            per_list[key] = per_list.get(key, 0) + 1
    # every text-to-image upload (LoRAs too) reaches only ~4 days back in 5 pages: the plain new list reads 10
    assert (per_list["new"], per_list["gguf"], per_list["trending"]) == (10, 5, 5)  # the Comfy-Org fixture is older


def test_a_model_in_the_new_and_the_gguf_list_shows_once():
    row = {"id": "a/Flora-GGUF", "library_name": "gguf", "tags": ["gguf"], "createdAt": "2099-01-01T00:00:00.000Z"}
    out = _run(_fake(lambda u: _std(u, hf_rows=[row])))
    assert [e["ref"] for e in out["entries"]].count("a/Flora-GGUF") == 1


def test_rate_limit_stops_with_partial():
    state = {"n": 0}

    def handler(u):
        state["n"] += 1
        return _std(u, headers={"ratelimit": '"api";r=40;t=60'})
    fetch = _fake(handler)
    out = _run(fetch)
    assert out["stopped"] == "rate" and len(fetch.calls) == 1 and out["entries"]


def test_offline_returns_stopped_offline():
    def boom(u):
        raise urllib.error.URLError("no network")
    out = _run(_fake(boom))
    assert out["stopped"] == "offline" and out["entries"] == []


def test_safe_mode_sends_nsfw_false():
    for safe in (True, False):
        fetch = _fake(_std)
        _run(fetch, safe=safe)
        civ = [u for u in fetch.calls if "civitai.com/api/v1/models" in u]
        assert civ and all(("nsfw=false" in u) == safe for u in civ)


def test_enums_only_when_old_or_empty():
    fetch = _fake(_std)
    out = _run(fetch, since=NOW - 3600, known={"SDXL 1.0"})
    assert not any(u.endswith("/enums") for u in fetch.calls) and out["enums"] == ["SDXL 1.0"]
    fetch = _fake(_std)
    out = _run(fetch, since=NOW - 30 * 86400)
    assert any(u.endswith("/enums") for u in fetch.calls)
    assert out["enums"] == load("civitai_enums.json")["BaseModel"]
    fetch = _fake(_std)
    _run(fetch, known=set())
    assert any(u.endswith("/enums") for u in fetch.calls)


def test_first_run_does_not_list_known_civitai_bases():
    # no enums of an earlier run: the freshly fetched /enums list stands in for them
    out = _run(_fake(_std), known=set())
    ids = {e["id"] for e in out["entries"]}
    assert "civitai:base:SDXL 1.0" not in ids
    assert "civitai:base:MiniMax H3 Image" in ids


def test_first_run_does_not_list_sdxl_derived_civitai_bases():
    ids = {e["id"] for e in _run(_fake(_std), known=set())["entries"]}
    assert not ids & {"civitai:base:Illustrious", "civitai:base:NoobAI", "civitai:base:Pony", "civitai:base:Pony V7"}


def test_full_run_entries_classified():
    out = _run(_fake(_std), since=NOW - 30 * 86400, known=set())
    ids = {e["id"] for e in out["entries"]}
    assert "hf:Comfy-Org/Ming-Image" in ids and "hf:Comfy-Org/Ming-3.0-TTS" not in ids
    assert all("stage" in e for e in out["entries"])


def test_cli_prints_one_radar_line(capsys, tmp_path):
    cur = tmp_path / "c.json"
    cur.write_text("[]")
    enums = tmp_path / "e.json"
    enums.write_text('["SDXL 1.0"]')
    assert radar.main([str(NOW - 3600), str(cur), "--safe", "--enums", str(enums)],
                      fetch=_fake(_std)) == 0
    lines = capsys.readouterr().out.strip().splitlines()
    assert len(lines) == 1 and lines[0].startswith("__radar__ ")
    data = json.loads(lines[0][len("__radar__ "):])
    assert set(data) == {"checked_at", "entries", "enums", "stopped"}


def test_html_answer_skips_list_without_crash():
    out = _run(_fake(lambda u: (200, {}, b"<html>") if "huggingface" in u else _std(u)))
    assert out["stopped"] is None and out["entries"]  # mflux/Civitai still delivered


def test_wrong_shape_skips_list():
    out = _run(_fake(lambda u: (200, {}, b'{"a": 1}') if "huggingface" in u else _std(u)))
    assert out["stopped"] is None


def test_incomplete_read_is_offline_with_partial():
    import http.client

    def handler(u):
        if "huggingface" in u:
            raise http.client.IncompleteRead(b"x")
        return _std(u)
    out = _run(_fake(handler))
    assert out["stopped"] == "offline" and out["entries"] == []


def test_429_stops_rate_and_other_status_skips_list():
    assert _run(_fake(lambda u: (429, {}, b"")))["stopped"] == "rate"
    out = _run(_fake(lambda u: (500, {}, b"") if "huggingface" in u else _std(u)))
    assert out["stopped"] is None and out["entries"]


class _Opener:
    def __init__(self, reply):
        self.reply, self.req = reply, None

    def open(self, req, timeout=None):
        self.req, self.timeout = req, timeout
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


class _Resp:
    status = 200
    headers = {"RateLimit": "x"}

    def read(self):
        return b"{}"

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def _patch_opener(monkeypatch, reply):
    op = _Opener(reply)
    monkeypatch.setattr(radar.urllib.request, "build_opener", lambda *a: op)
    return op


def test_default_fetch_refuses_http():
    import pytest
    with pytest.raises(ValueError):
        radar.default_fetch("http://huggingface.co/api/models")


def test_default_fetch_returns_http_error_status(monkeypatch):
    err = urllib.error.HTTPError("https://x.test/", 404, "nf", {"Link": "l"}, io.BytesIO(b"gone"))
    _patch_opener(monkeypatch, err)
    assert radar.default_fetch("https://civitai.com/api/v1/enums") == (404, {"link": "l"}, b"gone")


def test_default_fetch_sends_no_token(monkeypatch):
    """The lists are public: the radar has no token to send (Download-Restpunkte 0.11.6: the unused parameter)."""
    op = _patch_opener(monkeypatch, _Resp())
    assert radar.default_fetch("https://huggingface.co/api/models")[:2] == (200, {"ratelimit": "x"})
    assert op.req.get_header("Authorization") is None and op.timeout == 20
    assert op.req.get_header("User-agent") == "VulKara"


def test_a_redirect_to_another_host_drops_the_token():
    req = urllib.request.Request("https://huggingface.co/api/models/a/b", headers={"Authorization": "Bearer tok"})
    h = net.HttpsOnlyRedirect()
    same = h.redirect_request(req, None, 307, "", {}, "https://huggingface.co/api/models/c/d")
    assert same.get_header("Authorization") == "Bearer tok"
    other = h.redirect_request(req, None, 302, "", {}, "https://cdn.example.test/x")
    assert other.get_header("Authorization") is None
    with pytest.raises(ValueError, match="plain http"):
        h.redirect_request(req, None, 302, "", {}, "http://cdn.example.test/x")


def test_one_redirect_rule_for_previews_radar_and_civitai():
    """Download-Restpunkte 0.11.6: the https-only redirect lives once, in net.py; Civitai's only names its error."""
    import civitai
    assert issubclass(civitai._DropAuthOnRedirect, net.HttpsOnlyRedirect)
    assert "redirect_request" not in vars(civitai._DropAuthOnRedirect) and not hasattr(previews, "_HttpsOnly")
