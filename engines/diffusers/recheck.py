# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""Installed LoRAs and models checked again with the current detection (registry.lora_identity, model_variant,
is_chroma): a LoRA filed under the wrong family (a kohya FLUX.1 LoRA taken for SDXL, a Qwen-Image 2.1 LoRA for
Qwen-Image …), a missing sub-base (FLUX.2 [klein] 4B / 9B), a Chroma checkpoint filed as FLUX.1 [schnell] or marked
as not runnable before Chroma was supported (it becomes a Chroma model; its base takes FLUX.1's T5 and VAE over), a
Ming-Image file imported as Z-Image (it becomes a Ming-Image model; the app moves its Z-Image base to the trash), the
label of a LoRA whose family became runnable (Z-Image) that still says no model can use it, a maker's advice kept as
the negative prompt (Juggernaut XL), a plan without the measured encoding peak (Qwen-Image 2.1: tight on 16 GB).

    python main.py recheck_loras            prints what would change (one JSON line each)
    python main.py recheck_loras --apply    changes it; each changed manifest is kept as <manifest>.bak

The app runs it once with --apply (src/main/migrate.ts). Works offline: the hint is the source's base model
the manifest already holds (Civitai), nothing is looked up.
"""
import argparse
import json
import os
import shutil
import sys

import maker_settings
import paths
import registry

LORA_MANIFEST = "lora.json"
MODEL_MANIFEST = "model.json"


def _read(path):
    try:
        with open(path) as f:
            data = json.load(f)
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def _hint(lm):
    """What the LoRA's source said it is for, as the manifest kept it (Civitai's base model)."""
    import civitai
    base = (lm.get("source") or {}).get("base_model") or (lm.get("civitai") or {}).get("base_model")
    return civitai.lora_hint(base) if base else None


def _is_model(path):
    try:
        registry.detect_from_single_file(registry.read_safetensors_header(path), path)
        return True
    except (registry.UnsupportedModel, OSError, ValueError):
        return False


def lora_changes(folder, lm):
    """{field: (old, new)} for a LoRA, or {"error": text} when its file can not be read or placed."""
    file = os.path.normpath(os.path.join(folder, lm.get("file") or "lora.safetensors"))
    if os.path.dirname(file) != os.path.normpath(folder):
        return {"error": "names a file outside its folder"}
    try:
        info = registry.inspect_lora(file, _hint(lm) or False)
    except (registry.UnsupportedModel, OSError, ValueError) as e:
        # a whole model filed as a LoRA before is_lora counted the majority (GhostMix v2): the app moves it to the trash,
        # but only when the file is recognised as a model; anything else stays and is only reported
        return {"error": str(e), "not_lora": True} if str(e) == registry.NOT_A_LORA and _is_model(file) \
            else {"error": str(e)}
    out = {}
    if lm.get("family") != info["family"]:
        out["family"] = (lm.get("family"), info["family"])
    if (lm.get("variant") or None) != (info.get("variant") or None) and (info.get("variant") or "family" in out):
        out["variant"] = (lm.get("variant"), info.get("variant"))
    label = lm.get("label")
    if isinstance(label, str) and label.endswith(registry.NO_RUNTIME_LABEL) and info["family"] not in registry.FOREIGN_FAMILIES:
        out["label"] = (label, label[:-len(registry.NO_RUNTIME_LABEL)])  # its family runs now (Z-Image)
    return out


def _single_file_shapes(path):
    if path.lower().endswith(".gguf"):
        with open(path, "rb") as f:
            data = f.read(64 * 1024 * 1024)
        try:
            return registry.parse_gguf_header(data)
        except registry.IncompleteHeader:
            return registry.read_gguf_header(path)
    return registry.read_safetensors_header(path)


def _is_chroma_file(folder, m):
    """Whether the file is a Chroma checkpoint; None when it can not be read (a cut-off download): checked again later."""
    path = os.path.join(folder, m["file"])
    try:
        if os.path.isfile(path) and os.path.getsize(path) < 8:
            return None  # empty or just-started download: no header yet
        return os.path.isfile(path) and registry.is_chroma(_single_file_shapes(path))
    except registry.UnsupportedModel:
        return False  # read, but no model the detection knows: the same at every start, no retry
    except (OSError, ValueError):
        return None


def chroma_manifest(folder, m, ram_gb=None):
    """The manifest fields of a Chroma checkpoint that was imported as FLUX.1 (or marked as not runnable before Chroma
    was supported), as an import of it would write them: arch, defaults (the file's name tells Flash), parts (T5
    only: FLUX.1's CLIP encoder is not used), memory plan."""
    import importer
    spec = registry.ARCHS["chroma"]
    src = m.get("source") or {}
    names = " ".join(str(x) for x in (src.get("file"), src.get("ref"), m.get("name")) if x)
    comps = dict(m.get("components") or {})
    # FLUX.1's T5 (text_encoder_2) is Chroma's text_encoder
    comps = {"text_encoder": comps.get("text_encoder_2") or spec["fallback_params"]["text_encoder"],
             "transformer": comps.get("transformer") or spec["fallback_params"]["transformer"],
             "vae": comps.get("vae") or spec["fallback_params"]["vae"]}
    gguf = str(m.get("file") or "").lower().endswith(".gguf")
    info = {"arch": "chroma", "components": comps, "denoiser": spec["denoiser"], "layout": m.get("layout"),
            "denoiser_fixed_gb": os.path.getsize(os.path.join(folder, m["file"])) / 1024 ** 3 if gguf else None}
    plan = importer.make_plan(info, m.get("quant_request") or "auto", ram_gb)
    return {"arch": "chroma", "family": "chroma", "label": spec["label"], "unsupported": None,
            "base_repo": importer._base_repo("chroma", comps["transformer"], names),
            "components": comps, "plan": plan, "min_ram_gb": plan["min_ram_gb"],
            "defaults": {**spec["defaults"], **registry.chroma_overrides(names)},
            "resolutions": spec["resolutions"], "negative_prompt": spec["negative_prompt"],
            "img2img": True, "inpaint": True, "inpaint_only": False, "runtime": "diffusers", "kind": "image"}


def _ming_file(folder, m):
    """Whether the file of a model imported as Z-Image is Ming-Image (Z-Image's DiT without the pad tokens, imported
    before Ming-Image was known); None when the file can not be read (a drive not connected, a cut-off download)."""
    try:
        path = os.path.join(folder, m["file"])
        return registry.detect_from_single_file(_single_file_shapes(path), path)[0] == "ming_image"
    except registry.UnsupportedModel:
        return False  # read, but no model the detection knows: the same at every start, no retry
    except (OSError, ValueError):
        return None


def ming_manifest(folder, m, ram_gb=None):
    """The manifest fields of a Ming-Image file once imported as Z-Image, as an import of it would write them: ComfyUI
    runs it, the Z-Image base goes (its text encoder and VAE are downloaded when it is first used,
    importer.ensure_comfy_base), memory plan."""
    import importer
    spec = registry.ARCHS["ming_image"]
    comps = dict(spec["fallback_params"])
    # the file counts by its size in 16 bit equivalents: GGUF and int8 as the import counts them, bf16 as its parameters
    # (an FP8 file was converted to GGUF on the Z-Image import)
    comps[spec["denoiser"]] = os.path.getsize(os.path.join(folder, m["file"])) / 2e9
    plan = importer.make_plan({"arch": "ming_image", "components": comps, "denoiser": spec["denoiser"],
                               "layout": "comfy_files"}, m.get("quant_request") or "auto", ram_gb)
    side = {"width": plan["default_side"], "height": plan["default_side"]} if plan.get("default_side") else {}
    return {"arch": "ming_image", "family": spec["family"], "label": spec["label"], "unsupported": None,
            "layout": "comfy_files", "runtime": "comfyui", "files": {"diffusion_model": m["file"]},
            "base_repo": spec["base_repo"], "base_dir": None, "denoiser": spec["denoiser"], "components": comps,
            "plan": plan, "min_ram_gb": plan["min_ram_gb"], "defaults": {**spec["defaults"], **side},
            "resolutions": spec["resolutions"], "negative_prompt": spec["negative_prompt"], "img2img": spec["img2img"],
            "inpaint": False, "inpaint_only": False, "user_loras": False, "sub_base": None, "kind": "image"}


def _own_base(folder, m):
    """The Z-Image base folder of a model re-sorted to Ming-Image, for the trash: only when it lies inside the model's
    own folder (links resolved), never a shared folder or one outside it."""
    import importer
    base = os.path.normpath(str(importer._base_folder(folder, m)))
    real, own = os.path.realpath(base), os.path.realpath(folder)
    return base if os.path.isdir(real) and real.startswith(own + os.sep) else None


def _advice_negative(m):
    """A negative prompt read before maker_settings knew advice from a prompt (Juggernaut XL's "Start with no
    negative, …"): out of the maker's settings, and out of the defaults while it is still the maker's."""
    maker = m.get("maker") or {}
    neg = maker.get("negative_prompt")
    if not isinstance(neg, str) or not maker_settings.is_advice(neg):
        return {}
    out = {"maker": (maker, {k: v for k, v in maker.items() if k != "negative_prompt"})}
    defaults = m.get("defaults") or {}
    if defaults.get("negative_prompt") == neg:
        out["defaults"] = (defaults, {k: v for k, v in defaults.items() if k != "negative_prompt"})
    return out


def model_changes(folder, m, ram_gb=None):
    """{field: (old, new)} for a model, or {"error": text, "retry": True} when its file can not be read yet."""
    out = _advice_negative(m)
    arch = m.get("arch")
    single = m.get("layout") == "single_denoiser" and m.get("file")
    # a Chroma checkpoint imported as FLUX.1, or marked as not runnable when Chroma was not supported yet; a Ming-Image
    # file imported as Z-Image
    chroma_read = _is_chroma_file(folder, m) if single and arch in ("flux1_schnell", "flux1_dev") else False
    chroma = bool(chroma_read or (single and arch == "chroma" and m.get("unsupported")))
    ming = bool(single and arch == "z_image") and _ming_file(folder, m)  # None: only a file that can not be read
    if chroma_read is None or ming is None:
        # left alone (never changed because of a read error), but the check is not done: tried again at the next start
        return {"error": "file can not be read, checked again at the next start", "retry": True}
    if chroma or ming:
        new_fields = chroma_manifest(folder, m, ram_gb) if chroma else ming_manifest(folder, m, ram_gb)
        for field, new in new_fields.items():
            if m.get(field) != new and not (new is None and field not in m):
                out[field] = (m.get(field), new)
        old_ram = (m.get("plan") or {}).get("ram_gb")
        if "plan" in out and not m.get("imported_on") and isinstance(old_ram, (int, float)):
            # the new plan is for this Mac; the Mac it was imported on stays known (src/main/foreign_mac.ts)
            out["imported_on"] = (None, {"ram_gb": int(old_ram + 0.5)})
        return out
    if arch in registry.ARCHS:
        variant = registry.model_variant(dict(m, variant=None, sub_base=None))
        if variant and m.get("sub_base") != variant:
            out["sub_base"] = (m.get("sub_base"), variant)
        # a sub-base written into "variant" (the file variant diffusers loads) goes back to what was there before
        if m.get("variant") in registry.SUB_BASES:
            out["variant"] = (m["variant"], _original_file_variant(folder))
        # an architecture that learned to repaint masks (FLUX.2 [klein] with its inpainting pipeline)
        if registry.ARCHS[arch].get("inpaint_pipeline") and m.get("inpaint") is False:
            out["inpaint"] = (False, True)
        if registry.ARCHS[arch].get("user_loras") is False and m.get("user_loras") is not False:
            out["user_loras"] = (m.get("user_loras"), False)
        out.update(_encode_peak_plan(m))
    return out


def _encode_peak_plan(m):
    """A model planned before its measured encoding peak was reported (Qwen-Image 2.1, MEASUREMENTS 7do): the plan made
    again for the Mac it was made for, so the app can say it is tight there; the choice of the plan stays the same."""
    plan = m.get("plan") or {}
    spec = registry.ARCHS[m["arch"]]
    if not spec.get("encode_load_gb") or "encode_peak_gb" in plan or not plan.get("staged_text_encoder") \
            or plan.get("streamed") or m.get("file_format") == "gguf" or not isinstance(plan.get("ram_gb"), (int, float)):
        return {}
    import importer
    new = importer.make_plan({"arch": m["arch"], "components": m.get("components") or spec["fallback_params"],
                              "denoiser": m.get("denoiser") or spec["denoiser"], "layout": m.get("layout")},
                             m.get("quant_request") or "auto", plan["ram_gb"])
    if "encode_peak_gb" not in new or new.get("quant") != plan.get("quant"):
        return {}  # only the reported fields are added; a plan that would now choose differently is left as it was
    return {"plan": (plan, {**plan, "encode_peak_gb": new["encode_peak_gb"], "tight": new["tight"]})}


def _original_file_variant(folder):
    """The file variant of a model before a recheck wrote a sub-base over it: from its first backup, else none."""
    try:
        with open(os.path.join(folder, MODEL_MANIFEST + ".bak")) as f:
            return registry.file_variant(json.load(f))
    except (OSError, ValueError):
        return None


def _apply(path, data, changes):
    backup = path + ".bak"
    if not os.path.exists(backup):  # the first backup is the original
        shutil.copy2(path, backup)
    for field, (_, new) in changes.items():
        if new is None:
            data.pop(field, None)
        else:
            data[field] = new
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, indent=1)
    os.replace(tmp, path)


def _chroma_base(folder, data, apply):
    """What happens to the base parts of a model that becomes Chroma (importer.chroma_base_from_flux1): FLUX.1's T5
    and VAE are taken over without a download; parts that are missing are downloaded when it is first used."""
    import importer
    base = importer._base_folder(folder, data)
    try:
        cls = importer._load_json(base / "model_index.json").get("_class_name")
    except (OSError, ValueError):
        cls = None
    if cls == "ChromaPipeline":
        return None
    src = data.get("source") or {}
    flash = registry.is_chroma_flash(" ".join(str(x) for x in (src.get("file"), src.get("ref"), data.get("name")) if x))
    if apply and importer.chroma_base_from_flux1(base, flash=flash):
        return "FLUX.1's T5 text encoder and VAE taken over (FLUX.1's CLIP parts kept in %s)" % importer.FLUX1_LEFTOVERS
    if not apply and cls == "FluxPipeline" and (base / "text_encoder_2").is_dir():
        return "FLUX.1's T5 text encoder and VAE would be taken over (no download)"
    return "missing parts are downloaded from %s when it is first used" % importer._base_repo(
        "chroma", None, " ".join(str(x) for x in (src.get("file"), data.get("name")) if x))


def recheck(models_dir, loras_dir, apply=False, ram_gb=None):
    """[{"type", "folder", "name", "changes": {field: [old, new]}} or {…, "error"}] for every manifest that
    would change (or could not be checked); with apply=True the changes are written. ram_gb: the memory the plans
    of changed models are made for (default: this Mac's)."""
    report = []
    for kind, root, manifest, check in (("lora", loras_dir, LORA_MANIFEST, lora_changes),
                                        ("model", models_dir, MODEL_MANIFEST,
                                         lambda folder, m: model_changes(folder, m, ram_gb))):
        if not root or not os.path.isdir(root):
            continue
        for entry in sorted(os.listdir(root)):
            folder = os.path.join(root, entry)
            path = os.path.join(folder, manifest)
            if entry.startswith(".") or not os.path.isfile(path):
                continue
            data = _read(path)
            if data is None:
                continue
            try:
                changes = check(folder, data)
            except OSError as e:  # e.g. the drive goes away during the check: tried again at the next start
                changes = {"error": "could not be checked: %s" % e, "retry": True}
            except Exception as e:  # a broken header (KeyError, struct.error ...) must not stop the check of the others
                # no "retry": the file is broken, waiting does not help
                changes = {"error": "could not be checked: %s: %s" % (type(e).__name__, e)}
            if not changes:
                continue
            item = {"type": kind, "folder": folder, "name": data.get("name") or entry}
            if "error" in changes:
                item.update(changes)
            else:
                item["changes"] = {k: list(v) for k, v in changes.items()}
                if kind == "model" and (changes.get("arch", (None, None))[1] == "chroma" or "unsupported" in changes):
                    try:
                        base = _chroma_base(folder, data, apply)  # before the manifest: it names Chroma's parts
                    except OSError as e:
                        base = "not changed (%s): missing parts are downloaded when it is first used" % e
                    if base:
                        item["base"] = base
                if kind == "model" and changes.get("arch", (None, None))[1] == "ming_image":
                    trash = _own_base(folder, data)  # before the manifest: it names the old base
                    if trash:
                        item["trash"] = trash  # the app moves it to the trash (src/main/migrate.ts)
                if apply:
                    _apply(path, data, changes)
            report.append(item)
    return report


def _volume_missing(path):
    parts = os.path.abspath(path).split(os.sep)
    return len(parts) > 2 and parts[1] == "Volumes" and not os.path.isdir(os.sep.join(parts[:3]))


def main(argv):
    p = argparse.ArgumentParser(prog="recheck_loras")
    p.add_argument("--apply", action="store_true", help="write the changes (each manifest kept as .bak)")
    p.add_argument("--models", default=None, help="models folder (default: the app's)")
    p.add_argument("--loras", default=None, help="LoRA folder (default: the app's)")
    a = p.parse_args(argv)
    models = a.models or str(paths.models_dir())
    loras = a.loras or str(paths.loras_dir())
    # a folder on a drive that is not connected: try again at the next start (the app writes its flag only after exit 0)
    unplugged = [d for d in (models, loras) if not os.path.isdir(d) and _volume_missing(d)]
    if unplugged:
        print("not connected: %s" % ", ".join(unplugged), file=sys.stderr)
        return 3
    report = recheck(models, loras, apply=a.apply)
    for item in report:
        print(json.dumps(item, ensure_ascii=False))
    changed = sum(1 for i in report if "changes" in i)
    print("%s %d manifest(s), %d could not be checked" % ("changed" if a.apply else "would change", changed,
                                                         len(report) - changed), file=sys.stderr)
    return 0
