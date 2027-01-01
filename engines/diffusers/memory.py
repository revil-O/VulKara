# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""Chooses per-component quantization so a model fits into the machine's RAM.

Apple Silicon has unified memory, so "fits" means: the weights that are resident
at the same time plus activations stay below a share of total RAM. When the text
encoders are "staged" they are only loaded to encode a new prompt and freed before
denoising. The denoiser stays loaded meanwhile (reloading it per prompt would cost far
more time), so during encoding both are resident, just without the activations.
"""
import re

# macOS and the app itself need a reserve; on small Macs it is a fixed amount, on big ones a share
RESERVE_FRACTION = 0.2
MIN_RESERVE_GB = 4.0  # room beside the GPU's share of unified memory
RUNTIME_OVERHEAD_GB = 1.0  # python + torch + app
# SD 1.5 at 1024 px measured 1.9 GB over its weights with fused attention (docs/MEASUREMENTS.md 7n)
ACTIVATIONS_GB = {"sd1": 1.9, "sd2": 4.0, "sdxl": 1.5, "sd3": 2.0, "flux1": 2.5, "flux2": 3.0, "flux3": 2.5, "krea2": 3.0, "ideogram4": 2.5,
                  # sd2: SD 2.1 at 768² peaks at 5.8 GB in every picture (MEASUREMENTS 7cr, Mac mini M4), 2.25 GB above its parts
                  "chroma": 2.5,  # FLUX.1's blocks; the guided and the unguided pass run one after the other
                  # Z-Image at 1024 px (4096 image + up to 512 caption tokens, 3840 wide); with guidance (Base)
                  # both passes run as one batch
                  "z_image": 3.0,
                  "wan": 4.0,  # wan (video): decoding all frames dominates
                  # Qwen-Image at its native 1328 px (6900 image tokens); 2.1 at 1024 px with its text cache
                  # 2.1: 10.5 GB with its transformer in 8 bit in stages (7z), 12.1 GB streamed (7w)
                  "qwen_image": 3.5, "qwen_image21": 2.8,
                  # Fibo 2.0 (ComfyUI, int8): an edit at 1024² runs the picture's tokens beside the new ones, 5.2 GB
                  # over the loaded model (MEASUREMENTS 7ai)
                  "fibo2": 5.0,
                  "ming_image": 3.0}  # Z-Image's value; at 1024² the plan matched within 0.5 GB (MEASUREMENTS 7df)
# families whose denoiser is streamed in 16 bit instead of held in 4 bit: Chroma1-Flash paints coarse noise from a
# 4 bit transformer, Chroma1-HD swapped 4.4 GB loading it; streamed both are clean without swap (MEASUREMENTS 7cr)
NO_Q4_FAMILIES = ("chroma",)
# families made for a smaller picture: whether they fit is judged at their own size, not at 1024²
NATIVE_SIDE = {"sd1": 512, "sd2": 768}
# further denoisers that run next to the main one and get its precision (Ideogram 4 denoises with a
# conditional and an unconditional transformer)
SECOND_DENOISERS = ("unconditional_transformer",)
# share of a streamed denoiser counted as resident while denoising: the rest of the model and the blocks in flight (on
# the GPU up to three, streaming.QUEUED waiting and the one loading, and two read ahead). 15 % holds for models of many
# small blocks (Qwen-Image 2.1, MEASUREMENTS 7w); a FLUX.2 double block is 4.8 % of the model, five of them in flight
# 27 % (klein 9B: 14.3 GB with 15 %, planned 12 GB, 7ac)
STREAM_RESIDENT_SHARE = {"flux2": 0.27}


def stream_resident_share(family):
    return STREAM_RESIDENT_SHARE.get(family, 0.15)

BYTES_PER_PARAM = {"none": 2.0, "q8": 1.05, "q4": 0.6}
QUANT_ORDER = ["none", "q8", "q4"]  # best quality first
# what "auto" may pick for on-the-fly quantization (optimum-quanto): packing 4 bit weights runs
# on the CPU and takes 10+ minutes for an 8B model, so 4 bit comes from GGUF files or MLX instead
AUTO_ORDER = ["none", "q8"]

# components smaller than this stay in 16 bit, quantizing them saves nothing
MIN_QUANT_PARAMS_B = 1.0
# "auto" keeps a 16 bit denoiser only with this much room under the budget: AuraFlow planned 0.5 GB under it on 24 GB
# and macOS read its weights again every step, 78-81 s per step against 46 in 8 bit (MEASUREMENTS 7bb)
FULL_PRECISION_MARGIN_GB = 2.0


def total_ram_gb():
    import psutil
    return psutil.virtual_memory().total / 1024 ** 3


def _reserve_override():
    import os
    try:
        return float(os.environ.get("VK_MEMORY_RESERVE_GB") or 0)
    except ValueError:
        return 0.0


def budget_gb(ram_gb):
    reserve = _reserve_override() or max(MIN_RESERVE_GB, ram_gb * RESERVE_FRACTION)
    return ram_gb - reserve


def ram_needed_gb(peak_gb):
    """Inverse of budget_gb: the smallest RAM whose budget holds peak_gb."""
    if _reserve_override():
        return peak_gb + _reserve_override()
    return max(peak_gb + MIN_RESERVE_GB, peak_gb / (1 - RESERVE_FRACTION))


def _scale(side_or_pixels):
    return max(0.25, side_or_pixels / (1024 * 1024))


def activations_at(plan, width, height):
    """(the activations a plan counts, those at a picture size): they grow and shrink with the pixels, not below a
    quarter of 1024²'s; a plan's are for its activations_side (1024 in older plans)."""
    act = plan.get("activations_gb", 2.5)
    side = plan.get("activations_side", 1024)
    return act, act / _scale(side * side) * _scale(width * height)


# what a ControlNet's activations add while denoising, as a share of the model's: 0.3 measured on SDXL's Union at 1024²
# (0.7 of 2.5 GB, MEASUREMENTS 7as), 0.5 kept as the margin
CONTROLNET_ACTIVATIONS = 0.5


def peak_at(plan, width, height, extra_gb=0.0, resident_gb=0.0):
    """A plan's peak for a picture size; a staged plan's encoding peak (encode_peak_gb where the plan reports it as
    measured) does not change with the size. extra_gb: what the job adds while denoising (further pictures an edit
    takes along); resident_gb: what stays loaded through the whole job, the encoding included (a ControlNet)."""
    act, at = activations_at(plan, width, height)
    denoise = plan["denoise_peak_gb"] - act + at + extra_gb + resident_gb
    encoding = plan.get("encode_peak_gb") or (plan["est_peak_gb"] if plan["est_peak_gb"] > plan["denoise_peak_gb"] else 0)
    return max(encoding + resident_gb if encoding else 0, denoise)


def free_gb(held_gb=0.0):
    """What a job can use now: what macOS has available, plus what the engine itself already holds (held_gb)."""
    import psutil
    return psutil.virtual_memory().available / 1024 ** 3 + held_gb


# a shortage of free memory the note leaves out (the noise of the free figure, ±2 GB with the file cache) and the
# largest one that left the picture as fast: macOS moved idle programs to the swap up to 9.6 GB short, at 11.1 GB short a
# picture took 14 times as long (MEASUREMENTS 7az, 7am)
SHORT_NOISE_GB = 2.0
SHORT_IDLE_GB = 10.0
# on a Mac with 16 GB or less what the others hold is largely macOS itself and cannot move: the Mac mini M4 swapped the
# engine at 6.3 GB short (7ba) and was fine at 1.6 GB (7af)
SHORT_IDLE_SMALL_GB = 4.0
SMALL_MAC_GB = 16


def short_of(need_gb, held_gb, total_gb=None):
    """None when a job's planned peak fits into the memory free now (or misses it by the noise), else a note for the
    job: other programs (or another engine) hold what is missing; a small shortage moves idle programs to the swap, a
    large one the picture itself."""
    free = free_gb(held_gb)
    short = need_gb - free
    if short <= SHORT_NOISE_GB:
        return None
    total = total_gb or total_ram_gb()
    head = "Only %.1f GB of memory free for the planned %.1f GB (other programs or engines hold %.1f GB): " % (free, need_gb, total - free)
    if short <= (SHORT_IDLE_SMALL_GB if total <= SMALL_MAC_GB else SHORT_IDLE_GB):
        return head + "macOS moves other programs to the swap, the picture is usually as fast"
    return head + "this picture may take many times longer, close other programs or wait for the other engine's job"


# a 16 GB Mac holds the Ming-Image text encoder only through the swap; the registry flag text_may_swap tells it
TEXT_SWAP_NOTE = "This Mac has less memory than the text encoder needs: reading the prompt may use the swap and take longer, the picture itself runs as usual"


def job_notes(manifest, short):
    """The notes a job starts with: the memory shortage (if any) and the text encoder's swap."""
    return ([short] if short else []) + ([TEXT_SWAP_NOTE] if (manifest.get("plan") or {}).get("text_may_swap") else [])

# this much read back from the swap per step means other programs fight the job for memory: beside a running VM a FLUX
# step took 81.6 instead of 47.4 s and read 59 GB back for two steps (MEASUREMENTS 7ct); a quiet Mac reads none
SWAP_IN_PER_STEP_GB = 1.0


def swapped_in_gb():
    """Everything macOS has read back from the swap since it started (vm_stat "Swapins"), None where unknown.
    psutil's swap figure counts every page-in, also of mapped model files, so it can not tell this."""
    import subprocess
    try:
        out = subprocess.run(["vm_stat"], capture_output=True, text=True, timeout=2).stdout
        page = int(re.search(r"page size of (\d+) bytes", out).group(1))
        return int(re.search(r"Swapins:\s+(\d+)", out).group(1)) * page / 1024 ** 3
    except (OSError, subprocess.SubprocessError, AttributeError, ValueError):
        return None


class SwapWatch:
    """A note once per job when macOS reads more than SWAP_IN_PER_STEP_GB per step back from the swap. too_big: the
    job's own plan does not fit the memory budget (or streams), so it swaps by itself; other programs are then not
    the cause and the note says what helps instead. converted: the job's model was converted once just before (its
    child process moved the engine's memory to the swap), so the next pictures do not swap."""

    def __init__(self, read=swapped_in_gb, too_big=False, converted=False):
        self.read = read
        self.too_big = too_big
        self.converted = converted
        self.start = read()
        self.noted = False

    def check(self, steps_done):
        if self.noted or self.start is None or steps_done < 2:  # the first step also warms the GPU up
            return None
        now = self.read()
        if now is None or (now - self.start) / steps_done < SWAP_IN_PER_STEP_GB:
            return None
        self.noted = True
        if self.converted:
            return ("macOS read %.0f GB back from the swap during %d steps: the one-time conversion of this model moved "
                    "memory to the swap; the next pictures are faster" % (now - self.start, steps_done))
        if self.too_big:
            return ("macOS read %.0f GB back from the swap during %d steps: this job needs more memory than the Mac "
                    "has free; a smaller size or 8 or 4 bit makes it faster" % (now - self.start, steps_done))
        return ("macOS read %.0f GB back from the swap during %d steps: other programs (a running virtual machine, "
                "for example) hold the memory this job needs; closing them makes the picture several times faster"
                % (now - self.start, steps_done))


def _is_text_encoder(name):
    return name.startswith("text_encoder")


def _gb(params_b, quant):
    return params_b * BYTES_PER_PARAM[quant]


# the families whose prompt the Diffusers engine can encode in a stage of its own (engine.py _encode); any other one
# planned as staged failed with "Staged encoding is not supported" on a small memory budget (SDXL)
STAGED_FAMILIES = {"flux1", "chroma", "sd3", "flux2", "z_image", "qwen_image", "qwen_image21", "auraflow"}


def plan(components, denoiser, family, ram_gb, quant="auto", denoiser_fixed_gb=None, allow_staging=None,
         activations_gb=None, text_quant_opts=None, staging_frees_denoiser=False,
         full_precision_margin_gb=FULL_PRECISION_MARGIN_GB, denoiser_q4=False, encode_extra_gb=0.0, encode_load_gb=0.0,
         encode_alone=False):
    """
    components:  {component_name: params_in_billion}
    denoiser:    name of the denoiser component ("unet" / "transformer")
    denoiser_fixed_gb: size of a pre-quantized denoiser (GGUF), its quant is not ours to choose
    quant:       "auto" or a forced level for all quantizable components
    activations_gb: activations at another resolution than 1024² (default: the family's value)
    text_quant_opts: what "auto" may pick for big text encoders (default AUTO_ORDER; SSD streaming's last resort
                     also allows 4 bit)
    staging_frees_denoiser: staged, the prompt is encoded while the denoiser is not loaded (FLUX 3 on MLX), so the
                     text encoder and the denoiser are never in memory together
    full_precision_margin_gb: room "auto" leaves under the budget before it keeps the denoiser in 16 bit (0 for a
                     streamed denoiser, whose blocks are read from the SSD anyway)
    denoiser_q4:     "auto" may also take a 4 bit denoiser (fitting_plan's last step before SSD streaming)
    encode_extra_gb: what a model measurably takes above its plan while a new prompt is encoded in stages
    encode_load_gb:  the same, but only reported (encode_peak_gb, tight), not chosen by: counting it would force a
                     4 bit text encoder (Qwen-Image 2.1 on 16 and 24 GB, decision 2026-12-06)
    encode_alone:    staged, the text encoder is the only model loaded while encoding (VAEs etc. load after it is freed)

    Returns a dict with quant per component, staged flag, peak estimate, fit and min RAM.
    """
    if allow_staging is None:  # ComfyUI and MLX say it themselves
        allow_staging = family in STAGED_FAMILIES
    budget = budget_gb(ram_gb)
    side = NATIVE_SIDE.get(family, 1024) if activations_gb is None else 1024
    act = ACTIVATIONS_GB.get(family, 2.5) * _scale(side * side) if activations_gb is None else activations_gb
    extra = RUNTIME_OVERHEAD_GB + act

    big_te = [n for n, p in components.items() if _is_text_encoder(n) and p >= MIN_QUANT_PARAMS_B]
    seconds = [n for n in components if n in SECOND_DENOISERS and n != denoiser]
    small = {n: p for n, p in components.items() if n != denoiser and n not in big_te and n not in seconds}
    small_te_gb = sum(_gb(p, "none") for n, p in small.items() if _is_text_encoder(n))
    other_gb = sum(_gb(p, "none") for n, p in small.items() if not _is_text_encoder(n))  # vae etc.

    if denoiser_fixed_gb is not None:
        denoiser_opts = ["gguf"]
    elif quant == "auto":
        denoiser_opts = AUTO_ORDER + (["q4"] if denoiser_q4 else [])
    else:
        denoiser_opts = [quant]
    te_opts = (text_quant_opts or AUTO_ORDER) if quant == "auto" else [quant]

    def seconds_gb(dq):
        return sum(_gb(components[n], "q8" if dq == "gguf" else dq) for n in seconds)

    def denoiser_gb(dq):
        main = denoiser_fixed_gb if dq == "gguf" else _gb(components[denoiser], dq)
        return main + seconds_gb(dq)

    def denoise_peak(dq, tq, staged):
        den_gb = denoiser_gb(dq)
        te_gb = 0 if staged else small_te_gb + sum(_gb(components[n], tq) for n in big_te)
        return te_gb + den_gb + other_gb + extra

    def encoding_peak(dq, tq):
        te_gb = small_te_gb + sum(_gb(components[n], tq) for n in big_te)
        # freeing the denoiser leaves a second one (Ideogram 4's unconditional transformer) loaded
        held = seconds_gb(dq) if staging_frees_denoiser else denoiser_gb(dq)
        return te_gb + held + (0 if encode_alone else other_gb) + RUNTIME_OVERHEAD_GB + encode_extra_gb

    def evaluate(dq, tq, staged):
        if staged:
            return max(encoding_peak(dq, tq), denoise_peak(dq, tq, staged))
        return denoise_peak(dq, tq, staged)

    candidates = []
    # the denoiser's precision matters most for image quality; an 8 bit text encoder is
    # nearly lossless, staging costs a few seconds per new prompt, 4 bit text encoders hurt most
    for di, dq in enumerate(denoiser_opts):
        for ti, tq in enumerate(te_opts if big_te else ["none"]):
            for staged in ((False, True) if allow_staging else (False,)):
                candidates.append((di, ti, staged, dq, tq))
    te_cost = {"none": 0, "q8": 1, "q4": 3}
    candidates.sort(key=lambda c: c[0] * 10 + te_cost[c[4]] + (2 if c[2] else 0))

    best = None
    for _, _, staged, dq, tq in candidates:
        peak = evaluate(dq, tq, staged)
        room = full_precision_margin_gb if quant == "auto" and dq == "none" else 0.0
        if peak <= budget - room:
            best = (dq, tq, staged, peak)
            break

    smallest_c = min(candidates, key=lambda c: evaluate(c[3], c[4], c[2]))
    smallest = evaluate(smallest_c[3], smallest_c[4], smallest_c[2])
    min_ram_gb = int(ram_needed_gb(smallest) + 0.999)

    if best is None:
        dq, tq, staged = denoiser_opts[-1], (te_opts[-1] if big_te else "none"), smallest_c[2]
        fits, peak = False, smallest
    else:
        dq, tq, staged, peak = best
        fits = True

    quant_map = {denoiser: dq}
    for n in seconds:
        quant_map[n] = dq
    for n in big_te:
        quant_map[n] = tq
    staged = staged and bool(big_te or small_te_gb)
    reported = {}
    if encode_load_gb and staged:
        # the encoding phase as measured: above the budget the model is tight on this Mac (the UI says so)
        encoding = encoding_peak(dq, tq) + encode_load_gb
        reported = {"encode_peak_gb": round(encoding, 1), "tight": encoding > budget}
    return {
        "fits": fits,
        "quant": quant_map,
        "staged_text_encoder": staged,
        "est_peak_gb": round(peak, 1),
        # while denoising (what an extra model such as a ControlNet adds to)
        "denoise_peak_gb": round(denoise_peak(dq, tq, staged), 1),
        # text encoders as planned (resident unless staged)
        "text_gb": round(small_te_gb + sum(_gb(components[n], tq) for n in big_te), 1),
        "activations_gb": act,
        "activations_side": side,
        "budget_gb": round(budget, 1),
        "min_ram_gb": min_ram_gb,
        "ram_gb": round(ram_gb, 1),
        **reported,
    }


# shortcut: one measurement (SD 3.5 Large, 16 GB: 0.4 GB left, 5 GB swap at each load); measure 24 GB to place it better
STREAM_FIRST_HEADROOM_GB = 1.0


def stream_first(spec, plan, denoiser, quant="auto"):
    """Whether a model the plan would hold with a shrunk denoiser, close to the budget, is streamed in 16 bit instead
    (its arch says so)."""
    return bool(spec.get("stream_before_quant")) and quant == "auto" \
        and (plan.get("quant") or {}).get(denoiser) not in (None, "none") \
        and plan.get("budget_gb", 0) - plan.get("est_peak_gb", 0) < STREAM_FIRST_HEADROOM_GB


def fitting_plan(components, denoiser, family, ram_gb, quant="auto", denoiser_fixed_gb=None, activations_gb=None,
                 encode_extra_gb=0.0, encode_load_gb=0.0):
    """The plan without SSD streaming: plan(), and where that does not fit, a big text encoder may go to 4 bit, then
    the denoiser may make room while a new prompt is encoded ("releases_denoiser": it is loaded again afterwards, a
    prompt from the prompt cache needs neither). Streaming the denoiser is the engine's last resort."""
    p = plan(components, denoiser, family, ram_gb, quant=quant, denoiser_fixed_gb=denoiser_fixed_gb,
             activations_gb=activations_gb, encode_extra_gb=encode_extra_gb, encode_load_gb=encode_load_gb)
    if p["fits"]:
        return p
    for frees in (False, True):
        q = plan(components, denoiser, family, ram_gb, quant=quant, denoiser_fixed_gb=denoiser_fixed_gb,
                 activations_gb=activations_gb, text_quant_opts=QUANT_ORDER, staging_frees_denoiser=frees,
                 encode_extra_gb=encode_extra_gb, encode_load_gb=encode_load_gb)
        if q["fits"]:
            q["releases_denoiser"] = frees and q["staged_text_encoder"]
            return q
    if quant == "auto" and denoiser_fixed_gb is None and family not in NO_Q4_FAMILIES:
        # a 4 bit denoiser kept in memory before streaming 16 bit from the SSD: streamed, FLUX.1 dev and FLUX.2 [klein]
        # 9B read 16-28 GB per step on a 16 GB Mac mini and took the SSD's time (MEASUREMENTS 7be); quantized once in
        # a process of its own (quantize_once.py) and cached
        # the text encoder in 8 bit if any way allows (a 4 bit one hurts most), the denoiser making room if needed
        for te_opts, frees in ((None, False), (None, True), (QUANT_ORDER, False), (QUANT_ORDER, True)):
            q = plan(components, denoiser, family, ram_gb, quant=quant, activations_gb=activations_gb,
                     text_quant_opts=te_opts, staging_frees_denoiser=frees, denoiser_q4=True,
                     encode_extra_gb=encode_extra_gb, encode_load_gb=encode_load_gb)
            if q["fits"]:
                q["releases_denoiser"] = frees and q["staged_text_encoder"]
                return q
    return p
