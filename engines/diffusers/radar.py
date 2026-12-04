# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""Model radar: turns recorded answers of Hugging Face, Civitai and the mflux releases into entries and sorts them
into stages (A/B tested, D not supported, guess, unknown). The classification is pure; run() fetches the lists
(paged, at most MAX_PAGES each, NEW_PAGES for the list of all new uploads) through an injectable fetch."""
import argparse
import datetime
import http.client
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request

import registry

HF_LIBRARIES = {"diffusers", "diffusion-single-file", "gguf", "mlx"}
_RELATED = ("finetune", "quantized")


# Comfy-Org repos for other tasks than image generation: exact pipeline_tag/tags, or whole words in the repo name
_OTHER_TASKS = ("text-to-speech", "text-to-audio", "audio-to-audio", "image-to-video", "text-to-video", "video-to-video",
                "image-to-3d", "text-to-3d", "depth-estimation", "object-detection", "image-segmentation", "mask-generation")
_OTHER_WORDS = ("music", "audio", "tts", "vl", r"\w*3d", "detr", "depth", "marigold", "sam", "segment", "video", "animate",
                "avatar", "upscale", "upscaler", r"\w*vsr", "seedvr", "esrgan")
_OTHER_NAME = re.compile(r"(?<![a-z])(?:%s)(?![a-z])" % "|".join(_OTHER_WORDS))


def _base_tags(tags):
    """[(kind, repo)] of the base_model tags ("base_model:adapter:org/x", "base_model:org/x" has kind "")."""
    out = []
    for t in tags:
        if t.startswith("base_model:"):
            parts = t.split(":", 2)[1:]
            out.append(("", parts[0]) if len(parts) == 1 else (parts[0], parts[1]))
    return out


def normalize_hf(raw, origin):
    """Entry for a Hugging Face repository, or None for noise (adapters/LoRAs, other libraries, Comfy-Org repos
    without a diffusion_models/ folder (at any depth, e.g. split_files/diffusion_models/) or for other tasks than image generation)."""
    repo, tags = raw["id"], raw.get("tags") or []
    bases = _base_tags(tags)
    if any(k == "adapter" for k, _ in bases) or "lora" in tags or re.search(r"(?<![a-z])lora(?![a-z])", repo.lower()):
        return None
    library = raw.get("library_name") or ("gguf" if "gguf" in tags else None)
    files = [s["rfilename"] for s in raw.get("siblings") or []]
    if origin == "comfy-org":
        if not any("diffusion_models" in f.split("/")[:-1] for f in files):
            return None
        if {raw.get("pipeline_tag"), *tags} & set(_OTHER_TASKS) or _OTHER_NAME.search(repo.split("/")[-1].lower()):
            return None
    elif library not in HF_LIBRARIES:
        return None
    related = next((r for k, r in bases if k in _RELATED), None)
    plain = next((r for k, r in bases if k != "adapter"), None)
    card = raw.get("cardData") or {}
    lic = card.get("license") or next((t[8:] for t in tags if t.startswith("license:")), None)
    return {"id": "hf:" + repo, "source": origin, "ref": repo, "title": repo.split("/")[-1],
            "url": "https://huggingface.co/" + repo, "created": raw.get("createdAt"), "license": lic,
            "gated": bool(raw.get("gated")), "base_model": plain, "library": library,
            "class_name": ((raw.get("config") or {}).get("diffusers") or {}).get("_class_name"),
            # a Comfy-Org repo is the base model's repackaging, not a derivative that folds into it
            "derivative_of": None if origin == "comfy-org" else related}


def normalize_civitai(raw_model, known_enums):
    """One entry per base model of a Civitai checkpoint (its newest version's), or None when the app knows the base
    and Civitai's /enums list had it already."""
    version = (raw_model.get("modelVersions") or [{}])[0]
    base = version.get("baseModel")
    if not base or (registry.family_of_base(base)[0] and base in known_enums):
        return None
    return {"id": "civitai:base:" + base, "source": "civitai", "ref": None, "title": base,
            "url": "https://civitai.com/models/%s" % raw_model["id"], "created": version.get("publishedAt"),
            "license": None, "gated": False, "base_model": None, "base_name": base, "class_name": None,
            "library": None, "derivative_of": None, "example": raw_model.get("name")}


def parse_mflux(releases):
    """One entry per line under "### New models" of the releases."""
    out = []
    for rel in releases:
        section = re.split(r"\n### ", (rel.get("body") or "").partition("### New models")[2])[0]
        for line in section.splitlines():
            m = re.match(r"- New model: (.+?)(?: from | with |,|\.? \(|$)|- `[\w-]+` runs ([\w.-]+?)[, ]", line)
            name = m and (m.group(1) or m.group(2))
            if name:
                out.append({"id": "mflux:" + name, "source": "mflux", "ref": None, "title": name,
                            "url": rel.get("html_url"), "created": rel.get("published_at"), "license": None,
                            "gated": False, "base_model": None, "base_name": name, "class_name": None,
                            "library": None, "derivative_of": None})
    return out


def merge(items):
    """Same id once; finetunes and quantizations count as derivatives of their base model, which must be in the list
    (a derivative of a base the run did not see is dropped)."""
    seen = {}
    for it in items:
        seen.setdefault(it["id"], it)
    out = [dict(i, derivatives=0) for i in seen.values() if not i.get("derivative_of")]
    by_ref = {i["ref"]: i for i in out if i.get("ref")}
    for it in seen.values():
        base = by_ref.get(it.get("derivative_of"))
        if base:
            base["derivatives"] += 1
    return out


def _family(item):
    for repo in (item.get("base_model"), item.get("ref")):
        family = registry.family_of_repo(repo)[0]
        if family:
            return family
    family = registry.family_of_base(item.get("base_name"))[0]
    if family or not item.get("class_name"):
        return family
    try:  # the same pipeline class -> arch rule as for an imported folder
        arch, _ = registry.detect_from_model_index({"_class_name": item["class_name"]})
    except registry.UnsupportedModel:
        return None
    return registry.ARCHS[arch]["family"]


def classify(item, curated):
    """The item with its stage: A (curated, tested on 16 GB), B (curated), D (no runtime), guess (family the app has,
    not tested), unknown. Tags alone never give a stage above guess."""
    out = dict(item)
    entry = curated.get(item.get("ref"))
    if entry is not None:
        out["stage"] = "A" if "16 GB" in (entry.get("tested") or "") else "B"
        return out
    family = _family(item)
    if family:
        out["family"] = family
    if family in registry.FOREIGN_FAMILIES:
        out["stage"], out["reason"] = "D", "foreign family"
    elif family in {a["family"] for a in registry.ARCHS.values()}:
        out["stage"] = "guess"
    elif not family and item["source"] in ("comfy-org", "mflux") and not item.get("gated"):
        out["stage"], out["reason"] = "D", "no family of the app"
    else:
        out["stage"] = "unknown"
    return out


MAX_PAGES = 5
NEW_PAGES = 10  # the list of all new text-to-image uploads (see run)
RATE_FLOOR = 50  # stop when fewer requests of the window are left (Hugging Face ratelimit header)
WEEK = 7 * 86400
_HF = "https://huggingface.co/api/models?"
_EXPAND = ["createdAt", "lastModified", "library_name", "pipeline_tag", "tags", "gated", "cardData", "config",
           "gguf", "siblings"]
_CIVITAI = "https://civitai.com/api/v1/"
_MFLUX = "https://api.github.com/repos/filipstrand/mflux/releases?per_page=5"


def default_fetch(url, token=None):
    """(status, headers lower-cased, body) of an https GET; HTTP errors give their status, connection errors raise.
    The token goes only to huggingface.co."""
    import previews
    if urllib.parse.urlparse(url).scheme != "https":
        raise ValueError("Not an https address: %s" % url[:100])
    headers = {"User-Agent": "VulKara"}
    if token and urllib.parse.urlparse(url).hostname == "huggingface.co":
        headers["Authorization"] = "Bearer " + token
    try:
        with urllib.request.build_opener(previews._HttpsOnly).open(
                urllib.request.Request(url, headers=headers), timeout=20) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read()
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()


def _hf_url(query, limit):
    return _HF + urllib.parse.urlencode(query + [("limit", limit)] + [("expand[]", f) for f in _EXPAND])


def _hf_next(data, headers, url):
    m = re.search(r'<([^>]+)>\s*;\s*rel="next"', headers.get("link", ""))
    return m and m.group(1)


def _civitai_next(data, headers, url):
    cursor = (data.get("metadata") or {}).get("nextCursor")
    return cursor and url.split("&cursor=")[0] + "&cursor=" + urllib.parse.quote(str(cursor))


def _civitai_created(model):
    return ((model.get("modelVersions") or [{}])[0]).get("publishedAt")


def _low_rate(headers):
    m = re.search(r"\br=(\d+)", headers.get("ratelimit", ""))
    return bool(m) and int(m.group(1)) < RATE_FLOOR


def _pages(fetch, url, rows_of, next_of, created_of, since_iso, state, max_pages=MAX_PAGES):
    """Rows of a list, page by page until one holds an entry older than since (at most max_pages); sets
    state["stopped"] on rate limit or missing network and keeps what was read."""
    rows = []
    for _ in range(max_pages):
        try:
            status, headers, body = fetch(url, None)
        except (OSError, http.client.HTTPException):
            state["stopped"] = "offline"
            break
        if status == 429:
            state["stopped"] = "rate"
            break
        if status != 200:
            break
        try:
            data = json.loads(body)
            page = rows_of(data)
            if not isinstance(page, list) or not all(isinstance(r, dict) for r in page):
                raise TypeError("not a list of objects")
            next_url = next_of(data, headers, url)
        except (ValueError, AttributeError, TypeError, KeyError):
            break  # an answer of another shape: skip the rest of this list
        rows += page
        if _low_rate(headers):
            state["stopped"] = "rate"
        url = next_url
        if state["stopped"] or not url or any((created_of(r) or "9")[:19] < since_iso for r in page):
            break
    return rows


def _iso(epoch):
    return datetime.datetime.fromtimestamp(epoch, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")


def run(since, curated, known_enums, safe, token=None, fetch=None):
    """One radar run: {"checked_at", "entries" (classified, merged), "enums", "stopped" (None/"rate"/"offline")}.
    known_enums: Civitai base-model names of the last run. The lists are public, so token is never sent (no
    per-repository request exists yet; default_fetch would still keep it to huggingface.co)."""
    fetch = fetch or default_fetch
    since_iso, state, items = _iso(since), {"stopped": None}, []
    enums = sorted(known_enums)

    def get(url, rows_of, next_of, created_of, pages=MAX_PAGES):
        return [] if state["stopped"] else _pages(fetch, url, rows_of, next_of, created_of, since_iso, state, pages)

    def created(r):
        return r.get("createdAt")

    # every text-to-image upload, LoRAs included (~60 a day, 62 % LoRAs on 2026-12-02): 5 pages reached ~4 days back,
    # so the plain new list reads 10; GGUF uploads have few LoRAs, 5 pages of them reached ~7 weeks back
    for origin, query, limit, pages in (
            ("hf", [("pipeline_tag", "text-to-image"), ("sort", "createdAt"), ("direction", "-1")], 50, NEW_PAGES),
            ("hf", [("pipeline_tag", "text-to-image"), ("filter", "gguf"), ("sort", "createdAt"), ("direction", "-1")],
             50, MAX_PAGES),
            ("hf", [("pipeline_tag", "text-to-image"), ("sort", "trendingScore"), ("direction", "-1")], 50, MAX_PAGES),
            ("comfy-org", [("author", "Comfy-Org"), ("sort", "createdAt"), ("direction", "-1")], 30, MAX_PAGES)):
        items += [normalize_hf(raw, origin) for raw in get(_hf_url(query, limit), lambda d: d, _hf_next, created, pages)]
    # one page of 5 releases covers any gap between runs
    items += parse_mflux(get(_MFLUX, lambda d: d, lambda *a: None, lambda r: None))
    if since < time.time() - WEEK or not known_enums:
        current = get(_CIVITAI + "enums", lambda d: [d], lambda *a: None, lambda r: None)
        if current:
            enums = list(current[0].get("BaseModel") or [])
    # the first run has no enums of an earlier one: the list just fetched stands in, or every known base counts as new
    known = set(known_enums) or set(enums)
    civitai = _CIVITAI + "models?types=Checkpoint&sort=Newest&limit=100" + ("&nsfw=false" if safe else "")
    items += [normalize_civitai(raw, known)
              for raw in get(civitai, lambda d: d.get("items") or [], _civitai_next, _civitai_created)]
    return {"checked_at": int(time.time()), "entries": [classify(i, curated) for i in merge([i for i in items if i])],
            "enums": enums, "stopped": state["stopped"]}


def main(argv, fetch=None):
    """radar <since> <curated.json> [--safe] [--enums file]: prints one line "__radar__ <json>"."""
    ap = argparse.ArgumentParser(prog="radar")
    ap.add_argument("since", type=int)
    ap.add_argument("curated")
    ap.add_argument("--safe", action="store_true")
    ap.add_argument("--enums")
    a = ap.parse_args(argv)
    with open(a.curated, encoding="utf-8") as f:
        curated = {e["ref"]: e for e in json.load(f) if e.get("ref")}
    known = set()
    if a.enums:
        try:
            with open(a.enums, encoding="utf-8") as f:
                known = set(json.load(f))
        except (OSError, ValueError):
            pass
    print("__radar__ " + json.dumps(run(a.since, curated, known, a.safe, fetch=fetch), ensure_ascii=False))
    return 0
