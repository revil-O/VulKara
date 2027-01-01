# Measurements

Every benchmark and measurement made while developing VulKara, with its setup, so that a question that was answered
once is not measured again. New measurements go here too (date, machine, what was measured, the numbers, what was
concluded). The developer guide points here from its guardrails.

**Machines.** *M2*: MacBook Pro (13-inch, M2, 2022), 24 GB unified memory, 10 GPU cores, macOS 27, internal SSD plus
a 2 TB Crucial USB SSD (exFAT) holding the models and the streaming caches. *M4*: Mac mini (2024), Apple M4, 16 GB
(the user's second Mac; results there are the user's live reports). A *16 GB simulation* on the M2 means
Settings → *Memory kept free for other apps* = 12 GB (`VK_MEMORY_RESERVE_GB=12`), which gives the 12 GB budget of a
16 GB Mac.

## 1. SSD read speed (2026-10-09, M2)

Reading 24 whole stream-cache blocks of FLUX.1 [dev] (`scratchpad io_bench.py`: `os.readv` of whole files; `F_NOCACHE`
bypasses the macOS file cache).

| Disk | Data | 1 read at a time | 2 at a time | 3 at a time | 64 MB chunks | plain read (cached) |
| --- | --- | --- | --- | --- | --- | --- |
| 2 TB Crucial, USB | 6.8 GB | 0.92 GB/s | 0.92 GB/s | 0.93 GB/s | 0.90 GB/s | 0.94 GB/s |
| internal SSD | 9.9 GB | 2.73 GB/s | 3.30 GB/s | 3.32 GB/s | 2.70 GB/s | 3.13 GB/s |

Conclusions: the USB SSD is saturated by one read; the internal one gains about 20 % from two reads at once and
nothing more from three. `F_NOCACHE` and chunking change nothing. Streaming therefore reads two blocks ahead with two
readers (`streaming.PREFETCH`, `READERS`). A streaming cache on the internal SSD reads three times faster than on the
USB disk.

## 2. SSD streaming profiles (2026-10-09, M2, cache on the USB SSD)

`VK_STREAM_PROFILE=1` per picture: passes of the denoiser (two per step with true guidance), blocks read, GB read, time
waiting for the SSD / copying to the GPU / computing. "Before" is the original streaming (every block read every
step, 15 % resident share); "after" keeps the blocks the memory plan has room for (`engine.keep_plan`).

| Case | Picture | Blocks kept | Read | Waiting | Copying | Computing | Waiting share | Picture time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| FLUX.1 [dev], 16 GB sim, before | 3 steps, 512² | 0 | 66.8 GB | 50.7 s | 2.7 s | 26.6 s | 63 % | 81.0 s |
| FLUX.1 [dev], 16 GB sim, after | 3 steps, 512² | 8 (2.8 GB), released per prompt | 61.7 GB | 38.1 s | 8.5 s | 22.6 s | 55 % | 70.7 s |
| FLUX.1 [dev], 24 GB, after | 3 steps, 512² | per plan (30 %) | | | | | | 57.2 s |
| FLUX.1 [dev], 16 GB sim, after | 2 steps, 1024² | 8 (2.8 GB) | 42.5 GB | 4.1 s | 11.9 s | 50.5 s | 6 % | 72.0 s (GPU peak 5.3 GB) |
| Chroma1-Flash, guidance 4, 16 GB sim, after | 2 steps, 1024² | 5 (1.3 GB) | 59.9 GB | 1.0 s | 15.6 s | 108.6 s | 1 % | 130.1 s (GPU peak 4.2 GB) |

What the memory plan keeps of FLUX.1 [dev] (`keep_plan`): 16 GB → 10 % (released while a new prompt is encoded),
24 GB → 30 %, 32 GB → 60 %.

Conclusions: at 512 px streaming is bound by reading (55–63 % waiting), at 1024 px by computing (1–6 % waiting), so
at the usual size the reading is already hidden behind the GPU. Batching the guided and the unguided pass of true
guidance would save only reading and nothing at 1024 px; it was not built. The kept blocks gave −13 % at 512 px on
16 GB. Further speed at 1024 px can only come from fewer steps (step caching, turbo LoRAs).

### A GGUF model streamed (2026-10-11, M2 24 GB, 16 GB sim, cache on the internal SSD)

xeHentaiAnimeFLUX_04, a FLUX.1 [dev] fine-tune imported from an FP8 file and stored as 8 bit GGUF (12.6 GB), which
before was refused on 16 GB ("needs about 23 GB"). `streaming.unpack_gguf` unpacks it into the stream cache once.

| Run | Picture | Unpacking | Picture time | Total | Notes |
| --- | --- | --- | --- | --- | --- |
| first | 12 steps, 768², guidance 3.5 | ≈ 2½ min (57 blocks, 22 GB written; the process stayed near 2 GB RAM) | 250.4 s | 427.5 s | 49 blocks streamed, 8 (2.8 GB) kept; 0 % waiting; GPU peak 5.3 GB |
| second | 4 steps, 512² | none (only rest.safetensors read) | 51.7 s | 80.5 s | the GGUF file is not read again |

The reads (234.5 GB in the first run) came from the page cache of the 24 GB Mac; a real 16 GB Mac reads them from the
SSD, as in the table above.

## 3. Step caching (2026-10-10, M2, 24 GB)

FLUX.1 [dev], 28 steps, 768², same seed, diffusers' First Block Cache (`step_cache.py`). The *off* run was slowed by
a leftover engine process that pushed the Mac into swap, so its time is not comparable; the expected speed-ups
follow from the runs reused.

| Level | Threshold | Runs reused | Picture time | PSNR against off | Expected speed-up (from the reuse) |
| --- | --- | --- | --- | --- | --- |
| off | – | 0 of 28 | 753 s (swap-affected) | – | 1× |
| light | 0.05 | 5 of 28 | 547 s | 41.0 dB | about 1.2× |
| strong | 0.12 | 15 of 28 | 294 s | 31.3 dB | about 2× |

Conclusions: light is practically identical to off (41 dB), strong keeps the picture and loses fine detail.

2026-10-11 (M2, Diffusers runtime forced): Z-Image Turbo, Qwen-Image 2.1 (Q4 GGUF) and FLUX.2 [klein] 4B are not
cached at all: the engine logs "step caching: not available for ZImageTransformer2DModel / QwenImage21Transformer2DModel
/ Flux2Transformer2DModel", because diffusers' block registry (0.41) does not know their blocks. Their pictures with
off, light and strong took the same time (Z-Image 165–168 s, Qwen-Image 248–256 s at 768², 8 steps). So the
thresholds stay those of FLUX.1, the only family the cache works for here; the setting's texts say so.

## 4. Photo tools (2026-10-10, M2, CPU via onnxruntime)

A 768 × 768 picture, the recommended tools of `photo_tools.json`, run from a script and again as jobs in the app.

| Tool | Model | Download | Script | In the app |
| --- | --- | --- | --- | --- |
| Sharpen | NAFNet (opencv export, quantized) | 92 MB, 7 s | 14.1 s | 14.8 s |
| Denoise | SCUNet | 77 MB, 8 s | 20.0 s | |
| Upscale ×4 | SwinIR-M (rocca export, dynamic) | 61 MB, 13 s | 162 s (→ 3072²) | |
| Remove background | BiRefNet lite fp16 | 115 MB, 2 s | 7.6 s | 8.2 s |
| Select objects | SAM 2.1 hiera tiny | 155 MB, 5 s | first click 1.6 s, next 0.03 s | 2.0 s, next 0.07 s |

### CPU against CoreML (onnxruntime's CoreML execution provider, MLProgram), one tile each

| Tool | Tile | CPU | CoreML, static shapes | CoreML, dynamic shapes |
| --- | --- | --- | --- | --- |
| NAFNet | 512² | 3.36 s | 3.57 s (max diff 0) | 139.6 s (max diff 0.003), 71 s to compile |
| SCUNet | 512² | 4.41 s | 4.61 s (max diff 0) | fails to load (axis out of range) |
| SwinIR ×4 | 64² | 0.56 s | 0.58 s (max diff 0) | fails at run time (zero-element dynamic shape) |

Conclusions: CoreML does not know the operators of these exports; with static shapes everything falls back to the
CPU (identical times and results), with dynamic shapes it is 40× slower or breaks. CoreML through onnxruntime is a
dead end for these three. The way to speed is the GPU through PyTorch: `spandrel` 0.4.2 (MIT) loads the original
weights of NAFNet, SCUNet, SwinIR, HAT, DAT, FBCNN, ESRGAN, SPAN, OmniSR, RealCUGAN, GFPGAN on MPS (Real-ESRGAN of
the Upscale page already runs this way); since 0.4.14 it is in the Diffusers runtime's requirements.

### The original weights on the GPU (2026-10-10, M2 24 GB, spandrel 0.4.2, torch 2.14.1, MPS, fp32)

One tile each, after a warm-up run:

| Model | File | 256² | 512² |
| --- | --- | --- | --- |
| NAFNet-GoPro-width64 | 272 MB .pth (HF mirror, pinned) | 0.26 s | 0.95 s (CPU ONNX 3.36 s) |
| SCUNet colour real PSNR | 72 MB .pth (KAIR release v1.0) | 0.35 s | 1.46 s (CPU ONNX 4.41 s) |
| SwinIR-M ×4 real GAN | 67 MB .pth (SwinIR release v0.0) | 4.17 s (→ 1024²) | 16.3 s (→ 2048²) |
| FBCNN colour | 288 MB .pth (FBCNN release v1.0) | 0.15 s | 0.59 s |

The whole 768² picture through `run_image` (tiles with overlap 32, GPU alone):

| Tool | Tile | Time | Against the first setting |
| --- | --- | --- | --- |
| SCUNet | 512 | 5.9–7.2 s | |
| SCUNet | 768 (one tile) | 3.1–4.1 s | max diff 3, mean 0.03 |
| SCUNet fp16 | 512 / 768 | 5.9 s / 3.0 s | max diff 1–3, mean 0.02–0.05 |
| FBCNN | 512 | 3.0 s | |
| FBCNN | 768 (one tile) | 1.7–1.9 s | max diff 2, mean 0.01 |
| FBCNN fp16 | 512 / 768 | 3.5 s / 1.6 s | max diff 1–2 |
| SwinIR ×4 | 256 | 73 s | |
| SwinIR ×4 | 384 | 77 s | max diff 26, mean 0.18 |
| SwinIR ×4 | 512 | 61–65 s | max diff 22, mean 0.19 |
| SwinIR ×4 | 768 (one tile) | 34–35 s | max diff 23, mean 0.15 |
| SwinIR ×4 | 1024 (one 1024² tile) | 214 s | far slower than 768 |

SwinIR does not support half precision (spandrel: `supports_half` false, the fp16 runs were fp32). fp16 gains
25–30 % for SCUNet and FBCNN at 768 with tiny differences; it is not switched on in the catalog (a manifest can set
`"half": true`), because the risk of overflow on other content is not worth a second.

Peak Metal memory per tile (driver allocation, model included, read just before the cache is emptied):

| Tool | 256² | 384² | 512² | 768² | 1024² | 1536² |
| --- | --- | --- | --- | --- | --- | --- |
| SwinIR ×4 | 2.3 GB | 4.5 GB | 7.1 GB | 16.1 GB | – | – |
| SCUNet | | | 2.3 GB | 3.4 GB | 4.9 GB | 12.1 GB |
| FBCNN | | | 1.4 GB | 2.5 GB | 2.5 GB | 5.4 GB |

Seconds per megapixel of input from these runs: SCUNet 6.1 (512) → 5.3 (768) → 5.0 (1024) → 4.6 (1536); FBCNN
3.5 → 2.9 → 2.4 → 2.2. The catalog's `tile_metal_gb` tables hold the measured tiles up to SCUNet 1024, FBCNN 1024 and
SwinIR 512 (7 GB; 768 would take 16 GB and is left out); `metal_tile` picks the largest that fits in what is left of
Metal's budget (0.74 × RAM) beside the loaded diffusion model, with 1 GB headroom. On a 16 GB Mac (budget 11.8 GB)
with SDXL loaded (7 GB) SwinIR therefore runs at 256, SCUNet at 768; with nothing loaded at 512 and 1024.

**NAFNet's original weights are unusable in tiles.** On the 768² benchmark picture, crops through the raw model
(CPU and MPS alike, fp32 and fp64 alike) give outputs with means far from the input and values in the thousands:

| Weights | 512² crops (128 grid, 9) | 256² crops (25) | Whole picture |
| --- | --- | --- | --- |
| NAFNet-GoPro-width64 | 2 bad | 7 bad | fine |
| NAFNet-REDS-width64 | 1 bad | 5 bad | fine |
| NAFNet-GoPro-width32 | 8 bad | 15 bad | bad (mean 0.41 for 0.35, max 5.9) |
| NAFNet-SIDD-width32 (a denoiser) | 0 bad | 0 bad | fine |

A tiled run shows this as noise over whole tiles. OpenCV's ONNX export (`deblurring_nafnet_2025may`) showed none
of it in the earlier runs, so Sharpen keeps that export on the CPU (14 s for 768²); Denoise, Upscale and the new
JPEG tool run from their original weights on the GPU. Whole 768² picture through `run_image` with the catalog's
tiles on this Mac: Denoise 3–4 s, JPEG artefacts 1.7 s, Upscale ×4 (tile 512) 61–65 s; the first run of a process
adds 1–5 s for loading. As jobs in the app (engine log): Denoise 5.4 s (first run, model loading included), JPEG
artefacts 1.7 s.

### Upscale page: Real-ESRGAN x4plus through ComfyUI (2026-10-10, M2 24 GB, test instance)

Pictures over 2048 px are made smaller to 2048 first; the model enlarges 4 times, the result is scaled to the exact
size asked for (ComfyUI `ImageScale`, Lanczos).

| Picture | Factor | Model gets | Result | Time (job, ComfyUI start included) |
| --- | --- | --- | --- | --- |
| 3072 × 2048 | × 2 | 2048 × 1365 | 6144 × 4096 | 74 s (twice) |
| 1567 × 2417 (the user's photo) | × 2 | 1328 × 2048 | 3135 × 4834 (before the exact size: one pixel too wide) | – |

### Fine-tuning: FBCNN's JPEG quality and SCUNet's sharp weights (2026-10-10, M2 24 GB)

The 768² example saved as JPEG quality 15 (mean difference to the clean picture 5.72 of 255); each result against the
clean picture.

| Setting | Time | Mean difference |
| --- | --- | --- |
| JPEG cleanup, Auto (estimated) | 6.1 s (first, loading) | 4.09 |
| JPEG cleanup, quality 10 | 2.7 s | 4.31 |
| JPEG cleanup, quality 30 | 2.7 s | 4.33 |
| JPEG cleanup, quality 50 | 2.7 s | 4.75 |
| JPEG cleanup, quality 90 | 2.7 s | 5.57 |
| Denoise, Natural (real_psnr) | 6.4 s | 4.30 |
| Denoise, Sharp (real_gan) | 7.8 s | 5.06 |

FBCNN's quality embedding takes 1 − quality/100 (as in its own test code); the first try passed quality/100 and the
direction was reversed (10 left the blocks, 90 smoothed most). Sharp is further from the clean picture by design: it
adds texture. In the app, quality 30 and Sharp together took 17 s, the Sharp download (72 MB) included.

### Baking LoRAs into a model (2026-10-10, M2 24 GB, test instance)

| Base | LoRA | Time | Result |
| --- | --- | --- | --- |
| SD-1.5 (single file) | Tattoo_Maker_SD1 at 0.8 | 12 s (load, bake, save, manifest) | 512², 20 steps, seed 5: baked model vs base + LoRA mean difference 3.46 of 255; base alone vs base + LoRA 65.2 |
| Juggernaut XL v7 (single file), 2026-10-11 | Tattoo_gen at 0.8 | 34 s; 6.9 GB written | the new model in folder layout, its trigger word taken over |
| FLUX.2 [klein] 9B, 2026-10-11 | flux2klein_br33zy_v1 | refused at once | "needs about 24 GB of free memory, 17 GB are free now" (9 B parameters at 2 bytes, × 1.3) |

**Export as one file** (2026-10-11, M2): the baked Juggernaut XL written as one `.safetensors` checkpoint and loaded back
with diffusers' `from_single_file`: the same picture as from the folder (768², 8 steps, seed 7: mean difference
0.00 of 255, PSNR 138 dB). transformers 5 saves the first text encoder without `text_model.` in its keys; the export
puts it back, else `from_single_file` finds no CLIP model.

**ControlNet end to end** (2026-10-11, M2): Juggernaut XL with ControlNet Union ProMax (pose), a skeleton from the Pose
editor, 768 × 1024, 25 steps: 169 s; the dancer takes the drawn pose.

### Restore: faces and soft detail (2026-10-10, M2 24 GB)

The user's photo, a 1950s wedding scan (1567 × 2417, grey, faces about 60 px from the eyes to the mouth), and AI-made
test pictures made old (grey, blurred, three or four times smaller, grain, JPEG) with the original as the truth.

**Faces, GFPGAN v1.4 against CodeFormer** (YuNet landmarks, FFHQ alignment, 512 px):

| | GFPGAN 1.4 | CodeFormer 0.5 | CodeFormer 0.8 | CodeFormer 1.0 |
| --- | --- | --- | --- | --- |
| Test face, PSNR / SSIM to the original (made old: 23.85 / 0.572) | 23.99 / 0.575 | 23.90 / 0.578 | 24.26 / 0.587 | 24.34 / 0.588 |
| Wedding scan | invented glasses on the groom and earrings | eyes changed a little | faces kept | faces kept |
| Sepia picture | tinted the skin pink | tone kept | tone kept | tone kept |
| Time per face | 0.3 s | 0.5 s | 0.5 s | 0.5 s |

Chosen: CodeFormer. Taken from Real-ESRGAN's result, it turned the texture into wrinkles and aged the faces; taken
from the photo before the AI steps and blended at 50–60 % the faces stayed closest to themselves (defaults: faithful
90 %, strength 60 %).

**Whole picture** (test pictures made 3 × smaller; PSNR / SSIM to the original):

| | Made old | SCUNet | SCUNet GAN | SwinIR via ÷3 | SwinIR via ÷2 | Real-ESRGAN via ÷3 |
| --- | --- | --- | --- | --- | --- | --- |
| Hands | 34.98 / 0.931 | 36.41 / 0.965 | 34.10 / 0.963 | 34.74 / 0.952 | 30.80 / 0.931 | 35.03 / 0.955 |
| Street at night | 24.20 / 0.717 | 24.20 / 0.733 | 23.84 / 0.727 | 21.84 / 0.657 | 21.59 / 0.666 | 22.28 / 0.623 |

SCUNet wins the numbers but only smooths (the soft mush stays); SwinIR is the crispest but invents patterns (grids in
walls); Real-ESRGAN rebuilt clear edges with the least made up and is the fastest. Chosen: Real-ESRGAN x4plus. On the
wedding scan, ÷ 3 turned a stain into an object; ÷ 2 is the default. Texture that is lost entirely (fabric, leaves)
stays soft: only the FLUX.2 repair makes it up.

**Real-ESRGAN x4plus, tiles on the GPU** (input 784 × 1208, output 4×):

| | Tile 256 | Tile 384 | Tile 512 |
| --- | --- | --- | --- |
| float32: time, Metal peak | 27.3 s, 1.08 GB | 30.0 s, 2.32 GB | 26.0 s, 4.34 GB |
| float16: time, Metal peak | 21.4 s, 1.11 GB | 22.5 s, 2.15 GB | 19.7 s, 2.18 GB |

float16 differs from float32 by 0.08 of 255 on average; the tile size by 0.17. Restore uses float16 with the tile the
room in Metal allows (`tile_metal_gb` 1.3 / 2.4 / 3.0 GB with headroom). In the app the whole wedding scan (correct,
details ÷ 2, two faces) took 24 s, a 768 px preview 18 s.

**Dust and scratches**: the ratio of a candidate's response (black-hat / top-hat) to the average response of its
surroundings (Gaussian, σ = 2 kernels): on the AI-made old photo (drawn dust and scratches) the 75th/90th/97th
percentiles were 7.7 / 12.1 / 14.1, on the wedding scan's leaves and blossoms 3.8 / 5.0 / 8.0. A threshold of 9 − 5 ×
sensitivity (6.5 at the default 0.5) kept the drawn dust and all nine scratches and 0.17 % of the scan (the speck on
a cheek, part of a brooch) instead of 3.8 % (the leaves) with the response threshold alone.

**AI repair on a 16 GB Mac** (16 GB simulation: 12 GB kept free; FLUX.2 [klein] 4B, 4 steps, the AI-made old photo
768 × 1024 with dust removal, details and faces): the model was loaded compressed as on a 16 GB Mac, the picture took
213 s, the whole restoration 305 s, without running out of memory. The repair works at the model's pixel count (about
1 MP in the photo's proportions) whatever the photo's size, so large scans need no more.

**Correction**: the wedding scan before had 0.54 % of its pixels clipped to white (the dress), with the soft shoulder
0.00 %; the folds stayed.

**Colour profiles**: a JPEG with the profile *Rec. 2020 PQ* has paper white at code 144 of 255; read without the
profile its brightest 1 % reached 144, through LittleCMS 181, decoded by hand (203 cd/m² = white) 238.

## 5. Metal's memory budget (2026-10-10)

`torch.mps.recommended_max_memory()` on the M2 (24 GiB): 17.76 GiB = 74 %. LM Studio shows 11.84 GB on a 16 GB M4 =
74 %. The Hardware page puts the GPU budget at 74 % of the unified memory (`system_stats.metalBudgetGb`).

## 6. Mac mini M4, 16 GB (the user's live reports, 2026-10-09, release 0.4.2 and later)

| Case | Before | Now |
| --- | --- | --- |
| FLUX.1 [dev] | MLX refused ("needs about 26 GB RAM"), no picture | hands over to Diffusers, streams from the SSD, picture made |
| Krea 2 | refused | runs |
| Qwen-Image 2.1 repository | MemoryError (23 GB) | runs (text encoder in 4 bit, cached) |
| Fluxtrait single-file import | "too large" | imports |

### A GGUF model streamed on the M4 (2026-10-12, release 0.4.16, the user's log)

FLUX.1 [schnell] 8 bit GGUF (refused by 0.4.15: "needs about 23 GB"), stream cache next to the model on an external
USB disk; 1280 × 832, 18 steps (the model is made for 4), guidance 6.2 (without effect on [schnell]).

| Step | Time |
| --- | --- |
| GGUF file unpacked into the stream cache (once) | 2 min 17 s |
| T5 text encoder quantized and cached (once) | 27.3 s |
| First picture: 49 blocks streamed, 8 (2.8 GB) kept, released per prompt | 786.5 s (≈ 44 s per step) |

Per megapixel and step that is close to the M2 in the 16 GB simulation (FLUX.1 [dev], 768², ≈ 21 s per step, cache
in the page cache): the M4 is not slower, the extra comes from the size and the USB disk. With 4 steps the same
picture takes about 3 minutes. The first picture after unpacking also pays for the memory macOS still had to free.

Not yet checked on the M4 (only in the 16 GB simulation on the M2): step caching, the photo tools, the stream cache on
the internal SSD.

## 7. Interface measurements (2026-10-10, M2)

- Navigation: the rail switches to two columns below a window height of 1054 px and back above 1074 px, once in
  each direction; no jitter (2 px steps, every change of the rail width logged).
- Models → Installed, cards fixed at 230 px: 1100 px window → 3 columns, 1360 → 4, 1600 → 5, 1919 → 7, 3405 → 10
  (the maximum).
- Status bar and Hardware page: measuring every 2 s (`ps`, `vm_stat`, `os.cpus`) is not visible in the CPU figure;
  the streaming caches are measured every 30 s. On the M2 the caches took 61 GB with 13 GB left on the USB SSD.

## 7d. Z-Image Turbo on the M2: MLX or Diffusers (2026-10-13, M2, 24 GB)

The gallery pictures of the landing page again: 1024 × 1024, 9 steps, guidance 0, a freshly started app. A virtual
machine (6.6 GB) and other programs (5 GB) were open as on the day the gallery was made.

| Runtime | Per picture | Per step |
| --- | --- | --- |
| MLX, 8 bit | 321 s (with loading), 314 s, 315 s | ≈ 33 s |
| Diffusers (Apple GPU) | 366 s for the picture, 501 s with loading the model (about 2 min) | ≈ 40 s |

MLX stays the faster runtime for Z-Image Turbo. The landing page said "under a minute per picture"; it now says
"about five minutes per picture". A first Diffusers run with three pictures in a row ended without a picture: the
engine restarted twice and the window of the test instance went away; one picture at a time went through.

## 7e. Attention in slices for SD 1.5 and SD 2 (2026-10-14, M2 24 GB, test instance)

A SD 1.5 model (epiCPhotoGasm) at 768 × 768 on a Mac kept at the 16 GB budget. Without slicing the step needed about
16 GB, the Mac swapped and a step took 20 s. `enable_attention_slicing` above 512 × 512 keeps the same picture under
7.5 GB, and the step takes 4.2 s — about five times faster, with no change to the picture. SDXL only slices above
1536 × 1536, where the same effect starts; below that slicing costs time without saving memory.

## 7f. FLUX 3 Image Klein with flux3-mlx, and the MLX runtime update (2026-10-22, M2, 24 GB)

A red fox in snow, 1024 × 1024, 16 steps, seed 7, a full scene caption (the model card's style); VulKara's MLX engine in
a separate venv with the new lock (mflux 0.23.0, flux3-mlx 0.1.0, mlx-lm 0.32.2, MLX 0.32.4), each case its own process
as the app runs it. Peak: the larger of the process's resident memory and MLX's peak (`mx.get_peak_memory`).

| Case | Time per picture | Peak | Note |
| --- | --- | --- | --- |
| VisualInference 6 bit | 387 s | 12.1 GB | both parts resident |
| VisualInference 8 bit | 376 s | 13.3 GB | finer fur than 6 bit, otherwise the same picture |
| 6 bit, 16 GB budget (12 GB kept free) | 377 s | 8.5 GB | prompt encoded before the transformer loads; same picture |
| 8 bit, 16 GB budget | 364 s | 9.7 GB | fits a 16 GB Mac too |
| Black Forest Labs' 16 bit files | 314 s | 14.3 GB | 18.9 GB download (of about 41 GB in the repository); planned 19 GB RAM |
| 6 bit, edit with a reference picture | 188 s | 10.0 GB | size of the reference (512 px) |
| 6 bit, prompt upsampler (4 bit, mlx-lm) | +30–37 s | 14.0 GB (8.5 GB in the 16 GB budget) | from "a red fox in snow at golden hour"; caption of about 1,500 characters |
| 6 bit, LoRA in diffusers' names (SimpleTuner photo aesthetics, rank 32) | 387 s | 12.1 GB | 172 of 172 layers; cooler colours, more contrast |
| 6 bit, LoRA in Black Forest Labs' names (Radiance Chrome, rank 32), 832 × 1216 | 378 s | 12.0 GB | 258 of 258 layers |

The memory plan (`importer.make_plan`, `staging_frees_denoiser`) came out 0.2–0.6 GB above each measured peak. A first
version encoded the prompt with the transformer already loaded (flux3-mlx's own order): then both parts are in memory
at once, and Black Forest Labs' files would have needed 27 GB.

The same matrix with the MLX runtime before and after the update (mflux 0.20.0 / MLX 0.32.3 against mflux 0.23.0 /
MLX 0.32.4), 512 × 512, seed 7: every case ran with both; times within ±15 %, peaks the same (FLUX.2 [klein] 4B 40 s /
9.4 GB, 9B 77 s / 10.3 GB, Z-Image Turbo 103 s / 11.9 GB, FLUX.1 [dev] 12 steps 193 s / 11.9 GB, with a LoRA 222 s,
Krea 2 141 s / 15.4 GB, with a LoRA 154 s, Ideogram 4 12 steps 345 s / 15.0 GB). The pictures are not bit-identical
(PSNR 24–36 dB against the old runtime) but show the same subject and composition; only fine detail moves. In the 16 GB
budget Krea 2 ran (13.3 GB); FLUX.2 [klein] 9B and Ideogram 4 are refused by MLX there and go to Diffusers, as before.
LoRA training (FLUX.2 [klein] 4B, 3 pictures, 6 steps, 256 px) finished with both runtimes in 82–83 s.

## 7g. New model types: Lumina 2, ERNIE-Image, Pony V7 (2026-10-24, M2 24 GB, own test instance)

1024 × 1024, one picture each, the app's queue (engine log / ComfyUI log). A run beside another busy engine (9 GB held)
swapped and took 67–400 s per step; these are the runs alone:

| Model | Runtime | Steps | Per step | Per picture |
| --- | --- | --- | --- | --- |
| NetaYume Lumina v4 (2.6B, bf16, CFG 5.5) | ComfyUI | 20 | 30 s (PyTorch attention) / 34 s (ComfyUI's default sub-quadratic) | about 10 min |
| ERNIE-Image-Turbo (8B, 4 bit, no guidance) | MLX | 8 | 42 s | 5.7 min (load 36 s) |
| Pony V7 base (6.8B, GGUF Q8_0, CFG 3.5) | ComfyUI | 30 | 50 s | about 25 min |

ComfyUI allows Lumina 2 only in bf16 or fp32 (no fp16 on M1/M2). The attention option is within 10 %, so ComfyUI keeps
its default. ComfyUI keeps the text encoder in RAM until memory runs short (Lumina: Gemma 2 2B, 5 GB, on the CPU).

## 7h. ComfyUI on the Mac without the whole model in memory (2026-10-25, M2 24 GB, ComfyUI 0.38.0)

Pony V7 base GGUF Q8_0 (7.3 GB on the external USB SSD), 1024 × 1024, 3 steps, CFG 3.5, a private ComfyUI started
beside the app (scratchpad `cfexp/run.py`); *footprint* is the peak of macOS' `footprint` for the ComfyUI process
(memory macOS can not drop; file pages mapped from the model file do not count). ComfyUI forces its memory mode to
SHARED on MPS (`--lowvram` / `--novram` are ignored, PR #15998 open); the experiment set the mode from a custom node.
comfy-aimdo (Dynamic VRAM) logs "unsupported operating system: Darwin". 16 GB simulation here: 8 GB locked with
`mlock` (wired), as the 12 GB reserve of the app does not limit ComfyUI.

| Memory mode | RAM | Per step | Footprint | Resident transformer |
| --- | --- | --- | --- | --- |
| SHARED (ComfyUI's Mac default) | 24 GB | 44 s | 15.0 GB | 7.1 GB, text encoder kept |
| NO_VRAM | 24 GB | 50 s | 7.7 GB | none, every layer copied in per step |
| SHARED | 16 GB simulated | 225 s (swapping) | 14.0 GB | 7.1 GB, "0 models unloaded" |
| NO_VRAM | 16 GB simulated | 97 s | 6.8 GB | none |
| LOW_VRAM | 16 GB simulated | 88 s | 8.9 GB | 2.0 GB, 5.0 GB from the file |

The GGUF loader maps the file (numpy memmap) and ComfyUI copies each offloaded layer to the GPU for its turn, so in
NO_VRAM / LOW_VRAM the model streams from the file through the macOS file cache. On 24 GB that costs 14 % per step; on
16 GB the SHARED default swaps and is 2.5 times slower than LOW_VRAM.

In the app (Settings → *ComfyUI: load GGUF models piece by piece from the SSD*, the engine switching ComfyUI to
LOW_VRAM through `custom_nodes/vulkara_memory`): Pony V7 Q8_0 with 12 GB kept free on the M2 (so LOW_VRAM was chosen,
24 GB physically), 30 steps at 1024 px: 45 s per step, 1396 s per picture, the picture as expected.

## 7i. SDXL and the Metal memory between jobs (2026-10-26, M2 24 GB, Diffusers runtime)

JuggernautXL v7 (single file, 16 bit, 6.95 GB of weights), 8 to 12 steps, one engine running job after job;
`torch.mps.current_allocated_memory()` (alloc), `driver_allocated_memory()` (driver) after each job and the driver's
peak sampled every 0.1 s during it.

| Job | alloc after | driver after | driver peak |
| --- | --- | --- | --- |
| text to image 1024 px (eight jobs, also 1536 px and 832 × 1216 × 2 between them) | 6.95 GB | 7.68 GB each time | 8.96 GB (1536 px: 10.12, two pictures: 10.18) |
| LoRA A, B, A + B, A, none | 7.18 / 7.41 / 6.95 GB | up to 8.15 GB, 7.68 again without LoRA | 9.45 GB |
| img2img 1024 px, before | 6.96 GB | **8.76 GB** (kept until the model changed) | 10.21 GB |
| img2img 1024 px, after the fix (twice, then inpaint) | 6.95 GB | 7.67 GB | 8.96 GB |
| a job stopped after 3 steps, before | 6.95 GB | **8.69 GB** until the next job ended | 8.76 GB |
| a job stopped after 3 steps, after the fix | 6.95 GB | 7.61 GB | 8.76 GB |

Text to image does not grow: the cache is emptied after every picture. Two leaks were found and closed:

- img2img and inpaint moved SDXL's VAE to float32 for every input picture and back to float16 (`force_upcast`); the
  weights moved in the middle of a job land between its buffers, and 1.8 GB of the Metal cache could not be given back.
  The VAE now stays in bfloat16 (float32's range) for encoding too: no move, 1.25 GB less peak, pictures as before.
- A stopped or failed job skipped the cleanup after its picture: the engine now empties the cache after every job.

The process footprint (CPU side) still grows slowly with LoRA changes: 7.7 to 8.6 GB over ten jobs with four LoRA
changes and a model change; not traced further.

## 7j. AuraFlow on the Diffusers runtime (2026-10-26, M2 24 GB, planned as on 16 GB)

fal/AuraFlow-v0.3 (repository, fp16 files, 15.7 GB download), the engine planning with 16 GB: transformer in 8 bit
(quantized once, 32 s, then from the cache), text encoder loaded per prompt; guidance 3.5, prompts padded to 768 tokens.

- 1024 px, 20 steps: 889 s per picture (44 s per step), footprint about 9.8 GB; the fox in snow as asked.
- 768 px, 16 steps with an AuraFlow LoRA for ComfyUI (p1atdev's PVC style, original layer names, converted on loading):
  433 s; the figure clearly in the LoRA's style.
- With the 24 GB plan (transformer in 16 bit, 18.7 GB estimated) the M2 swapped while other engines held 5 GB: the
  first step took minutes, stopped.

## 7k. MLX: compiling, the noise schedule, the VAE (2026-10-26, M2 24 GB, mflux 0.23.0)

**Noise schedules against diffusers (the reference, with each model's scheduler_config.json), 1024 px:** FLUX.1 [dev]
(25 steps), FLUX.1 [schnell] (4), FLUX.2 [klein] 4B (4) and ERNIE-Image Turbo (8) match to four decimals. Z-Image does
not: mflux shifts by the resolution (Turbo: 3.16 at 1024 px), its configs ask for a fixed shift (Turbo 3, Base 6). Turbo,
9 steps: mflux 0.9619, 0.9170, … 0.2830; reference 0.9600, 0.9130, … 0.2727. VulKara now hands mflux the reference
schedule (`mlx_schedulers.py`, equal to diffusers' to 1e-7).

| Z-Image Turbo, 1024 px, 9 steps, seed 11 | per picture | per step | peak |
| --- | --- | --- | --- |
| mflux's schedule (before) | 310 s | 30.6 s | 17.95 GB |
| reference schedule | 300 s | 30.4 s | 17.95 GB |
| reference schedule + `mx.compile` forced on | stopped: 130 to 185 s per step | | |

The pictures with the two schedules differ slightly (34.8 dB PSNR, same subject and layout); the same settings twice give
the same picture (168 dB).

**`mx.compile`:** mflux already compiles the denoising step of Z-Image, FLUX.2 [klein], Krea 2, Ideogram 4 and ERNIE-Image
on M3 and newer, and deliberately not on M1/M2 (`AppleSiliconUtil.is_m1_or_m2`). Forced on the M2 it makes each step
four to six times slower. FLUX.1 is not compiled by mflux on any chip. The M4 (Mac mini) compiles already; not measured.

**VAE decoding:** encoding the prompt, decoding and saving take about 25 s of the 300 s per Z-Image picture together. A
tiny VAE (TAESD / TAEF1) would save a few seconds per picture at a visible loss of detail; it is only worth it for live
previews during the steps.

## 7l. Z-Image on MLX on a 16 GB Mac (2026-10-26, M2 24 GB with the 16 GB plan, mflux 0.23.0)

The user's Mac mini M4 (16 GB) made Z-Image Turbo on MLX at 1024 px with 92.9 s and then 104 s per step; the M2 needs
about 30 s. Measured on the M2 with the memory plan of a 16 GB Mac (`choose_quant` with 16 GB), 1024 px, 9 steps, seed 11,
MLX's own peaks (`mx.get_peak_memory`) per phase:

| Plan | per step | per picture | steps | VAE decode (whole peak) |
| --- | --- | --- | --- | --- |
| before: 4 bit, text encoder kept | 30.9 s | 304 s | | 12.9 GB |
| 8 bit, text encoder dropped after the prompt | 30.2–30.6 s | 345 s, again 286 s | 7.5–8.0 GB | 12.3–13.8 GB |
| as above + mflux's low-RAM settings (VAE in tiles, 1 GB buffer cache) | 29.8 s | 298 s, again 272 s | 7.5–8.0 GB | 8.8 GB |

The peak was never the steps but the VAE decoding the picture. With 12.9 GB for MLX alone (Metal lets one process use
about 11.8 GB of 16 GB) and macOS and the app beside it, the Mac mini swapped. Now a 16 GB Mac loads Z-Image in 8 bit,
drops the text encoder after encoding (the encoded prompts stay cached, the same prompt again loads nothing), decodes in
tiles (`low_ram`, as mflux's MemorySaver does) and keeps at most 1 GB of freed buffers (`free_buffers`, below): 8.8 GB at
most. The tiled
picture against the untiled one: 38.6 dB PSNR, no seam visible at full size. Not yet measured on the M4 itself (Hardware
→ Benchmark there).

**MLX's buffer cache, every model and Mac.** The first benchmark in the test instance (FLUX.2 [klein] 4B, 512 px, two
pictures) showed the MLX engine with a footprint of 17.9 GB for a peak of 10.1 GB: MLX keeps freed buffers for reuse
without a limit, 9.9 GB of them after each picture beside 7.5 GB in use, and the M2 swapped (4 GB added). The resident
size the status bar counts showed 0.8–2.4 GB of it. Now the cache is limited to 1 GB (mflux's low-RAM value) and emptied
after loading and after each picture; each picture logs what it gave back:

| FLUX.2 [klein] 4B, 512 px, 2 pictures (M2 under load from other apps) | per picture | footprint at most | swap added |
| --- | --- | --- | --- |
| cache without a limit | 90 s, 116 s | 17.9 GB | 4.1 GB, 0.7 GB |
| emptied after each picture | 71 s, 71 s | 11.2 GB, 10.6 GB | 2.5 GB, 0 |
| limited to 1 GB and emptied | 87 s (with loading), 69 s | 9.1 GB, 10.3 GB | 0, 0 |

## 7m. The memory plan against what the engines used (2026-10-26, M2 24 GB)

Every engine now measures its own peak per job (macOS's footprint of its processes, with what the GPU holds, reset at
the start of the job: `proc_pid_rusage`, `interval_max_phys_footprint`) and reports what its memory plan expected for
the picture size. Benchmarks at 1024 px, 3 steps, 2 pictures per model, seed 11; the second picture (no loading)
counts. The Mac had 10 to 18 GB in swap throughout (other apps), so the seconds per step are not comparable; the
footprints are.

| Model (runtime, bit size) | engine at most | planned | over the plan |
| --- | --- | --- | --- |
| Z-Image Turbo (MLX, 8 bit) | 16.8 GB | 14.9 GB | +1.9 |
| FLUX.2 [klein] 4B (MLX, 8 bit) | 13.3 GB | 12.5 GB | +0.8 |
| FLUX.2 [klein] 9B (MLX, 4 bit) | 14.3 GB | 14.5 GB | -0.2 |
| Krea 2 Turbo (MLX, 4 bit) | 18.2 GB | 14.7 GB | +3.5 |
| ERNIE-Image Turbo (MLX, 4 bit) | 13.7 GB | 11.2 GB | +2.5 |
| FLUX 3 Image Klein (MLX, 6 bit) | 13.1 GB | 12.5 GB | +0.6 |
| FLUX.1 dev (MLX, 4 bit) | 18.1 GB | 13.9 GB | +4.2 |
| JuggernautXL v7 (Diffusers, 16 bit) | 8.8 GB | 9.4 GB | -0.6 |
| epiCPhotoGasm, SD 1.5 (Diffusers, 16 bit) | 8.8 GB | 3.9 GB | +4.9 |
| SD3.5 Medium (Diffusers) | 14.0 GB | 14.7 GB | -0.7 |
| Chroma1 Flash (Diffusers, 8 bit) | 11.9 GB | 15.5 GB | -3.6 |
| Qwen-Image 2.1 (Diffusers, streamed from the SSD) | 15.7 GB | 13.0 GB | +2.7 |
| AuraFlow v0.3 (Diffusers, 8 bit) | 14.6 GB | 13.3 GB | +1.3 |
| Pony V7 Q8_0 (ComfyUI) | 14.9 GB | (no plan) | |

The first picture after a change of model counts the old model as well (it is unloaded inside the job): AuraFlow 20.8 GB.
MLX's own peaks (`mx.get_peak_memory`) were 10 to 12 GB over the weights for every mflux model: as with Z-Image (7l)
it is the VAE decoding the picture in one piece. The Diffusers runtime decodes in tiles anyway, its plan holds.

**What changed.** The MLX plan counts the one-piece decode per family (`DECODE_GB`: Z-Image 2.5, FLUX.2 1, Krea 2 2,
ERNIE 2.5, FLUX.1 4.5 GB at 1024 px), but not for choosing the bit size, so 16 GB Macs keep theirs (they decode in tiles
anyway). Before each picture the engine holds the plan against what macOS has available plus what the engine itself
holds: if the one-piece decode does not fit, it decodes in tiles (no visible difference, 7l) and the job says so; if
the picture is short even then, the job says how much was free (also Diffusers and FLUX 3). The Diffusers runtime now
also empties the Metal cache after it dropped the old model object (its transformer or streamed model stayed until the
next job).

| After (same Mac, same load) | engine at most | planned | per step |
| --- | --- | --- | --- |
| FLUX.1 dev, decoded in tiles (free memory short) | 13.0 GB (was 18.1) | 13.9 GB | 46 s (was 175 s) |
| Krea 2 Turbo, decoded in tiles | 15.6–16.6 GB (was 18.2) | 14.7 GB | 78–85 s (was 211–214 s) |
| Z-Image Turbo, in one piece (enough free) | 17.0–17.5 GB | 16.9 GB (was 14.9) | 76–92 s |

Open: SD 1.5 uses 7.3 GB at 512 px too (2.6 GB when idle, 2 GB of 16 bit weights; plan 3.3 GB), also right after a
fresh load, so it is not the model before; the cause is not found yet, and on 16 GB it still fits. Krea 2 stays 1.9 GB
over its plan when tiled; raising its activations would make it not fit 16 GB at all, so the plan stays. AuraFlow's
1.3 GB over the plan: raising it made Pony V7 (GGUF) not fit 16 GB, so it stays too. Qwen-Image 2.1 streamed: 2.7 GB
over, the blocks in flight while streaming; not changed without a measurement of its own.

## 7n. Attention on MPS: head sizes the fused kernel does not take (2026-10-27, M2 24 GB, torch 2.14.1)

SD 1.5 used 7.3 GB at 512 px for 2 GB of weights (7m). Sampling the engine's footprint and the MPS allocations through
a job: idle 2.5 GB, the first step jumps to 7.1 GB, inside the UNet's first down block. `scaled_dot_product_attention`
on MPS runs a fused kernel only for some head sizes; for the others it holds the whole attention matrix:

| head size, 2 x 8 heads, 4096 tokens | extra MPS memory | time |
| --- | --- | --- |
| 32, 64, 72, 80, 96, 128, 160, 256 | 0 | 31 ms (64) |
| 8, 16, 24, 40, 48, 56, 60, 65, 70 | 2.5 to 3.5 GB | 193 ms (40) |
| 40 at 8192 tokens | 10 GB | 898 ms |
| 40 padded with zeros to 64 | 0.03 GB | 31 ms, same result (max. difference 6e-5) |

SD 1.5's first attention level has a head size of 40. The Diffusers runtime now pads such heads with zeros to 64 on MPS
(`fused_attention`; zeros add nothing to the scores, the padded output is cut off) and no longer slices the attention
of SD 1.5/2 and SDXL on MPS (`enable_attention_slicing` above 512² or 1536²), as the fused kernel never holds the maps.
The picture against the unpadded one: 49.0 dB PSNR.

| Measured (engine probe and Hardware → Benchmark) | before | after |
| --- | --- | --- |
| epiCPhotoGasm (SD 1.5), 512 px, 25 steps | 1.55 s/step, 7.3 GB | 0.72 s/step, 3.7 GB |
| epiCPhotoGasm (SD 1.5), 1024 px (was sliced) | 9.4 s/step, 9.8 GB | 4.8 s/step, 5.0 GB |
| JuggernautXL (SDXL), 2048 px, 3 steps (was sliced) | 111 s/step, 17.4 GB | 28 s/step, 12.1 GB |
| JuggernautXL (SDXL), 1024 px | 4.9 s/step, 9.0 GB | 5.0 s/step, 8.8 GB |

SD 1.5's plan (3.3 GB at 512 px, 3.9 GB at 1024 px) is now close at 512 and 1.1 GB under at 1024; it stays, since a
bigger activation figure would let it not fit an 8 GB Mac at all. ComfyUI's attention: 7o.

## 7o. ComfyUI's attention on MPS (2026-10-28, M2 24 GB, ComfyUI runtime, torch fp16)

ComfyUI turns on PyTorch's attention only on NVIDIA, Intel, Ascend and some AMD cards; on the Mac it used its
sub-quadratic attention (log: "Using sub quadratic optimization for attention"), which computes in chunks with plain
tensor operations. Its attention functions alone (`attention_sub_quad`, `attention_pytorch`), 5 runs each:

| case (batch, heads, head size, tokens) | sub-quadratic | PyTorch (SDPA) |
| --- | --- | --- |
| SD 1.5 at 512 px (2, 8, 40, 4096) | 108 ms, +3.0 GB | 189 ms, +3.0 GB; padded to 64: 32 ms, 0 GB |
| SD 1.5 at 1024 px (2, 8, 40, 16384) | 2337 ms, +2.0 GB | ends the process (16 GB buffer); padded: 494 ms, 0 GB |
| SDXL at 1024 px (2, 10, 64, 4096) | 118 ms, +2.5 GB | 39 ms, 0 GB |
| SDXL at 2048 px (2, 10, 64, 16384) | 2396 ms, +3.2 GB | 624 ms, 0 GB |
| FLUX at 1024 px (1, 24, 128, 4608) | 239 ms, +2.7 GB | 122 ms, 0 GB |
| AuraFlow at 1024 px (2, 12, 256, 4352) | 283 ms, +2.6 GB | 344 ms, 0 GB |

ComfyUI now starts with `--use-pytorch-cross-attention`; its node `vulkara_memory` pads heads the fused kernel does not
take to 64, as the Diffusers runtime does (7n), and keeps the VAE on split attention: an MPS allocation that does not
fit ends the process instead of raising, so ComfyUI's fallback to slices would not run. Whole pictures (Hardware →
Benchmark, 1024 px, 6 steps, 2 pictures each, the Mac swapping 7 to 16 GB of other programs):

| model | before | after | picture against before |
| --- | --- | --- | --- |
| Anima-Turbo | 12.1 s/step, engine 10.0 GB | 11.8 s/step, 10.0 GB | 31.5 dB, same picture |
| NetaYume v4 (Lumina 2) | 31.9–33.0 s/step, 15.5–16.2 GB | 28.7 s/step, 14.1–15.3 GB | 37.0 dB |
| Pony V7 Q8 GGUF (AuraFlow) | 46.0–46.1 s/step, 14.8–15.9 GB | 46.7 s/step, 12.3–13.7 GB | 55.7 dB |

The attention is a small part of a step of these models: Lumina 2 gets 10 % faster, all of them use up to 2.2 GB less.
Wan and upscaling (same day, test instance, the ComfyUI files before and after in turn): Wan 2.2 I2V 14B Q4_K (both
experts streamed from the SSD, text encoder FP8), 832 × 480, 1 s, 4 steps: 210.5 s per step and 669 s before, 148.3 s
per step and 515 s after (30 % less per step), engine at most 12.7 and 12.9 GB, 44 and 30 GB read; the last frame
against before 43.2 dB, the same video. Upscale × 2 (Real-ESRGAN, no attention): 20.7 and 21.9 s, 7.7 and 7.6 GB.

## 7p. Plans brought to the measurements (2026-10-28)

**SD 1.5.** With fused attention (7n) SD 1.5 used 3.7 GB at 512 px and 5.0 GB at 1024 px; the plan said 3.3 and 3.9.
Its activations at 1024 px are now 1.9 GB (were 0.8), and whether SD 1.5 (and SD 2) fits is judged at its own size
(512 and 768 px, `NATIVE_SIDE`), not at 1024 px: plan 3.6 GB at 512 px, 5.0 GB at 1024 px. It still fits an 8 GB Mac
(budget 4 GB) at 512 px, in 16 bit. A plan stores the size its activations are for (`activations_side`); older plans
without it are for 1024 px as before.

**ComfyUI.** Its jobs now report the plan of a model held whole in memory (the one that chooses SHARED or LOW_VRAM), so
the benchmark shows it beside the engine's peak; streamed models and videos report none. Against 7o at 1024 px:
Anima-Turbo 9.1 GB planned / 10.0 GB used, NetaYume v4 14.1 / 14.1–15.3, Pony V7 Q8 13.9 / 12.3–13.7.

**Left as they are.** Krea 2 tiled (+1.9 GB) and AuraFlow on Diffusers (+1.3 GB): a higher figure makes them or Pony V7
not fit 16 GB (7m). Qwen-Image 2.1 streamed (+2.7 GB): needs a streamed measurement of its own.

## 7q. FP8 files on ComfyUI (2026-10-28, M2 24 GB, torch 2.14.1)

The memory plan counts an FP8 safetensors file of a ComfyUI model as 16 bit. That is what the Mac holds: ComfyUI
loads FP8 weights in 16 bit where they fit (`unet_dtype`), MPS has no FP8 compute. Where 16 bit does not fit (more
parameters x 2 than 88 % of the memory less a reserve: Pony V7 in FP8 on 16 GB) ComfyUI keeps the weights in FP8 and
casts them per layer, which MPS cannot do. Anima-Turbo converted to FP8 and loaded as on a Mac too small for it: weights
in FP8 (3.0 GB), the first layer stops with "Undefined type Float8_e4m3fn". `vulkara_memory` now keeps such a model in
16 bit on MPS (same probe: bfloat16, 4.9 GB, runs): a Mac short of memory swaps instead of stopping the job.

## 7r. Stopping while SSD streaming is prepared (2026-10-28, M2 24 GB)

Writing the blocks into the SSD streaming cache (and unpacking a GGUF file for it) did not look at a stop: a job
stopped there said "Stopping" until the whole preparation was done. Chroma1 Flash streamed (VK_SSD_STREAMING=always,
empty cache), stopped at 21 % of the preparation: before 84.9 s from the stop to the end of the job (the preparation
went on, the model was loaded), now 0.0 s (it ends at the next block; the blocks written are written again next
time). Loading the checkpoint before the preparation (36 s here) still runs to its end.

## 7s. Qwen-Image 2.1 streamed with the 16 GB plan (2026-10-28, M2 24 GB, memory kept free 12 GB)

Benchmark, 1024 px, two pictures, Diffusers runtime, transformer streamed from the SSD, text encoder in 4 bit.

| Picture | s/step | whole | peak (engine) | plan | read from the SSD | swap |
| --- | --- | --- | --- | --- | --- | --- |
| 1st (text encoder quantized) | 40.7 | 10 971 s | 14.5 GB | 9.1 GB | 69.8 GB | 7.8 → 12.0 GB |
| 2nd (from the quantized cache) | 51.7 | 221 s | 11.8 GB | 9.1 GB | 37.4 GB | 7.3 → 8.5 GB |

The 16 GB plan quantizes the 8.8B text encoder to 4 bit (on 24 GB it stays in 16 bit), once per model: 10 766 s on the
CPU here, with the Mac swapping (12 GB kept free). The quantized copy is kept (`quant_cache`), the second picture
started generating within seconds. The peak of a cached run is 2.7 GB over the plan, as in 7m: the blocks streamed in
and read ahead are not in the plan. Left as it is until the streamed blocks are planned (16 GB still falls back to
streaming more of the model). Open: quantizing the text encoder took three hours on a Mac short of memory.

## 7t. Prompt embeddings kept on disk (2026-10-29, M2 24 GB, memory kept free 12 GB)

Benchmark, Qwen-Image 2.1, 1024 px, 4 steps, seed 12, Diffusers runtime, transformer streamed from the SSD, text
encoder in 4 bit. First run with an empty `prompt_cache`, then the app restarted and the same job again.

| Run | text encoder | generating | whole | peak (engine) | plan | swap at start |
| --- | --- | --- | --- | --- | --- | --- |
| empty prompt cache | loaded 8.6 s (+ 11 911 s quantized again, see below) | 2 354 s | 14 292 s | 14.5 GB | 9.1 GB | 6.7 GB |
| prompt from the cache | not loaded | 1 697 s | 1 711 s | 12.1 GB | 9.1 GB | 6.7 GB |
| 4 bit copy, empty prompt cache (after the fix) | from `quant_cache` and encoding: 2 586 s | 1 658 s | 4 264 s | 12.0 GB | 9.1 GB | 6.1 GB |

The second run never loads the text encoder: the embeddings (156 KB) come from
`<data>/prompt_cache/<sha256>.safetensors`, the kept blocks of the transformer stay in memory, the peak is 2.4 GB lower
and the picture is the same to the pixel. The seconds of generating differ by swap (the Mac swapped 6.7 → 11.4 GB), not
by the cache.

The first run quantized the text encoder again although its 4 bit copy was cached: loading int4 weights on the CPU made
optimum-quanto compile its C++ unpack kernel, which needs a compiler and fails under `Application Support` (torch
passes the `-L` path with its space unquoted); `quant_cache` then took the copy for broken and rebuilt it. Fixed: the
pure torch unpack that already served MPS now serves the CPU too (`quanto_mps.patch`, before every restore), and
`test_quant_cache` covers 4 bit and checks the kernel is never built. With the fix the third run loaded the 4 bit copy
(21.7 s alone in a probe, 368 int4 layers unpacked in torch on the CPU: 10.8 s of it) but stayed 2 586 s in *Loading
text_encoder* before generating: the time goes to encoding the prompt with the restored int4 encoder, not to loading.
Found and fixed in 7u: moving the int4 layers to the GPU repacked each of them (now 28.9 s instead of 2 586 s). This also hit 0.7.5 on 16 GB Macs: Qwen-Image
2.1's text encoder was quantized for hours on every engine start.

## 7u. int4 weights moved to the GPU (2026-10-29, M2 24 GB, memory kept free 12 GB)

Why encoding took 2 586 s in 7t: optimum-quanto stores int4 weights made or restored on the CPU in its TinyGemm layout
(meant for computing on the CPU); `.to("mps")` unpacks and packs every layer again. One layer of Qwen-Image 2.1's text
encoder (3584 x 18944, bfloat16, group 128):

| | to MPS | forward, 64 tokens | max. difference to the CPU result |
| --- | --- | --- | --- |
| TinyGemm on the CPU (before) | 20.7–21.8 s | 0.07–0.21 s | |
| plain packing on the CPU (after) | 0.04 s | 0.045 s | 0.008 of 2.8 (bfloat16 rounding) |

`quanto_mps.patch` keeps the plain packing on the CPU on Macs with MPS (nothing computes int4 weights on the CPU there).
The run of 7t again (Qwen-Image 2.1, 4 bit copy, empty prompt cache, new start):

| Run | *Loading text_encoder* (with encoding) | generating | whole | peak (engine) |
| --- | --- | --- | --- | --- |
| before | 2 586 s | 1 658 s | 4 264 s | 12.0 GB |
| after | 28.9 s | 1 677 s | 1 724 s | 11.8 GB |

The picture is the same to the pixel. It applies to every int4 component of the Diffusers runtime (16 GB plans), also
to one quantized freshly.

## 7v. Seams between VAE tiles of Qwen-Image (2026-10-29, M2 24 GB)

Qwen-Image 2.1 showed faint vertical streaks in plain areas (a sky at x 825 and 974 of 1024 px). They are the seams of
the VAE's tiles: its decoder tiles at 256 px with a stride of 192, so neighbours are blended over 64 px only (the
setting `tile_sample_min_size` VulKara capped before does not exist on this VAE). One latent of that picture decoded
in tiles against decoded whole (0–255 per channel, bfloat16):

| Tiles | strongest column | mean | memory of decoding | seconds |
| --- | --- | --- | --- | --- |
| 256 px, stride 192 (before) | 4.4 | 1.19 | 1.1 GB | 20 |
| 256 px, stride 128 | 2.8 | 0.91 | 1.15 GB | 40 |
| 256 px, stride 128, next tile whole 16 px before the end (16 GB plans) | 2.0 | 0.79 | 1.15 GB | 40 |
| 512 px, stride 384 | 2.1 | 0.46 | 3.3 GB | 18 |
| 512 px, stride 384, next tile whole 16 px before the end (where the plan has room) | 0.96 | 0.42 | 3.3 GB | 18 |
| whole, no tiles | 0 | 0 | 13.2 GB | |

The outermost pixels of a tile differ most from its neighbour, so the blend now reaches the next tile 16 px before the
overlap ends. 512 px tiles are used only where the plan leaves 2.5 GB beside denoising and the model is not streamed.
The real run of 7u (Qwen-Image 2.1, 1024 px, seed 12), sky x 700–1024, y 60–420, mean step between
neighbouring columns (the median column is 0.23):

| Run | strongest seam | peak (engine) | whole |
| --- | --- | --- | --- |
| 16 GB plan, before (7u) | 0.73 (x 825), 0.64 (x 974) | 11.8 GB | 1 724 s |
| 16 GB plan, 512 px tiles tried first | 0.78 (x 885) | 13.6 GB | 1 805 s |
| 16 GB plan, 256 px, stride 128, new blend | 0.47 | 12.1 GB | 1 757 s |
| memory kept free 8 GB (streamed, the same tiles) | 0.48 | 16.7 GB | 1 843 s |

At normal contrast the streaks are gone; boosted 4 times one faint seam is left. 512 px tiles were dropped for the
16 GB plan: 1.7 GB more and the seam only moved.

## 7w. Where the peak of a streamed Qwen-Image 2.1 picture lies (2026-10-29, M2 24 GB, memory kept free 12 GB)

The 16 GB plan of 7v plans 9.1 GB, the engine peaks at 12.1 GB. Whether decoding is the missing part: the same run
(prompt from the prompt cache, 9 of 32 blocks kept, 3.7 GB) with the footprint of the engine sampled about every 2 s
next to its log:

| Phase | footprint (sampled) |
| --- | --- |
| model loaded, before the first step | 9.9–10.1 GB |
| denoising, blocks streamed | 9.4–11.6 GB, swinging with the blocks in flight |
| VAE decoding in 256 px tiles (about 40 s) | 9.7 GB at its start, then 7.6 GB |
| after the picture | 6.6–7.1 GB |

Peak of the job (macOS's interval maximum): 12.1 GB, 1 863 s. Decoding is not the peak in the Diffusers runtime: its
tiles need about 1.1 GB, less than the denoising's activations it follows.

The gap was the plan itself: where a 16 GB plan keeps blocks and releases them while a new prompt is encoded
(`keep_plan`), it returned the streamed plan without them, so 9.1 GB was the encoding's peak and the 3.7 GB of kept
blocks were not counted while denoising (also not in the warning about free memory and the room for a ControlNet). Now
the plan counts them while denoising:

| Run (same picture) | planned | engine at most | whole |
| --- | --- | --- | --- |
| before | 9.1 GB | 12.1 GB | 1 863 s |
| after | 11.8 GB | 12.1 GB | 1 705 s |

The rest, 0.3 GB, is within what the blocks in flight swing by. Also seen: after the last step two blocks read ahead
for the next picture stay in memory (0.85 GB, until the next picture or the model is unloaded), and reading a block into
one buffer that the tensors view (no second copy) is faster (3 blocks 0.8 s instead of 1.4 s) but holds the same
memory; neither is changed.

## 7x. Prompt encodings of MLX models on disk (2026-10-29, M2 24 GB, memory kept free 12 GB)

On a 16 GB plan Z-Image, Krea 2 and Ideogram 4 on MLX drop their text encoder after encoding a prompt; another prompt
loads the whole model again. Their encodings (the entries of mflux's prompt caches) now go into the prompt cache on
disk as well (`prompt_cache.save_mlx`), so a prompt encoded before needs neither the text encoder nor a new load, also
after a restart. Z-Image Turbo (MLX, 8 bit, staged), 512 px, 9 steps, seed 5: prompt A, prompt B, A again, a restart
of the app, A again:

| Picture | cache off | cache on | read from disk (off / on) |
| --- | --- | --- | --- |
| A, first | 105.5 s | 104.2 s | 30.5 / 30.4 GB |
| B | 97.7 s | 97.8 s | 30.4 / 30.3 GB |
| A again (the model held B's prompt) | 98.7 s (loaded again) | 64.4 s (not loaded) | 30.4 / 0 GB |
| A after a restart | 104.7 s | 95.5 s (text encoder not run) | 30.5 / 23.2 GB |

Peaks 8.7–9.7 GB either way; the four pictures of A are the same to the pixel. Again after the review's fixes (keys per model as mflux's own: the size only for Ideogram 4): A again 61.6 s with nothing read, after a restart 96.4 s, the same pictures. One entry is about 80 KB at 512 px. Also
fixed: the key of what a staged model had encoded held neither the negative prompt nor the guidance, which Krea 2's
encodings depend on. Not done: a model loaded for a prompt from the cache still loads its text encoder (mflux loads
every part at once).

## 7y. Engines without a job, and after the app is gone (2026-10-29, M2 24 GB)

**Idle.** The engines kept their model after the last picture until the next job or the end of the app. Now they free it
after a time without a job (Settings → Engine, default 10 min). Z-Image Turbo (MLX, 512 px), then the footprint of the
engine processes every 30 s with the time set to 5 min:

| After the picture | engines' footprint |
| --- | --- |
| 0–4.5 min | 7 486 MB |
| from 4 min 54 s (freed) | 1 103 MB |

The next picture loads the model again (Z-Image Turbo 8 bit: 2–3 s from the file cache of macOS, 7x).

**After the app.** Whether engines outlive a crashed app (needed for a watchdog): a parent that starts an engine and
ends with `os._exit` (as a crash: the kernel closes its pipes). An idle Diffusers or MLX engine ends at once; an MLX
engine in the middle of a Z-Image picture at 1024 px ended 45 s later without a picture (its next progress line fails
on the closed pipe, the job ends, then the engine reads the closed stdin). The app told to quit ends both engines; the
ComfyUI engine stops its server when it ends. A watchdog thread would add nothing, so there is none.

## 7z. Qwen-Image 2.1 in stages instead of streamed (2026-10-29, M2 24 GB, memory kept free 12 GB)

Step 2 of the memory plan: on a 16 GB plan the prompt is encoded with the text encoder alone, then the transformer
stays whole in memory in 8 bit (no SSD streaming) beside the VAE. A probe with the engine's own loading
(`LoadedModel`, quantized caches), against the 16 GB plan's streamed run of 7w (16 bit, 9 blocks kept), the same
prompt, seed 12, 1024 px, 40 steps:

| | streamed, 16 bit (now) | in stages, 8 bit |
| --- | --- | --- |
| encoding a new prompt | text encoder 4 bit, kept blocks released | 30.6 s, peak 9.9 GB (text encoder alone) |
| loading the transformer | 11–16 s (streaming prepared) | 15–21 s from its 8 bit cache (each new prompt) |
| per step | about 41 s | about 44 s |
| 40 steps and decoding | 1 692 s | 1 781 s |
| peak while denoising | 12.1 GB | 10.5 GB |
| read from the SSD per picture | 382 GB | 0 |

The two pictures: 37.0 dB PSNR, mean difference 1.1 of 255; same composition, lighthouse and rocks, the person
slightly different and a small second figure missing in the 8 bit picture. Not faster on the M2 (quanto's int8 layers on
MPS cost what the SSD waits cost), but 1.6 GB less and no reads from the SSD.

Built in (`memory.fitting_plan`: before streaming, a big text encoder may go to 4 bit, then the denoiser makes room
while a new prompt is encoded). The engine on the 16 GB plan picks the text encoder in 8 bit (alone it fits); the
benchmark, the same prompt, a new prompt and then the same from the prompt cache:

| Run | phases | whole | engine at most | read from disk |
| --- | --- | --- | --- | --- |
| new prompt | text encoder 34.8 s, transformer 11.9 s, generating 1 790 s | 1 847 s | 12.2 GB (loading the 8 bit text encoder) | 20 GB |
| from the prompt cache | transformer 12.9 s, generating 1 813 s | 1 832 s | 9.9 GB | 9 GB |
| streamed before (7w, 7v) | | 1 705–1 863 s | 12.1 GB | 382–402 GB |

The two runs give the same picture to the pixel. Against the streamed one with its 4 bit text encoder: 26.3 dB, same
scene, the people on the rock placed differently (the 8 bit text encoder's prompt, not the transformer). `ACTIVATIONS_GB`
of Qwen-Image 2.1 is 2.8 now (was 3.0; 10.5 GB measured in stages): with 3.0 the plan missed the 16 GB budget by
0.15 GB.

## 7aa. MLX wired limit (2026-10-30, M2 24 GB)

Step 4 of the memory plan, measured only: `mx.set_wired_limit` set when the MLX engine starts, Z-Image Turbo, FLUX.2
[klein] 9B and Krea 2 Turbo through the benchmark, 1024 px, seed 12, the makers' steps. Limits: off, 68 % of the RAM
(16.3 GB) and MLX's recommended working set (17.75 GB; 17.8 is refused: "larger than the maximum working set size").
Whole picture, engine at most:

| Plan, round | limit | Z-Image Turbo | FLUX.2 [klein] 9B | Krea 2 Turbo |
| --- | --- | --- | --- | --- |
| 24 GB, 1 | off | 308 s, 13.5 GB | 196 s, 15.3 GB | 513 s, 14.5 GB |
| 24 GB, 1 | 16.3 GB | 486 s, 13.5 GB | 308 s, 15.2 GB | 917 s, 13.9 GB |
| 24 GB, 2 | off | 933 s, 13.4 GB | 562 s, 15.3 GB | 1 709 s, 14.6 GB |
| 24 GB, 2 | 17.75 GB | 913 s, 13.6 GB | 552 s, 15.1 GB | 1 672 s, 14.5 GB |
| 24 GB, 2 | 16.3 GB | 899 s, 13.6 GB | 611 s, 15.1 GB | 1 694 s, 16.3 GB |
| 16 GB (memory kept free 12 GB), 1 | off | 1 266 s, 9.5 GB | (Diffusers, streamed) | 2 000 s, 12.9 GB |
| 16 GB, 1 | 10.9 GB | 895 s, 9.6 GB | (Diffusers, streamed) | 1 675 s, 16.8 GB |
| 16 GB, 1 | 11.8 GB | 874 s, 13.8 GB | (Diffusers, streamed) | 1 663 s, 13.3 GB |

The Mac had 8–17 GB swapped out and other programs open (19–22 GB used): round 2 took three times as long as round 1
with the same settings. Within a round no limit is faster in all three models: in round 1 on 24 GB it was 50–80 %
slower, in round 2 within ±9 %, on the 16 GB plan 16–31 % faster but with up to 16.8 GB at most (over the plan). Swap
read during a picture: 0.2–2.6 GB without a limit, 0.04–0.4 GB with one in round 2, but there the run without a limit
came first each time (it pushed the other programs out). Not built in: no limit is measurably faster, and less swap is
not shown apart from the order. On the 16 GB plan FLUX.2 [klein] 9B went from MLX to Diffusers with streaming in every
run (MLX did not fit); there Diffusers used 17.7–21.1 GB at most, above the budget (streamed blocks queued on the busy GPU, 7ac).

## 7ab. Anima in ComfyUI: bfloat16 against float16 on MPS (2026-10-30, M2 24 GB)

MiaoMiao RealSkin (Anima, 2 B) at 1024 × 1536 with CFG 5 and 60 steps ran at 117–130 s per step: about two hours a
picture. Nothing in ComfyUI's path changed since 0.7.9. Anima-Turbo at 1024², 10 steps, CFG 1 took 140 s on
2026-10-04 and 151 s on 2026-10-19 (12–14 s per step), so the speed of the M2 has not dropped; a picture with CFG
(two passes) at 1.5 times the pixels is simply this slow. Where the time goes:

- ComfyUI picks bfloat16 for Anima (its first supported type, and MPS reports bfloat16 as supported). MPS on the M2
  computes it at half the speed of float16, at Anima's shapes (2 × 6144 tokens, 2048 wide, 16 heads of 128):

  | | matmul 12288 × 2048 × 8192 | attention 2 × 16 × 6144 × 128 |
  | --- | --- | --- |
  | float16 | 300 ms (1.37 TFLOPS) | 646 ms |
  | bfloat16 | 584 ms (0.71 TFLOPS) | 1 171 ms |

- The GPU was shared: over 60 s of a running picture ComfyUI got 46 % of the GPU time, the window server 26 % (Screen
  Sharing), the Claude app 26 %, other apps 13 %; the GPU stood at 95–100 % even without a picture.

Now ComfyUI on MPS runs a model in float16 where the model allows it and would get bfloat16 (`vulkara_memory`;
Anima, also Chroma and FLUX; Lumina 2, Z-Image, Qwen-Image and HiDream allow only bfloat16 and keep it). MiaoMiao,
the same prompt and seed:

| | bfloat16 | float16 |
| --- | --- | --- |
| 512 × 768, 8 steps | 21.2 s/step | 18.1 s/step |
| 1024 × 1536 | 117–130 s/step | 92 s/step |

The two 512 × 768 pictures: 23.6 dB, same composition and person. 60 steps at 1024 × 1536 stay at about 90 minutes
on this M2 with the GPU shared as above.

## 7ac. Streamed blocks waiting on a busy GPU (2026-10-30, M2 24 GB, memory kept free 12 GB)

FLUX.2 [klein] 9B through Diffusers on the 16 GB plan (23 blocks streamed, 9 kept, 4.5 GB; 1024 px, 4 steps, prompt
from the prompt cache) peaked at 17.7–21.1 GB in the runs of 7aa, planned 12 GB. A profiled run stayed at 13.1 GB
(peak on the GPU 8.4 GB): the profile waits for the GPU after every block. Without it Python runs ahead of the GPU
(MPS is asynchronous), and every block queued for computing holds its weights (a double block 0.87 GB) until it ran.
On a GPU busy with other programs (here a loop of float16 matmuls beside it, as Screen Sharing and other apps did) the
queue grew. Now a streamed block is loaded only when at most two before it still wait on the GPU (an MPS event after
each). The engine's footprint sampled every 0.5 s, the same picture:

| GPU shared with a busy program | footprint while denoising | engine at most | swap read | whole |
| --- | --- | --- | --- | --- |
| no bound (before) | 12.8–18.2 GB | 19.6 GB | 43.6 GB | 279 s |
| at most two blocks waiting | 12.2–13.9 GB | 14.3 GB | 0.5 GB | 225 s |

Faster too, as the Mac no longer swaps. The rest above the plan (12 GB) is the blocks in flight: the plan counts 15 %
of the model for them (2.7 GB), while three blocks of klein 9B in flight on the GPU and two read ahead come to more;
the plan counts them since 7ad.

## 7ad. The plan of a streamed FLUX.2 counts its large blocks (2026-10-30, M2 24 GB, memory kept free 12 GB)

After 7ac klein 9B on the 16 GB plan still peaked 2.3 GB above its plan: the plan counted 15 % of a streamed model
for the blocks in flight and the rest of the model, true for Qwen-Image 2.1 (60 blocks, 7w), but a FLUX.2 double block
is 4.8 % of the model and up to five are in flight (three on the GPU, two read ahead). Now the share is per family
(`memory.stream_resident_share`): 27 % for FLUX.2, 15 % for the others. The engine keeps 2 blocks (0.8 GB) instead of 9
(4.5 GB). The same picture as 7ac (1024 px, 4 steps, prompt from the prompt cache):

| | planned | engine at most | swap read | whole |
| --- | --- | --- | --- | --- |
| 15 %, 9 blocks kept, busy GPU (7ac) | 12.0 GB | 14.3 GB | 0.5 GB | 225 s |
| 27 %, 2 blocks kept, GPU free | 11.5 GB | 11.9 GB | 0.2 GB | 310 s |
| 27 %, 2 blocks kept, busy GPU | 11.5 GB | 10.6 GB | 0.1 GB | 237 s |

Within the plan now; reading 7 more blocks per step costs about 5 % (237 against 225 s under the same load; the run
with the GPU free was slower, the Mac was busy with other programs then).

## 7ae. ComfyUI drops the text encoder when memory runs short (2026-10-30, M2 24 GB)

Step 2 of the memory plan for ComfyUI. On the 24 GB Mac ComfyUI kept the text encoder through the whole picture
("0 models unloaded"): it frees cached node outputs only when less than 10 % of the RAM is left. NetaYume v4
(Lumina 2, Gemma 2 2B text encoder, 5.2 GB) peaked at 14.1 GB. The engine now starts ComfyUI with `--cache-ram` set
to the memory the app keeps free: below that ComfyUI drops the text encoder once the prompt is encoded (the
footprint falls from 5.7 to 2.0 GB before the model loads), and the plan counts ComfyUI's models staged, so Pony V7
Q8_0 on 16 GB stays whole in memory (SHARED) instead of loading piece by piece from the SSD (LOW_VRAM, 7h).

1024 px, the engine's footprint every 0.5 s with ComfyUI's log; first with 12 GB kept free on the 24 GB Mac (6 steps),
then with 8 GB wired by `mlock` as well, so that ComfyUI really has the memory of a 16 GB Mac (3 steps, as in 7h):

| | before | after |
| --- | --- | --- |
| NetaYume v4, 12 GB kept free | 14.1 GB, 30.8 s/step | 9.2 GB, 29.3 s/step (planned 11.6 GB) |
| NetaYume v4, 8 GB wired | 10.6 GB, 30.6 s/step, 6.1 GB read from swap, 155 s | 8.7 GB, 28.3 s/step, 2.1 GB, 136 s |
| Pony V7 Q8_0, 8 GB wired | LOW_VRAM: 64.7 s/step, 19.4 GB read from swap, 226 s | SHARED: 9.7 GB, 46.9 s/step, 4.6 GB, 185 s |

A new prompt loads the text encoder again (NetaYume 13 s, Pony 6 s); the same prompt again comes from ComfyUI's
cache of the encoded prompt. Not changed for MLX: freeing the model before decoding would not lower a job's peak, as
a Mac short of memory decodes in tiles (no visible difference, 7m) and then the denoising is the peak; the next
picture would have to load the model again.

## 7af. 0.7.11 on the Mac mini M4, 16 GB (2026-10-31, the user's benchmark, Hardware → Benchmark)

The first real 16 GB runs after 7ab–7ae (until now the 16 GB plan was simulated on the M2). 1024², the maker's steps;
engine = the engine's peak footprint, system = the Mac's memory in use at most:

| Model | Runtime | Steps | s/step | Whole | Engine (planned) | System | Swap added / read back |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CyberRealistic Pony v18 (SDXL) | Diffusers, 16 bit | 30 | 3.82 | 121 s | 8.8 GB (9.4) | 13.4 GB | 0 / 0.3 GB |
| NetaYume v4 (Lumina 2) | ComfyUI | 45 | 13.76 | 659 s | 10.8 GB (11.6) | 13.0 GB | 4.7 / 1.8 GB |
| MiaoMiao RealSkin (Anima) | ComfyUI, float16 | 30 | 11.67 | 409 s | 7.0 GB (9.1) | 12.7 GB | 0 / 0.3 GB |
| FLUX.2 [klein] 9B, prompt cached | Diffusers, streamed | 4 | 26.37 | 111 s | 10.5 GB (11.5) | 13.7 GB | 0.4 / 0.2 GB |
| FLUX.2 [klein] 9B, new prompt | Diffusers, streamed | 4 | 26.51 | 153 s | 10.6 GB (11.5) | 13.8 GB | 3.0 / 3.0 GB |

- Every engine stayed within its plan, also streamed klein 9B (7ad) and the ComfyUI models with `--cache-ram` (7ae).
- The M4 computes about twice as fast as the M2: NetaYume 13.8 against 28.3–29.3 s per step (7ae), klein 9B streamed
  26.4 against 54.3 (7ad), SDXL 3.8 against 5.0 (JuggernautXL, 7n).
- klein 9B waited 22–25 s of a picture for blocks from the SSD (62–76 GB read in 4 steps). For the second picture
  (new prompt, text encoder loaded in 35 s) other programs held 6.1 GB, only 9.9 GB were free for the planned 11.5:
  3 GB swapped, the app warned, the steps were as fast.
- NetaYume swapped 4.7 GB while loading (10.8 GB read from the disk), with the engine 0.8 GB under its plan: macOS
  and the other programs took the rest of the 16 GB.

## 7ag. MOSS-Image on ComfyUI 0.43 (2026-10-31, M2 24 GB)

Step 5 of the memory plan. MOSS-Image (OpenMOSS, 5B single-stream DiT, Qwen 3.5 9B text encoder, small FLUX.2 VAE,
Apache 2.0) runs on ComfyUI from 0.42 on; the runtime moved from 0.38.0 to 0.43.0 (only ComfyUI's own packages
changed in the lock). Comfy-Org's files: the transformer in int8 (5.4 GB), the text encoder in 4 bit weights (W4A8,
7.3 GB), on the Mac both computed by ComfyUI's emulated kernels. The maker's settings: Euler, 50 steps, CFG 3, shift
5, layer 22 skipped in the negative branch. 1024² unless noted, the GPU shared with other programs as in 7ab.

Which precision, ComfyUI alone (the same prompt and seed; the int8 file's layers compute in the model's type):

| File | Computed in | 512², 8 steps | 1024² |
| --- | --- | --- | --- |
| int8 (5.4 GB) | bfloat16 (ComfyUI's choice: MOSS-Image allows only bfloat16) | 21.6 s/step | 72.8 s/step |
| bf16 (10.2 GB) | bfloat16 | 15.0 s/step | 66.6 s/step |
| bf16 | float16 | 9.3 s/step | 41.2 s/step |
| int8 | float16 | | 48.9 s/step |

float16 against bfloat16 at 512²: 32.2 dB, the int8 file against the bf16 file 32.8 dB (both: same picture, text
alike). MOSS-Image's residual stream peaks at about 62,000 at 1024²–2048², float16 ends at 65,504; the first black
picture comes at 2560² (KBlueLeaf's measurements, MOSS-Image-FP16-fixed). The app's sizes end at 2048, so
`vulkara_memory` lets MOSS-Image compute in float16 on MPS: 48 instead of 73 s per step with the 5.4 GB file.

The app's benchmark (a sign with the words "VulKara Books"; 16 GB: 12 GB kept free and 8 GB wired, as in 7ae):

| | Steps | s/step | Whole | Engine at most (planned) | Swap added / read back |
| --- | --- | --- | --- | --- | --- |
| MOSS-Image, 24 GB | 50 | 47.7 | 2454 s (41 min) | 9.9 GB (9.2) | 0.1 / 0.8 GB |
| MOSS-Image, 24 GB | 8 | 47.6 | 458 s | 9.9 GB | 0.4 / 0.1 GB |
| MOSS-Image, 16 GB | 8 | 48.1 | 477 s | 8.4 GB (9.2) | 5.2 / 5.4 GB |
| MOSS-Image 8-step DMD, 24 GB | 8 | 24.4 | 268 s | 10.0 GB (9.2) | 0.7 / 0.3 GB |
| MOSS-Image 8-step DMD, 16 GB | 8 | 24.6 | 283 s | 8.4 GB (9.2) | 4.5 / 2.2 GB |

- The 50-step picture renders the sign letter for letter; float16 stayed finite through all steps.
- The 8-step version (lodestones' DMD distillation merged into the int8 file, Spectrallic): CFG 1, one pass per step,
  so half the time per step and a picture in 4½ minutes; the sign right as well.
- ComfyUI runs text encoders on the CPU on the Mac; MOSS-Image's encodes a new prompt (and the empty negative one) in
  about 50 s. Short of memory ComfyUI dropped everything after a picture (footprint 0.9 GB), so two new prompts in a
  row on 16 GB each loaded the encoder alone first, then the model: 8.4 GB at most, 160 s for 2 steps each.
- The plan counted the encoder and the model together (14 GB, "needs 19 GB" on 16 GB, the import refused). Now a
  ComfyUI picture is planned with them apart (as measured here and in 7ae): MOSS-Image 9.2 GB; on 16 GB NetaYume v4
  8.9 instead of 11.6 GB (measured 8.7), Pony V7 Q8_0 11.0 instead of 13.9 (measured 9.7). Video keeps both counted.
- The swap on 16 GB comes with the 8 GB wired on top of the other programs (19–20 GB in use on 24 GB without it).

The other ComfyUI models on 0.43, short runs against before: Anima Turbo 7.7 s/step (4 steps), NetaYume v4 29.6
(3 steps; 7ae 29.3–30.8), Pony V7 Q8_0 49.0 (3 steps; 7ae 44–47), Wan 2.2 I2V 14B 152.6 (832 × 480, 1 s, 4 steps; 7o
148.3), Upscale × 2 in 21 s.

## 7ah. MOSS-Image on the Mac mini M4, 16 GB (2026-10-31, the user's benchmark with the test build b875d85)

The 16 GB plan of 7ag on real hardware: MOSS-Image (int8 transformer, W4A8 text encoder), 1024², the maker's 50 steps
with CFG 3, two runs:

| Run | s/step | Whole | Engine (planned) | VulKara | System | Swap added / read back | Read from disk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 (ComfyUI started 5 s) | 36.97 | 1911 s (32 min) | 9.1 GB (9.2) | 9.5 GB | 13.7 GB | 3.0 / 1.5 GB | 11.4 GB |
| 2 | 36.92 | 1897 s | 9.1 GB (9.2) | 10.3 GB | 14.0 GB | 2.6 / 1.8 GB | 12.3 GB |

- The engine stayed within its plan (9.1 of 9.2 GB): ComfyUI held the text encoder and the model apart, as planned.
- The M4 needs 37 s per step against 47.7 on the M2 (7ag): a picture in 32 instead of 41 minutes, a smaller gain
  than the 2× of 7af.
- The swap (2.6–3.0 GB) came while loading, as with NetaYume in 7af.

## 7ai. Fibo 2.0 Edit Turbo on ComfyUI 0.43 (2026-10-31, M2 24 GB)

Step 6 of the memory plan. Fibo 2.0 (Bria AI, CC BY-NC 4.0): an 8B single-stream DiT with 44 blocks, Qwen3-VL 4B
reading the prompt and the pictures, the FLUX.2 VAE. Edit Turbo is its 4-step distillation without guidance; it edits
and also paints new pictures. Where it runs:

- **diffusers:** the runtime's 0.41 knows only Fibo-Edit 1.5 (SmolLM3 text encoder); `BriaFibo2Pipeline` came with
  0.42. Bria's repositories are gated (a form), our token got 403.
- **ComfyUI 0.43** (already shipped with 7ag) has Fibo 2.0 (`TextEncodeFibo2`); Comfy-Org's files are not gated:
  the transformer in int8 (8.4 GB), Qwen3-VL 4B in int8 (4.9 GB), the VAE (0.3 GB). Chosen for VulKara.
- **mflux 0.24** (2026-10-27) has it too; our MLX runtime has 0.23. Tried in a scratch venv below.

Which precision, ComfyUI alone (edit of a 1024² picture, 4 steps, same seed):

| Computed in | s/step | Whole | Peak (text encoder kept) |
| --- | --- | --- | --- |
| bfloat16 (ComfyUI's choice: Fibo 2.0 allows only bfloat16 and float32) | 110.7 | 516 s | 14.3 GB |
| float16 | 69.3 | 338 s | 14.7 GB |

float16 against bfloat16: PSNR 46.7 dB (mean difference 0.6 of 255), the same picture. float16 stayed finite at
1536² (text to image) and 1536 × 1024 (edit), the app's largest sizes for the model. `vulkara_memory` lets Fibo 2.0
compute in float16 on MPS.

The app's benchmark (test instance, M2 24 GB, memory kept free 8 GB; the lighthouse picture of the app's own tests):

| Job | Size | s/step | Whole | Engine at most (planned) |
| --- | --- | --- | --- | --- |
| Edit ("Make it a snowy winter night with a full moon") | 1024² | 74.9 | 353 s | 14.8 GB (12.1) |
| Masked edit (a cabin beside the tower) | 1024² | 75.1 | 352 s | 14.8 GB (12.1) |
| Text to image ("VulKara Books" sign) | 1024² | 35.4 | 181 s | 13.4 GB (12.1) |
| Text to image | 512² | 13.4 | 90 s | 12.4 GB (10.2) |

- An edit runs the picture's tokens beside the new ones (twice the sequence), so a step takes twice as long as one of
  text to image. The sign came out letter for letter at 4 steps.
- Masked edit: the masked part, grown by 1/48 of the shorter side (21 px at 1024), is greyed out as in training; the
  result goes back into the picture with a soft edge (blur 1/24, 42 px), the same edge as the Diffusers inpainting.
  Outside the grown mask no pixel changed (0 of 570,791 checked); at 2× zoom no seam.
- The text encoder runs on the CPU and is mapped from its file; at 1024² the step itself adds 5.2 GB over the loaded
  model (MPS keeps the step's buffers, 3.1 GB already at 512²).

**16 GB (12 GB kept free and 8 GB wired, as in 7ae):** ComfyUI dropped the text encoder as planned (9.1 GB after
loading the model), but the first step of an edit at 1024² grew it to 14.3 GB: 1,167 s for the first step, swapping.
The job was cancelled. The plan now counts 5 GB of activations for Fibo 2.0 (14.6 GB, needs 19 GB of memory; it was
12.1), so a 16 GB Mac is told before it starts; Recommended lists it for 20 GB.

**mflux 0.24 (scratch venv, mflux-community's 8-bit files, 13 GB):** the same edit at 1024² in 97–98 s per step (398 s
whole), at most 11.8 GB with `--low-ram` (18.6 GB without; MLX itself 10.3 GB). Slower than ComfyUI in float16 on the
M2, but within a 16 GB Mac's budget: the MLX runtime moved to mflux 0.24 for it (7aj).

## 7aj. The MLX runtime on mflux 0.24, Fibo 2.0 on 16 GB (2026-10-31, M2 24 GB)

mflux 0.24.0 (2026-10-27) runs Fibo 2.0 (and MOSS-Image). The MLX runtime moved from 0.23.0 to it; mflux 0.24 needs
Pillow 13, so Pillow went from 12.3.0 to 13.0.0 (12.3 was kept because 13.0.0 broke an import in mflux 0.23 on
Python 3.11; 0.24 imports and runs). Nothing else in the lock moved (torch 2.14.1, transformers 5.18.0, mlx 0.32.4).

The models the runtime ran before, one short picture each (512², the app's benchmark, memory kept free 8 GB; the
benchmark's s/step, the model loaded within the job):

| Model | Steps | s/step | Whole | Engine at most (planned) |
| --- | --- | --- | --- | --- |
| Z-Image Turbo (8 bit) | 4 | 17.7 | 70 s | 12.0 GB (12.7) |
| FLUX.2 [klein] 4B (8 bit) | 2 | 18.0 | 26 s | 10.5 GB (10.5) |
| ERNIE-Image Turbo (4 bit) | 3 | 8.5 | 57 s | 8.1 GB (9.3) |
| FLUX 3 Image Klein (MLX 6 bit, flux3-mlx) | 4 | 5.5 | 35 s | 11.8 GB (12.5) |
| Krea 2 Turbo (4 bit) | 2 | 12.7 | 42 s | 13.3 GB (13.0) |
| FLUX.1 dev (4 bit) | 2 | 41.8 | 55 s | 13.2 GB (13.2) |

All pictures as expected for so few steps (FLUX.1 dev after 2 of its 28 still dark). Ideogram 4 did not run: on this
Mac with 8 GB kept free its plan needs 26 GB, so the engine refuses it before loading, as before the update.

**Fibo 2.0 on MLX** (`fibo2_mlx`, mflux-community's 8-bit files, 13.4 GB; the weights load lazily, so on a small Mac
the text encoder is dropped before the transformer's come in; the plan counts 1.7 GB of activations):

| Job | Size | s/step | Whole | Engine at most (planned) |
| --- | --- | --- | --- | --- |
| Edit (the lighthouse, as in 7ai) | 1024² | 96.4 | 401 s | 11.1 GB (11.5) |
| Masked edit | 1024² | 96.5 | 397 s | 11.0 GB (11.5) |
| Text to image ("VulKara Books") | 1024² | 42.1 | 181 s | 10.9 GB (11.5) |
| Edit, 16 GB (12 GB kept free, 8 GB wired) | 1024² | 99.3 | 412 s | 11.0 GB (11.5) |
| Edit, installed from Hugging Face (Recommended) | 1024² | 96.3 | 397 s | 11.0 GB (11.5) |

- On 16 GB the edit runs within its plan, 3 % slower; 37 GB read from the disk (the text encoder, then the
  transformer, while other programs held 15.8 GB of the 24).
- About 30 % slower per step than ComfyUI in float16 (75 s, 7ai), which needs 14.5 GB: ComfyUI stays the choice from
  20 GB, MLX below. The masked edit is blended back as on ComfyUI (no pixel outside the grown mask changed).

## 7ak. MOSS-Image on MLX against ComfyUI (2026-10-31, M2 24 GB)

mflux 0.24 runs MOSS-Image in MLX, its Qwen 3.5 9B text encoder too (ComfyUI runs that on the CPU, about 50 s per new
prompt, 7ag). mflux-community's saved files (8 bit 14.0 GB, 4 bit 7.5 GB), mflux's command line with `--low-ram`, the
bookshop prompt at 1024², 6 steps (the first one with loading):

| Files | Computed in | s/step | Whole (6 steps) | Footprint at most |
| --- | --- | --- | --- | --- |
| 8 bit | bfloat16 (mflux) | 53.5 | 338 s | 14.6 GB |
| 4 bit | bfloat16 | 54.2 | 337 s | 8.2 GB |
| 8 bit | float16 (text encoder bfloat16), 4 steps | 54.7 | | 26.3 GB without `--low-ram` |
| 4 bit | float16, 4 steps | 54.1 | | 19.8 GB without `--low-ram` |

- On the M2 MLX takes 54 s per step against 47.7 with ComfyUI (int8 in float16, 7ag), whatever the bits or the
  precision: for 50 steps about 5 minutes more, against about 50 s saved per new prompt. Not worth a second way for
  MOSS-Image; the M4 (bfloat16 in hardware) was not measured.
- Fibo 2.0 on MLX in float16 likewise: 101.9 s per step against 96.4 in bfloat16 (7aj), so it stays in mflux's
  bfloat16.

## 7al. Fibo 2.0 with two pictures (2026-10-31, M2 24 GB)

Image to image takes up to three more pictures for Fibo 2.0 (*More pictures*; <image_2> to <image_4> in the prompt).
The lighthouse and the bookshop picture of the app's own tests, "Put the lighthouse from <image_1> as a small framed
painting in the shop window of <image_2>", 1024², 4 steps:

| Runtime | s/step | Whole | Engine at most (planned) |
| --- | --- | --- | --- |
| ComfyUI (int8, float16) | 125.7 | 565 s | 16.2 GB (14.6) |
| MLX (8 bit) | 166.2 | 675 s | 11.6 GB (11.5) |

- Both put the lighthouse as a framed picture into the shop window and kept the shop as it was.
- A second picture makes the sequence about half as long again: 1.7 times the step of a one-picture edit, and on
  ComfyUI 1.4 GB more than one picture (7ai), 1.6 GB over the plan, which counts one picture; on MLX 0.5 GB more. The
  plan counts further pictures since 7am; on 16 GB MLX still stays within the budget (12 GB).

## 7am. Fibo 2.0 with three and four pictures, the plan counting them (2026-11-01, M2 24 GB)

The edit of 7al with one and two more pictures (<image_3>: the 8-step MOSS-Image bookshop, <image_4>: the Z-Image
one), 1024², 4 steps, 8 GB kept free (ComfyUI also with 4 GB kept free). Both runtimes crop each further picture to
about 1 megapixel whatever its size (ComfyUI's `TextEncodeFibo2`, mflux's `Fibo2EditImages.trained_size`), so each
one costs about the same:

| Pictures | ComfyUI s/step | Whole | Engine at most | MLX s/step | Whole | Engine at most |
| --- | --- | --- | --- | --- | --- | --- |
| 1 (7ai, 7aj) | 74.9 | 353 s | 14.8 GB | 96.4 | 401 s | 11.1 GB |
| 2 (7al) | 125.7 | 565 s | 16.2 GB | 166.2 | 675 s | 11.6 GB |
| 3 | 191.0 (195.4) | 839 s (858) | 18.8 GB (18.9) | 245.1 | 989 s | 12.3 GB |
| 4 | 284.4 (275.6) | 1202 s (1179) | 19.2 GB (20.3) | 337.2 | 1355 s | 13.0 GB |

- A step grows faster than the pictures: four pictures take 3.8 times one picture's step on ComfyUI, 3.5 times on
  MLX.
- With three and four pictures ComfyUI already pages on the 24 GB M2: it read 27 to 53 GB from the disk (the weights
  again during the steps), so its peak is held down by the memory there is and its real need may be higher.
- The plan now counts each further picture: 2.2 GB on ComfyUI, 0.5 GB on MLX, enough for every peak measured
  (`reference_gb` in the registry). Checked in the app with four pictures and 1 step: ComfyUI planned 21.2 GB
  (measured 19.6), MLX 13.0 GB (12.5); a masked edit takes no further pictures and stays at 11.5 (11.1).
- On 16 GB (12 GB budget) four pictures on MLX are planned at 13.0 GB, over the budget; the job notes that it may swap
  when less than that is free when it starts.
- The results: all four put the lighthouse as a framed picture into a shop window. ComfyUI kept the shop of
  <image_2> and its sign; MLX took the shop and the sign of <image_3> ("VulKara Books" readable) and with four
  pictures put books on the sill.
- ComfyUI now notes a shortage too (as MLX did): with four pictures, 1 step and 8 GB held by another process
  (`memlock`), the job said "Only 7.0 GB of memory free for the planned 21.2 GB": 4592 s instead of 358 s, 618 GB read
  from the disk, peak 19.2 GB. One picture without the lock: 14.8 GB free for 14.6 planned, no note, 128 s (14.8 GB).

## 7an. Fibo 2.0 Dev on ComfyUI (2026-11-01, M2 24 GB)

Comfy-Org's `fibo2_dev_int8_convrot.safetensors` (8.4 GB) imported in the test instance like a user would (Models →
import from Hugging Face, `Comfy-Org/Fibo-2.0`, 12.7 GB with the text encoder and the VAE): recognised as Fibo 2.0
with the maker's 50 steps and guidance 5. Benchmark, 1024², memory kept free 8 GB, seed 12:

| Job | Steps | s/step | Whole | Engine at most (planned) |
| --- | --- | --- | --- | --- |
| Text to image ("VulKara Books" sign) | 4 | 71.3 | 340 s | 13.4 GB (14.6) |
| Edit ("Make it a snowy winter night with a full moon") | 4 | 147.3 | 646 s | 15.0 GB (14.6) |
| Text to image | 50 | 72.0 | 3643 s (61 min) | 13.4 GB (14.6) |

- Guidance runs two passes per step: a step takes twice as long as one of Edit Turbo (35.4 and 74.9 s, 7ai). With
  the maker's 50 steps a new picture takes about an hour, an edit about two hours.
- The edit's peak is 0.4 GB over the plan (guidance's second pass); text to image stays 1.2 GB under it.
- The pictures: at 50 steps the sign "VulKara Books" letter for letter, a detailed shop with readable small signs;
  already at 4 steps the sign was right and the edit kept the lighthouse (snow, full moon, beam).
- The benchmark's memory note came in all three jobs (8.6 to 14.4 GB free for 14.6 planned), and it was right:
  macOS moved 3.4 to 6.7 GB of other programs to the swap during each job (swap 6.6 to 13.3 GB in the first). The
  picture was not slower for it: what went to the swap was idle, the engine itself read no more than its model (14 GB
  for 4 steps). Compare 7am's four pictures with 14 GB missing: 13 times as slow, 778 GB read back from the swap.

## 7ao. Loading a checkpoint from the USB SSD against the internal SSD (2026-11-01, M2 24 GB)

Would a copy of the model on the internal SSD pay off (protoart-studio's `local_copy.py` claims "60-90 s from the disk,
3-10 s internal")? `safetensors.torch.load_file` in the diffusers runtime, then a copy of every tensor on the CPU, since
load_file only maps the file. One run each, file cache cold (0 % resident by mincore, 7 % for JuggernautXL external).
The full engine load, the move to MPS and the Mac mini were not measured.

| Checkpoint | Order of reading | USB SSD | Internal SSD | Saved |
| --- | --- | --- | --- | --- |
| JuggernautXL v7, 6.46 GB | file | 17.6 s | 9.9 s | 7.7 s |
| RedCraft Krea 2, 12.24 GB | file | 32.1 s | 22.0 s | 10.1 s |
| mopMix, 6.46 GB | random | 12.9 s | 9.7 s | 3.2 s |

Plain uncached reading is 0.81 GB/s from USB (0.92 in section 1, a different file) and 2.74 GB/s internally, but reading
through the mapped file stays at 0.56-0.66 GB/s even internally: the page faults limit it, not the disk. The internal
copy saves 3 to 10 s per cold load, a third of the time, not protoart's factor of 10; a model already in the file cache
gains nothing. The copy itself took 10.5 s (6.46 GB) and 19.6 s (12.24 GB) once.

## 7ap. Blocks read ahead after the last step (2026-11-01, M2 24 GB, memory kept free 12 GB)

7w saw that after the last step the two blocks read ahead for a further pass stay in memory until the next picture.
Now the step callback drops them after the last step (and after a stop), before decoding. FLUX.2 [klein] 9B streamed
through Diffusers on the 16 GB plan, Hardware → Benchmark, 1024 px, one run each; the footprint sampled every 0.5 s
(fpsample.py); the whole job includes loading.

| Run | whole | read per picture | engine at most | held after the picture (model loaded) | after the job |
| --- | --- | --- | --- | --- | --- |
| before | 226.7 s | 65.3 GB | 10.73 GB | 9.6 GB | 5.2 GB |
| after | 223.7 s | 64.1 GB | 11.08 GB | 8.6 GB | 3.2 GB |

1.2 GB less read per picture (two blocks of 9B in 16 bit) and 1 GB less held after the picture; the peak while
denoising is set by the blocks in flight, not by these two (the 0.35 GB difference of the peaks is one run against
one run). The 2 GB difference after the job was not looked into.

## 7aq. FLUX.2 [klein] 4B on the 16 GB plan (2026-11-01, M2 24 GB, memory kept free 12 GB)

Open since 7o: is klein 4B streamed on a 16 GB Mac? It is not: the plan takes transformer and text encoder in 8 bit
(9.5 GB planned) and the model runs whole. Hardware → Benchmark, Diffusers runtime, 1024 px, 4 steps, one run: 24.1 s
per step, 136 s whole (loading 28 s), engine at most 9.42 GB, 8.1 GB read; the plan held. Streaming stays for the 9B.

## 7ar. Stopping while the model loads (2026-11-01, M2 24 GB, memory kept free 12 GB)

7r left the checkpoint load before the streaming preparation running to its end after a stop. Now the reader thread
raises the stop inside the loading thread (PyThreadState_SetAsyncExc, between two tensors) while a model, its
denoiser or its text encoders load; caches are written whole or renamed into place, so a load broken off leaves
nothing half. Chroma1 Flash through Diffusers on the 16 GB plan (8 bit from the quantized cache on the USB SSD, the
denoiser streamed), cancelled 3 s after "Loading model", one run each:

| | from the cancel to the end of the job |
| --- | --- |
| before | 61.6 s (the checkpoint shards loaded to their end, 52 s, then the stop was seen) |
| after | 0.8 s |

Checked after: the same engine process painted the next picture (FLUX.2 [klein] 4B, 512 px, done in 32 s). A stop
while a step runs still ends with that step (klein 9B streamed: 60 s), as before. MLX and ComfyUI loads are not changed.

## 7as. What a ControlNet adds, and what the plan says (2026-11-01, M2 24 GB)

Open since 0.7.10: the ControlNet is not counted in a staged plan's encoding. Measured first what a ControlNet adds at
all. Hardware → Benchmark, Diffusers runtime, 1024 px, 4 steps, Canny from a picture, one run each; "planned" is what
the job reports (memory.peak_at), the room for the ControlNet is judged by controlnet_room (budget − denoise peak −
twice the activations).

| Job | planned | engine at most | note |
| --- | --- | --- | --- |
| Juggernaut XL (SDXL), 24 GB plan | 9.4 GB | 8.79 GB | |
| Juggernaut XL + ControlNet Union ProMax (16 bit, 2.5 GB), 24 GB plan | 9.4 GB | 11.97 GB | the ControlNet adds 3.2 GB: its weights and 0.7 GB activations, not the 5 GB (twice 2.5) the room check takes |
| Juggernaut XL + ControlNet, 16 GB plan (memory kept free 12 GB) | 9.4 GB | refused | "Not enough RAM for the ControlNet (2.5 GB, 1.2 GB in 8 bit)": the room is 12 − 9.4 − 5 < 0, yet 8.8 + 1.2 + 0.7 would fit |
| FLUX.1 [dev] + ControlNet Union Pro 2.0 (4.3 GB), 16 GB plan and 768 px on a budget of 16 GB | 12 / 15.9 GB | refused | the FLUX ControlNet never fits on this Mac under the rule; not measured |

The planned figure leaves the ControlNet out altogether (9.4 against 12.0 measured), and the room check counts its
activations at twice the model's where SDXL's ControlNet took 0.3 times. The encoding peak of a staged plan with the
ControlNet resident (the open point) could not be measured: no staged model with a ControlNet fits here.

Changed: the job's planned peak takes the loaded ControlNet (its weights at the bit size it got and half the model's
activations, `memory.CONTROLNET_ACTIVATIONS`), through the encoding of a staged plan too, and the room check judges by
that peak instead of twice the activations. The same jobs after:

| Job | planned | engine at most |
| --- | --- | --- |
| Juggernaut XL + ControlNet Union ProMax (16 bit), 24 GB plan | 12.65 GB | 12.17 GB |
| Juggernaut XL + ControlNet (8 bit, quantized once), 16 GB plan | 11.46 GB | 11.62 GB (budget 12) |

The 16 GB job runs now (80 s with the one-time quantizing, the picture follows the edges); the FLUX.1 ControlNet is
still refused here, its weights alone pass the room.

Also seen, FLUX.1 [dev] streamed (budget 16 GB, stream cache present): the engine's footprint reached 24.6 GB while the
model was prepared for streaming (86 s), before any step: the transformer is loaded whole in 16 bit before its blocks
go to the meta device. On a 16 GB Mac that load swaps. Release todo.

## 7at. The streaming preparation without the whole model (2026-11-01, M2 24 GB)

7as saw FLUX.1 [dev] streamed reach 24.6 GB before its first step. The cause: the M2 computes FLUX.1 in float16, the
file holds bfloat16, so loading the transformer whole for the cache check converted every tensor into RAM (24 GB);
klein 9B, computed in bfloat16, is only mapped and showed no spike. Now the stream cache also holds the weights outside
the blocks (rest.safetensors, 128 MB for FLUX.1), and a later load builds the model empty and reads only those; the
first use of a model (writing the cache) still loads it whole. FLUX.1 [dev] on a budget of 16 GB (memory kept free
8 GB), 768 px, 4 steps, one run each:

| Run | preparation | whole job | engine at most | read |
| --- | --- | --- | --- | --- |
| first use (cache written, rest.safetensors added) | 100.2 s | 205.6 s | 23.53 GB | 101.6 GB |
| from the cache | 8.1 s | 115.5 s | 11.02 GB (planned 15.9) | 77.8 GB |

Existing caches get rest.safetensors at their next load (that load is still the whole one). On an M4, which computes
in bfloat16, the first load maps the file and does not spike; a 16 GB M1 or M2 swaps once per model.

## 7au. Chroma1 Flash in 8 and 16 bit (2026-11-01, M2 24 GB)

Open since 0.7.9: whether Chroma should run in 8 bit or 16 bit. Hardware → Benchmark, Diffusers runtime, 1024 px, 12
steps, seed 7, two pictures per route; the route follows the memory kept free (Settings → Engine), the plan picks it:

| Route (memory kept free) | plan | s/step (1st, 2nd picture) | engine at most | read per picture | picture |
| --- | --- | --- | --- | --- | --- |
| 8 bit whole, text encoder resident (4 GB) | 18.0 GB | 52.8, 49.3 | 17.4 GB | 69, 53 GB | A |
| 8 bit in stages, text encoder per new prompt (8 GB, the default here) | 15.5 GB | 42.6, 41.5 | 11.1 GB | 14, 0.3 GB | A, to the pixel |
| 16 bit streamed from the SSD, 5 blocks kept (12 GB) | 11.5 GB | 35.2, 63.3 | 17.3 GB first use (loaded whole for rest.safetensors, 7at), 8.0 GB then | 197, 178 GB | B, 30.3 dB to A |

8 bit whole was the slowest and held 17.4 GB: the Mac (24 GB) swapped under it. 8 bit in stages gives the same
picture, a fifth faster, with 11 GB. 16 bit streamed reads 180–200 GB per picture; its second picture was slower than
its first (the USB SSD's reading varies), and the picture differs: the same shop, lamps and open books, the wall left of
the window shows shelves of books in 16 bit and ivy in 8 bit, the ceiling lamps differ. Neither is wrong; 8 bit rounds,
the difference is in details the prompt leaves open. Conclusion: 8 bit in stages, as the plan picks it with 8 GB kept
free, is the route for this Mac; nothing changed.

## 7av. MOSS-Image: layouts, image to image, LoRAs (2026-11-01, M2 24 GB)

Open since 0.7.10. MOSS-Image 8-step (DMD), ComfyUI runtime, 768 px, 8 steps, memory kept free 8 GB, one run each.

- **Layout as the prompt.** The JSON ComfyUI's *MOSS-Image Layout Prompt* node writes (`summary.caption`, `items` with
  `label`, `caption`, `text`, `bbox` as [top, left, bottom, right] in pixels from the centre, `bbox_coord_space`
  "abs_centralized", `bbox_format` "yxyx"), pasted as the prompt, needs nothing of the app: a bakery poster put
  "FRESH BREAD" in the top box, the loaf in the middle one and "baked every morning" in the bottom one. 210.8 s whole.
- **Image to image** through the general path (the picture encoded by the VAE, denoised from strength 0.6): the shop,
  its sign and door stay, the sign's text changes (the model has no image input of its own; ComfyUI's documentation
  describes the same as a refinement pass). 14.7 s per step, 186 s whole, 8.6 GB (planned 8.1). The spec's `img2img`
  flag was all that hid it.
- **LoRAs.** ComfyUI 0.43 maps a MOSS LoRA's keys (`diffusion_model.layers.N.proj.q`, `lora_unet_layers_N_proj_q`, …)
  onto the fused q/k/v files VulKara uses (comfy/lora.py). The app's LoRA import did not know the family: now a rule
  for `layers_N_proj_(q|k|v|qkv|o|ffn_up_gate|ffn_down)` and `shared_block_modulation`, the metadata name "moss-image"
  and the Hugging Face bases openmoss-team/moss-image, comfy-org/moss-image. nynxz's destripe LoRA (1.9 MB, Apache 2.0,
  extracted from SFT minus Base) imported through the app as *LoRA for MOSS-Image*; a poster without and with it:
  14.6 s per step both, the pictures differ (31.0 dB), the composition stays. An Anima LoRA on MOSS-Image is refused
  with the family message, as before.

Public MOSS LoRAs are few as yet (the destripe one, a 4-step LoRA in diffusers' names, lodestones' DMD already merged
into the 8-step model); ComfyUI's edit LoRA node (TextEncodeMOSSImageEdit, references) waits for a public edit LoRA.

## 7aw. ERNIE-Image's prompt enhancer (2026-11-01, M2 24 GB)

Open since 0.7.1: the repository's prompt enhancer (pe/, Ministral 3 3B, 7.66 GB in bfloat16) as an option. Run with
mlx_lm as diffusers' pipeline runs it (the user message is JSON with the prompt and the size; its chat template holds the
instruction, in Chinese; temperature 0.6, top-p 0.95, seeded with the job's seed). ERNIE-Image Turbo (MLX, 4 bit), 1024
px, 8 steps, seed 11, memory kept free 8 GB; the helper downloaded through the app in 107 s.

| Picture | enhancer | s/step | whole job | engine at most |
| --- | --- | --- | --- | --- |
| with the enhancer | 65 s, 383 characters | 45.6 | 373 s | 10.6 GB |
| with it again (same prompt and seed) | 53 s, the same 383 characters, the same picture to the pixel | 45.7 | 371 s | 9.5 GB (the model was unloaded for the enhancer: memory short) |
| without | – | 40.1 | 332 s | 9.0 GB |

The enhancer writes Chinese whatever the prompt's language (its instruction is Chinese; ERNIE reads both): "这是一张高分辨率的
自然风光摄影作品，呈现了一座灯塔矗立在海岸岩石上的黄昏景象 …" (a high-resolution landscape photograph of a lighthouse on
coastal rocks at dusk, the tower of weathered grey stone, a beam to the upper left, wet rocks, a tidal flat mirroring
the sky, a sky from orange and pink to deep blue, no text). The picture follows it: the beam, the wet flat with pools,
the colour gradient; without the enhancer a plainer dusk. The steps take 14 % longer with the long prompt. Not measured:
a 16 GB Mac (the enhancer alone holds 7.7 GB; the image model is unloaded first there) and 4 bit for it.

Since 2026-11-02 the enhancer is instructed in English and writes English (the user asked for a readable description);
the picture of the same prompt and seed is then another one.

## 7ax. LoRAs for Fibo 2.0 (2026-11-02, M2 24 GB)

Open since 0.7.10 ("no LoRAs yet"). Public LoRAs for Fibo 2.0 come in two layouts: diffusers' (peft, to_q / to_k /
to_v, w1 / w3) and ComfyUI's, fused for Comfy-Org's repacked files (attention.qkv, feed_forward.w13 with the hidden
width 9536 padded to 9728, attention.out, to_kv). ComfyUI 0.43 maps neither onto the other, and mflux maps diffusers'
names only; VulKara's import did not know the family (3584-wide layers under NextDiT's names). Now the import tells a
Fibo 2.0 LoRA by its width, its perceiver and cross-attention layers or the fused w13, the metadata and the Hugging
Face bases; the ComfyUI engine fuses diffusers' layout once (the rank stacked, alpha times the parts), the MLX engine
splits ComfyUI's once. axiomofmind's anime LoRA (a 400-step pilot, both files, base Fibo-2.0-dev) imported through the
app as *LoRA for Fibo 2.0*; 768 px, seed 5, strength 0.9, the trigger word in the prompt, memory kept free 8 GB:

| Runtime, model | LoRA file | s/step | engine at most | picture |
| --- | --- | --- | --- | --- |
| ComfyUI, Fibo 2.0 Dev int8, 10 steps, guidance 5 | – | 45.5 | 12.3 GB (planned 12.4) | A |
| ComfyUI | diffusers' layout, fused by VulKara (no key skipped) | 43.1, 45.1 | 13.0, 13.3 GB | 9.5 dB to A |
| MLX, Fibo 2.0 Edit Turbo 8 bit, 4 steps | – | 22.7 | 10.3 GB (planned 10.8) | B |
| MLX | ComfyUI's layout, split by VulKara, every layer placed (mflux: "all LoRA weights applied") | 25.7 | 11.3 GB | 9.6 dB to B |

The LoRA changes both pictures (another composition, the same woman reading at a café window); its seinen style shows
little, as its card's examples use Fibo's structured JSON prompts with the trigger in style_medium. The first MLX run
left 27 keys unplaced (cross_attention.to_out named without diffusers' ".0"), fixed before the figures above. The
fused file holds 0.5 to 1 GB more while loading on ComfyUI (13.0 and 13.3 against 12.3 GB).

## 7ay. Wan 2.2 I2V 14B, clips of one to five seconds (2026-11-02, M2 24 GB)

Open since 7o (one second only). Wan 2.2 I2V 14B as the app installs it (QuantStack's Q4_K_M GGUF of both experts,
9.65 GB each, the lightx2v 4-step LoRAs, UMT5-XXL in FP8, the Wan 2.1 VAE), ComfyUI in LOW_VRAM mode (7h), the text
encoder dropped after the prompt (7ae), 832 × 480, 4 steps, guidance 1, seed 3, image to video from the lighthouse
picture, memory kept free 8 GB. Wan takes 4n + 1 frames at 16 fps, so the slider's seconds become 13, 29, 45 and 77
frames (0.81 to 4.81 s of film). One clip per length, the engine's footprint and disk reads from the job:

| Length | Frames | s/step | whole clip | per second of film | engine at most | read from the SSD |
| --- | --- | --- | --- | --- | --- | --- |
| 1 s | 13 | 140.3 | 486 s (8.1 min) | 598 s | 7.3 GB | 27 GB |
| 2 s | 29 | 293.9 | 959 s (16.0 min) | 529 s | 8.3 GB | 32 GB |
| 3 s | 45 | 1071.2 | 3134 s (52.2 min) | 1114 s | 8.9 GB | 49 GB |
| 5 s | 77 | 2155.0 | 6601 s (110.0 min) | 1372 s | 10.0 GB | 58 GB |

Against 7o the one-second clip holds 7.3 instead of 12.7 to 12.9 GB (the text encoder is dropped, 7ae) at the same
speed (140 against 148 s per step). Memory grows little with the length (2.7 GB from 1 to 5 s); time grows faster than
the frames: a step takes 2.1 times longer from 1 to 2 s, 3.6 times from 2 to 3 s and 2.0 times from 3 to 5 s, as the
attention over the frames grows with the square of the tokens. Why the step from 2 to 3 s costs more than the square
is open: ComfyUI's step log is not kept, and the footprint sampler of this run watched the Diffusers engine only.
The five-second clip is 1.5 MB, every clip plays as expected (ffprobe: 832 × 480, 16 fps, 13 / 29 / 45 / 77 frames).

The plan on disk (written at the import of 10 October, when ComfyUI held both experts whole) says 17.9 GB at the peak
and 23 GB of RAM at least, and the curated list asks for 24 GB; a job reports no plan for a video (7p). Measured, the
whole route stays at 10 GB on a 24 GB Mac up to five seconds; the app refuses the import on a 16 GB Mac
(`tooLittleRam`), and LOW_VRAM reads the experts from the SSD per step (27 to 58 GB per clip).

**The 16 GB simulation** (the same day, 12 GB kept free and 8 GB wired by `mlock` as in 7ae, the swap already at
6.3 GB from other programs; the ComfyUI processes' footprint every 0.5 s, the swap every 10 s):

| Length | s/step | whole clip | ComfyUI at most | read from the SSD | swap in use |
| --- | --- | --- | --- | --- | --- |
| 1 s | 205.6 | 694 s (11.6 min) | 6.0 GB | 65 GB | 6.3 → 10.1 GB |
| 5 s | – | ended after 7 min | 8.7 GB | – | 10.1 → 21.3 GB |

The one-second clip is made (13 frames, the same length as on 24 GB) at 47 % more per step, reading 65 instead of
27 GB: the experts' file pages no longer stay in the file cache between the steps. The five-second clip drove the swap
to 21 GB within four minutes of denoising; at 09:47 macOS sent its memory-pressure notification and the app's GPU
process ended (Electron: "GPU process exited unexpectedly: exit_code=15", the network service with it), the window was
lost and the queue could no longer be followed, so the run was stopped. Whether ComfyUI would have finished the clip
is not known. Wan 2.2 14B stays a 24 GB model in the curated list: a 16 GB Mac makes a one-second clip in LOW_VRAM,
but longer clips push everything else into the swap.

## 7az. The memory note between 6 and 14 GB short (2026-11-02, M2 24 GB)

For the release todo "grade the memory note": up to 6 GB short the picture was as fast (7an, 7af), 14 GB short made
it 13 times slower (7am); nothing in between. NetaYume v4 (Lumina 2, ComfyUI, the text encoder dropped after the
prompt), 1024 px, 3 steps, memory kept free 8 GB, through Hardware → Benchmark, which records the note, the swap and
the reads; memory wired by `mlock` in 6 to 7.5 GB pieces (one piece of 17.9 GB was refused) so that other programs
could not give it up. "Short" is the planned 14.1 GB less what was free at the start (the note's figures):

| Wired | Free at the start | Short | s/step | whole picture | swap | read back from the swap | read from the disk | engine at most |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 GB | 8.4 GB | 5.7 GB | 29.1 | 135 s | 6.5 → 8.2 GB | 0.1 GB | 11.1 GB | 9.2 GB |
| 7.5 GB | 4.5 GB | 9.6 GB | 29.3 | 137 s | 8.1 → 13.1 GB | 1.4 GB | 12.3 GB | 8.7 GB |
| 0 GB (17.9 GB refused) | 9.0 GB | 5.1 GB | 29.0 | 131 s | 11.7 → 11.8 GB | 1.3 GB | 13.0 GB | 10.6 GB |
| 12 GB (two pieces) | 3.0 GB | 11.1 GB | 412.0 | 1221 s | 10.2 → 16.3 GB | 244.9 GB | 90.4 GB | 7.8 GB |

Up to 9.6 GB short the picture stays as fast: macOS moves other programs to the swap (5 GB in the second run) and
the engine reads back little. At 11.1 GB short, with 12 GB that could not move, the picture took 14 times as long
and read 245 GB back from the swap (7am: 14.2 GB short, 13 times). The cliff lies between 9.6 and 11.1 GB on this Mac
with these other programs; what decides is whether the shortage can be covered by idle programs, which the app cannot
see. Grading proposed from this: no note up to 2 GB short (the measurement's noise), a mild note up to 8 GB, a strong
one above (the 9.6 GB run would get a strong note although it was fast: the margin below the cliff).
On the 16 GB Mac mini the mild grade was wrong at 6.3 GB short (7ba: 18.9 GB read back from the swap, the picture
slower than on the M2): the thresholds of a 24 GB Mac do not carry over to 16 GB.

## 7ba. The test build of 2026-11-02 on the Mac mini M4, 16 GB (2026-11-02, the user's benchmark)

Hardware → Benchmark with the test build d10c0ab+ (the memory note in two grades, 7az, and everything before it), the
maker's steps; engine = the engine's peak footprint, VulKara = the app with its engines, system = the Mac's memory in
use at most:

| Model | Runtime | Size, steps | s/step | Whole | Engine (planned) | VulKara | System | Swap added / read back | Read from disk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ERNIE-Image Turbo | MLX, 4 bit | 1024², 8 | 27.98 | 262 s | 8.7 GB (11.2) | 9.9 GB | 13.1 GB | 0.7 / 0.2 GB | 22.1 GB |
| Juggernaut XL v7 (SDXL) | Diffusers, 16 bit | 1024², 35 | 3.85 | 164 s | 8.9 GB (9.4) | 10.9 GB | 13.8 GB | 4.1 / 2.2 GB | 7.4 GB |
| Fibo 2.0 Edit Turbo | MLX, 8 bit | 768², 4 | 28.47 | 132 s | 10.2 GB (10.8) | 13.6 GB | 14.0 GB | 7.6 / 18.9 GB | 20.3 GB |

- Every engine stayed within its plan. ERNIE-Image: 28.0 against 40.1 s per step on the M2 (7aw, without the
  enhancer); SDXL 3.85 against 5.0 (7n), as in 7af.
- **Fibo 2.0 Edit Turbo was slower than on the M2** (28.5 against 22.7 s per step at 768², 7ax) although the M4
  computes faster: the job started with 4.5 GB free for the planned 10.8 (6.3 GB short, other programs held 11.5 of
  the 16 GB), 7.6 GB went to the swap and 18.9 GB were read back from it. The note said "macOS moves other programs
  to the swap, the picture is usually as fast" (the mild grade of 7az, measured on the 24 GB Mac): on a 16 GB Mac what
  the others hold is largely macOS itself and cannot move, so the engine's own memory swapped. 7af had the same Mac
  1.6 GB short (klein 9B) as fast as ever; the cliff on 16 GB lies between 1.6 and 6.3 GB short, not at 10 GB.
- The MOSS-Image rows of the same list are the runs of 7ah (build b875d85).

## 7bb. The tip pictures, and Chroma's prompt mask (2026-11-02/03, M2 24 GB)

The picture pairs of the Tips page (a plain prompt against the tip's prompt, the same model, seed and the maker's
settings), made in the test instance with the user's models, runtime auto and no memory reserve (the Ideogram runs
had been refused with 8 GB reserved: a 26 GB plan). Engine = the engine's peak, as the queue reports it:

| Model | Runtime | Size, steps | s/step (plain / tip) | Engine (planned) |
| --- | --- | --- | --- | --- |
| epiCPhotoGasm (SD 1.5) | Diffusers, 16 bit | 512², 20 | 0.71 / 0.69 | 3.7 GB (3.6) |
| Juggernaut XL v7 (SDXL) | Diffusers, 16 bit | 512² / 1024², 30 | 1.18 / 4.80 | 8.8 GB (9.4) |
| SD 3.5 Medium | Diffusers | 768², 40 | 8.35 / 8.65 | 15.0 GB (13.8) |
| FLUX.1 dev | MLX, 4 bit | 768², 20 | 23.5 / 22.5 | 13.1 GB (12.8) |
| FLUX.2 [klein] 4B | MLX, 8 bit | 768², 4 | 15.4 / 11.8 | 10.5 GB (11.8) |
| Chroma1 Flash (boolean mask, below) | Diffusers, 8 bit | 768², 12 | 20.9 / 32.0 | 12.3 GB (16.9) |
| Qwen-Image 2.1 | Diffusers, streamed | 1024², 40 | 44.5 / 43.0 | 17.5 GB (14.4) |
| Z-Image Turbo | MLX, 8 bit | 768², 9 | 28.4 / 36.9 | 12.2 GB (13.6) |
| Krea 2 Turbo | MLX, 4 bit | 768², 8 | 30.9 / 30.0 | 15.6 GB (13.4) |
| Ideogram 4 | MLX, 4 bit | 768², 20 | 99.6 / 93.7 | 17.0 GB (17.2) |
| ERNIE-Image Turbo (the second with the enhancer) | MLX, 8 bit | 768², 8 | 60.8 / 48.5 | 16.0 GB (15.4) |
| MOSS-Image 8-step DMD | ComfyUI | 768², 8 | 14.3 | 9.7 GB (8.1) |
| Wan 2.2 I2V 14B, 1 s | ComfyUI | 832 × 480, 4 | 165 | 7.3 GB |
| FLUX 3 Image Klein (the second with the upsampler) | MLX, 6 bit | 768², 16 | 12.6 / 13.9 | 11.9 / 14.7 GB (12.5) |
| Anima-Turbo | ComfyUI | 1024², 10 | 7.8 / 7.8 | 10.0 GB (9.1) |
| NetaYume v4 (Lumina 2) | ComfyUI | 768², 40 | 30.1 / 28.9 | 15.3 GB (14.1) |
| AuraFlow v0.3 (the 24 GB plan, below) | Diffusers, 16 bit | 1024², 50 | 73.4 / 71.7 | 18.7 GB (18.7) |
| FLUX.1 dev, Flux Skin Detailer DoRA at 0.7 (the second) | MLX, 4 bit | 768², 20 | 31.6 / 24.8 | 15.3 / 13.3 GB (15.3 / 12.8) |

- **Chroma's short prompts came out as noise.** *a fox* gave a grid of noise at 512 and 768 px (the same picture on a
  second run), *a red fox, photo* half noise with the ghost of a fox, *a red fox in a forest* and the tip's sentence a
  clean picture. diffusers 0.41.0 builds Chroma's prompt mask as 0/1 floats (`pipeline_chroma.py`, `_get_t5_prompt_embeds`)
  and the transformer hands it to `scaled_dot_product_attention`, which adds a float mask instead of applying it: the
  padding is attended and drowns a short prompt (huggingface/diffusers issue 12116; its fix 12263 of 2025-09-29 was
  undone by PR 12508 of 2025-10-27, and main still has the float). The engine now wraps the pipelines' mask helper to
  return booleans (`_chroma_bool_masks`, on the three Chroma pipeline classes, so derived pipelines and cached
  embeddings are covered). With it *a fox* shows a fox, still with patches and pseudo-text (two words stay thin for
  the distilled Flash), and the sentence keeps its composition (mean difference 7 of 255 in grey). The pictures of the
  results page and of 7ag–7ba were made with the float mask; their prompts were long enough.
- **Peaks above the plan:** Qwen-Image 2.1 at 1024² 3.1 GB (17.5 against 14.4), Krea 2 at 768² 2.2 GB (15.6 against
  13.4), SD 3.5 Medium 1.2 GB, Chroma with the float mask 1.6 GB (17.1), MOSS-Image 1.6 GB. Open: the plans of Qwen
  (streamed, 1024 px) and Krea 2 undercount by 2–3 GB on this Mac.
- Ideogram 4 at 768² runs at 94–100 s per step on MLX (the 512² benchmark of 7p: 29 s), 17.0 GB; its typography
  prompt needed the subject first: *tall condensed black letters* became a giant garbled block over the whole bag with
  seeds 7 and 8, *bold black serif letters* on a bag named first came out right.
- Wan 2.2 at one second (13 frames) moves the same with a still-image prompt and with a motion prompt (mean frame
  difference 8 of 255 between the two clips' last frames): the motion prompt needs the longer clip to show.
- **AuraFlow's 24 GB plan is slower than its 16 GB plan.** With 24 GB the engine keeps the transformer in 16 bit
  (18.7 GB planned, 18.7 measured) and the queue reports about 600 GB read per picture: the Mac re-reads the weights
  every step, 72–73 s per step at 1024² against 44 s with the 8 bit transformer of the 16 GB plan (7j, 9.8 GB). Short
  check at 1024², 4 steps, seed 7, the same app (a scratch manifest asking for q8, the cached q8 transformer):

  | Transformer | s/step | read during the job | peak (plan) |
  | --- | --- | --- | --- |
  | 16 bit (the 24 GB plan) | 77.6, again 81.0 | 74.8, 82.9 GB | 18.7 GB (18.7) |
  | 8 bit | 46.4 | 10.1 GB | 16.5 GB (12.2; the first job after the 16 bit model, which it unloads) |

  8 bit is 1.7 times as fast: the 16 bit weights sit 0.5 GB under the budget (19.2 GB) and are read again every step
  (about 19 GB per step). Now "auto" keeps a 16 bit denoiser only with 2 GB of room under the budget
  (`FULL_PRECISION_MARGIN_GB`; not for a streamed denoiser, not when a level is asked for). AuraFlow's own model on
  24 GB afterwards: 8 bit transformer, 16 bit text encoder, 46.3 s per step, 12.0 GB read, peak 12.8 GB (plan 13.3).
  Of the user's diffusers models the margin moves only AuraFlow; Z-Image Turbo as a diffusers repo already ran in 8 bit
  in the engine (34–38 s per step at 1024², 12.7 GB, plan 14.9).

## 7bc. The test build of 2026-11-03 on the Mac mini M4, 16 GB (2026-11-03, run over SSH)

The test DMG of 19:03 (contains the Chroma mask fix and the English ERNIE enhancer) started from the mounted image with
its own profile, the user's models and helpers on the external disk, one job after another through the queue:

| Check | Model, runtime | Size, steps | s/step | peak (plan) | result |
| --- | --- | --- | --- | --- | --- |
| ControlNet (Canny 0.7) on the 16 GB plan | Juggernaut XL v7, Diffusers 16 bit | 1024², 35 | 5.97 | 11.6 GB (11.5) | follows the edges; refused before 7as |
| Fibo LoRA (anime, 0.9) | Fibo 2.0 Edit Turbo, MLX 8 bit | 1024², 4 | 29.6 | 11.7 GB (11.5) | the LoRA's style clearly |
| ERNIE with the enhancer | ERNIE-Image Turbo, MLX 4 bit | 1024², 8 | 29.2 | 9.5 GB (11.2) | English caption ("A majestic lighthouse stands …") |
| ERNIE without | as above | 1024², 8 | 28.4 | 9.0 GB (11.2) | |
| FLUX.2 [klein] 4B | MLX 4 bit | 1024², 4 | 16.3 | 11.4 GB (9.9) | a fox with one hind leg too many (seed 7) |
| Chroma, two words (*a fox*) | GonzaLomo Chroma, Diffusers 16 bit streamed | 768², 30 | 38.8 | 12.4 GB (11.5) | a fox, no noise (oversaturated: the fine-tune at guidance 4) |

Cancel, the same build: Z-Image Turbo on MLX after the first step ended 45 s later (MLX looks between two steps), FLUX.2
[klein] 4B while loading 1 s, Juggernaut XL on Diffusers 5 s, Anima on ComfyUI 6 s.

From the user's own session log on the Mac mini (build of 2026-11-02): Z-Image Turbo on MLX, 8 bit, 1024², 126 s per
step (17 and 18 minutes per picture) with MLX's peak at 25.1 and 25.6 GB on 16 GB, against 7l's 8.8 GB.

**The cause: mflux 0.24 leaves the weights lazy.** After loading MLX held 0.0 GB; the first step then read and
quantized the transformer and the text encoder at once. The same load in a script on the Mac mini, 2 steps at 1024²:

| | after loading | peak | s/step |
| --- | --- | --- | --- |
| lazy, as the engine loaded | 0.0 GB | 29.3 GB | 84 |
| evaluated part by part (transformer 8.3 GB peak, then text encoder) | 10.8 GB | 12.3 GB | 21 |

The engine now evaluates every MLX model's parts one after another right after loading (`materialize`, the denoiser
first; Fibo with a staged text encoder keeps it for the encoding; before the one-time 8 bit cache of Krea 2 and
Ideogram 4 is written). An mlx Module is a dict: the first version looked for attributes, found none and changed
nothing (Z-Image still 117 s per step, 23.9 GB). In the app on the Mac mini, 1024², the test DMG before and after:

| Model | before | after |
| --- | --- | --- |
| Z-Image Turbo, 8 bit, 9 steps | 117–126 s/step, peak 23.9–25.6 GB | 17.8 s/step, 12.0 GB (plan 11.9) |
| FLUX.2 [klein] 4B, 4 bit | 16.3–16.7 s/step, 11.4 GB | 11.3 s/step, 7.0 GB (plan 9.9) |
| ERNIE-Image Turbo, 4 bit | 28.4–30.4 s/step, 8.7–9.5 GB | 28.5 s/step, 8.7 GB (already loaded at once) |
| Fibo 2.0 Edit Turbo + LoRA, 8 bit | 29.6–35.9 s/step, 11.7 GB | 28.1 s/step, 11.7 GB (text encoder staged) |

Typing a token in Settings while a Z-Image picture loaded and ran worked on the fixed build (the user, on the Mac
mini); the user had seen the field take no input during a picture before, very likely while the Mac swapped.
- FLUX 3's upsampler (the vision-language model) adds 2.8 GB to the peak (14.7 against 11.9 GB, 12.5 planned) and
  about 20 s before the first step. The Flux Skin Detailer DoRA on FLUX.1 dev cost nothing per step (24.8 s against
  31.6 for the plain run, which was the first picture after AuraFlow and unloaded it); the DoRA changes the whole
  picture, not only the skin.
- Anima-Turbo's seed-7 pair had an off-shoulder top on the three-tag side; the shipped pair uses another seed (the
  tip itself says short prompts bring the unexpected).

## 7bd. The three plans of 7bb on the Mac mini M4, 16 GB (2026-11-03, test DMG, run over SSH)

The models copied from the M2 and imported again on the Mac mini (a model imported on another Mac is refused; an
in-place import of a folder that has a model.json keeps it, so Krea 2's manifest was rewritten for this Mac by hand).
Peak = the engine's process footprint, MLX's own peak from its log where it differs:

| Model | Runtime, precision | Size, steps | s/step | peak (plan) | swap used after |
| --- | --- | --- | --- | --- | --- |
| SD 3.5 Medium, first load | Diffusers, 8 bit, T5 8 bit (quantized and cached now) | 768², 8 | 4.93 | 13.4 GB (10.4) | |
| SD 3.5 Medium, again | as above, prompt from the cache | 768², 8 | 4.66 | 6.3 GB (10.4) | |
| Krea 2 Turbo | MLX, 4 bit, text encoder 4 bit (staged) | 768², 8 | 22.3–22.4 | 12.0–12.4 GB (10.7); MLX 14.3 GB | |
| Krea 2 Turbo | as above | 1024², 8 | 41.3 | 11.8 GB (12.0); MLX 14.3 GB | 5.1 GB |
| Qwen-Image 2.1, first run | Diffusers, 8 bit, text encoder 8 bit | 1024², 4 | 42.2 | 20.2 GB (11.9) | 11.1 GB |
| Qwen-Image 2.1, again | as above | 1024², 4 | 42.5 | 18.7 GB (11.9) | 11.8 GB |

- SD 3.5 Medium: only the first load runs over the plan (T5 in 16 bit while it is quantized once); afterwards far
  under it. Open: quantize the text encoder without holding it whole in 16 bit.
- Krea 2: MLX peaks at 14.3 GB at 768² and at 1024² alike, 6.6 GB above the 7.7 GB the model holds after the picture.
  Logged per step through the app's MLX engine: the steps peak at 9.1 GB, the 14.3 GB is the decode alone (3 s). Its
  Qwen VAE decoded in mflux's 512 px tiles already (low-RAM mode); smaller tiles, 1024², the same latents:

  | Decode tiles | MLX peak in the decode | picture against 512 px tiles |
  | --- | --- | --- |
  | 512 px (before) | 14.3 GB | – |
  | 384 px | 13.6 GB | 44.9 dB |
  | 256 px | 11.3 GB | 44.8 dB, no seam at full size |

  Now 256 px tiles for Krea 2 on 16 GB (`DECODE_TILE`). In the app: 768² 23.3 s/step, 11.7 GB (plan 10.7); 1024² 43.8
  s/step, 11.8 GB (plan 12.0), MLX peak 11.3 GB both.
- Qwen-Image 2.1: 6.8 GB over the plan, 11–12 GB in the swap (back to 3 GB when the test app quit). Not the text
  encoder: the second and a third run took the prompt from the prompt cache (no text encoder loaded) and still peaked
  at 18.7 GB, 42.5 s per step. Sampled per process every 2 s (`footprint`): a fresh engine with the prompt from the
  cache held 9.9 GB while denoising (the plan's 11.9 holds); after the one-time quantization, and after every new
  prompt, it stayed at 18–19 GB. Two causes, both fixed:
  - **the text encoder was never let go when staged:** `encode` dropped its own reference, the pipeline object kept
    the 9.2 GB text encoder next to the transformer. Now it is dropped (`self.text_pipe = None`).
  - **the one-time quantization ran in the engine:** it loads the 16 bit weights (the transformer 14 GB) first; it now
    runs in a short-lived process of its own (`quantize_once.py`) that writes the cache and ends; the engine stayed at
    1.5–2.2 GB meanwhile and loads from the cache.

  | Qwen-Image 2.1, 1024², 4 steps, new prompts | s/step | peak (plan) | while denoising | swap used |
  | --- | --- | --- | --- | --- |
  | before | 42.2–42.5 | 18.6–20.2 GB (11.9) | 18–19 GB | 11–12 GB |
  | after | 43.9 | 12.2–12.4 GB (11.9; the encoding) | 9.9 GB | 3.6–4.1 GB (3.1 before the job) |

  The speed did not change: what went to the swap was the idle text encoder.

## 7be. The FLUX models on the Mac mini M4, 16 GB: compute or SSD (2026-11-04, test DMG)

4 steps each, the runtime and precision the app picks on 16 GB. A step bound by computing grows with the pixels
(1024² has 1.78 times the pixels of 768², more with the attention); one bound by reading weights from the SSD does not:

| Model | Runtime the app picks | 768²: s/step, read | 1024²: s/step, read | 1024 / 768 |
| --- | --- | --- | --- | --- |
| FLUX 3 Image Klein | MLX, 8 bit | 7.24, 9.7 GB | 13.68, 0 | 1.89 – computing |
| FLUX.1 dev Q4_K (GGUF) | Diffusers | 21.7, 14.9 GB | 32.3, 0.4 GB | 1.49 |
| FLUX.1 dev (repo) | Diffusers, 16 bit streamed from the SSD | 34.4, 112 GB | 30.1, 77 GB | 0.88 – reading |
| FLUX.2 [klein] 9B | Diffusers, 16 bit streamed from the SSD | 22.3, 72 GB | 26.7, 63 GB | 1.19 – reading |

The streamed models read 16–28 GB per step: their time is the SSD's, not the GPU's. FLUX.1 dev streamed at 768² is
slower than at 1024², and its Q4_K file is 1.6 times as fast at 768².

Now the planner keeps a 4 bit denoiser in memory before it streams 16 bit (`fitting_plan`, the text encoder in 8 bit or
16 bit where any way allows; quantized once in its own process, about 2 minutes on the Mac mini, cached). The same
jobs, the same seed:

| Model, Mac mini 16 GB | 768²: s/step before → after | 1024²: s/step before → after | read per job after | peak (plan) |
| --- | --- | --- | --- | --- |
| FLUX.1 dev (transformer 4 bit, T5 16 bit staged) | 34.4 → 18.9 | 30.1 → 29.8 | 0 | 9.9–10.0 GB (10.9) |
| FLUX.2 [klein] 9B (transformer 4 bit, text encoder 8 bit) | 22.3 → 17.0 | 26.7 → 26.8 | 0 | 9.0–9.1 GB (9.8) |

1.82 and 1.31 times as fast at 768², as fast at 1024² (there the step is the GPU's), no SSD reading. The pictures keep
their composition (FLUX.1 dev 28.2 dB at 768², 32.3 dB at 1024² against 16 bit; klein 9B's fox turns its head, 17–19
dB), clean at full size.

**Fewer steps: FLUX.1-Turbo-Alpha (alimama, FLUX.1-dev non-commercial licence, 694 MB) on the 4 bit FLUX.1 dev.** The
first try failed: a LoRA on the 4 bit transformer stopped with KeyError 'context_embedder.weight' (quanto names 4 bit
weights `x.weight._data._data`, the loader's lookup only knew the 8 bit `x.weight._data`); fixed. 1024², seed 7, the
lighthouse prompt:

| | steps | s/step | per picture | peak |
| --- | --- | --- | --- | --- |
| without LoRA | 28 | 23.3 | 664 s | 9.6 GB |
| Turbo-Alpha at 1.0, guidance 3.5 | 8 | 31.2–31.3 | 258–284 s | 9.6–10.2 GB |

The LoRA beside the 4 bit weights costs 34 % per step, the picture takes 2.6 times less (11:04 → 4:18 min); the
composition differs, the quality holds at full size (sharp lighthouse and rocks, clean water). FLUX.2 [klein] and FLUX
3 Klein are distilled already (4 and 16 steps, their makers' cards).

## 7bf. Inpainting on the Mac mini M4, 16 GB: three cases, the blend, removing, inpainting models (2026-11-04, test DMG)

Three fixed cases at 1024², seed 7, **Change** 100 %, each model with its maker's steps and guidance: *remove* the
small house beside the lighthouse (rectangle, empty prompt), *replace* the fox with a brown rabbit (ellipse; one ear
deliberately outside the mask), *add* a seagull in the free evening sky (ellipse). Fibo 2.0 Edit Turbo (MLX) got the
same as instructions (*remove the small house* …).

**Before.** No model removed the house: SD 1.5 Inpainting left a scaffold, Juggernaut XL an orange patch and a steel
tower, Z-Image Turbo painted a woman in a white dress, FLUX.1 dev a scaffold with two people, Fibo 2.0 the house again.
In four of five a half-transparent house showed through, and the added seagull of FLUX.1 dev and Z-Image sat in a
lighter disc. Cause of the see-through: `masks.blend_into` blurred the grown mask into its inside, so 15 % of the old
picture on average and up to 40 % stayed inside the user's mask (the house mask: share of the new picture 0.60–0.98,
68 % of its area below 0.9). Replacing worked with all but SD 1.5 Inpainting (a second body); its seagull was a blur.

**Changed.** (1) The soft edge lies outside the grown mask, inside it everything is new (all three engines). (2) An
empty prompt removes: LaMa (already in the app for Restore) fills the part from its surroundings, the model refines
that at **Change** 40 %. (3) SDXL inpainting checkpoints (9 channel UNet) and FLUX.1 Fill [dev] are recognised, FLUX.2
[klein] inpaints with diffusers' Flux2KleinInpaintPipeline. (4) SDXL's VAE also casts a picture it encodes to bfloat16
when its config has no force_upcast: the SDXL inpainting VAE failed with "Input type Half and bias type BFloat16".

**After**, the same cases (s/step of *remove* counts the nominal steps, 40 % of them run):

| Model | remove | replace | add | per picture (replace / add) | peak (plan) |
| --- | --- | --- | --- | --- | --- |
| SDXL Inpainting 0.1 (25 steps, guidance 8) | sky, a little haze | good, softer | good, warmer sky | 102 s (3.8 s/step) | 9.5 GB (9.4) |
| FLUX.2 [klein] 4B (4 / 1) | sky, haze, the roof left outside the mask | good | good, sharp | 122 s (24.4 s/step) | 10.5 GB (9.5) |
| FLUX.2 [klein] 9B (4 / 1) | sky, haze | good | good | 280 s (52.3 s/step) | 12.2–13.7 GB (9.8) |
| SD 1.5 Inpainting (25 / 7) | the house's shape stays white | a second body | a blur | 16 s | 4.7 GB (3.6) |
| Juggernaut XL v7 (35 / 4.5) | sky, spray | good | good, a faint disc | 147 s (3.9 s/step) | 9.8 GB (9.4) |
| Z-Image Turbo (9 / 0) | sky, haze | good, a lighter disc | good, a lighter disc | 185 s (19.3 s/step) | 9.7 GB (11.9) |
| FLUX.1 dev, 4 bit (28 / 3.5) | sky, haze | good, a lighter disc | good, a lighter disc | 702 s (22.6 s/step) | 11.6 GB (10.9) |

Nothing shows through any more and no model invents an object where something was removed; the haze is LaMa's
smoothing beside the lighthouse, where the test mask left part of the house. The lighter disc of Z-Image and FLUX.1 dev
(fainter with Juggernaut XL) is not the old picture: these pipelines (not trained for masks) shift the tone of the whole repainted part, in the strip
around the mask by up to 25 levels (Z-Image, blue) against 2–6 with FLUX.2 [klein]. FLUX.2 [klein] takes twice as long
per step as for a new picture: its inpainting pipeline passes the picture along as reference tokens (twice the image
tokens), which also takes 3–4 GB more than its plan. FLUX.1 dev reads 19 GB per job because a new prompt reloads its
staged T5 and 4 bit transformer, not from streaming (as fast per step as a new picture, 7be).

**The disc, second and third round.** A soft edge inside the grown strip (instead of across its edge) only blurred the
disc and faded wing tips reaching into the strip; matching the colours of the whole repainted part (tried on the saved
pictures first) left it too, because the seagull itself counts in. What removes it: `masks.blend_into` measures the
painted picture's offset against the original in a band along the grown mask's inner edge (leaving out what the
model drew there, more than 48 levels), fills it smoothly inwards (push-pull in blocks of half the strip width, like
seamless cloning) and subtracts it inside the mask; the soft edge is narrow again (a quarter of the strip). Across the
edge the offset is now 0–2 levels (FLUX.1 dev before: 3–8, Z-Image 6–25). SDXL Inpainting 0.1 had a dark noisy disc:
its card says strength below 1 (at 1 the picture is degraded), it now runs at 0.99 at most. FLUX.2 [klein]'s plan
counts the reference tokens (one more set of activations).

| Model, case | round 2 (soft edge in the strip) | round 3 (offset removed) | per picture | peak (plan) |
| --- | --- | --- | --- | --- |
| Z-Image Turbo, add | disc, softer edge | no disc | 209 s | 8.9 GB (11.9) |
| Z-Image Turbo, replace / remove | good / sky, haze | good / sky, haze | 180 / 88 s | 8.9 / 9.4 GB (11.9) |
| Juggernaut XL v7, add | a faint disc | no disc | 162 s | 9.6 GB (9.4) |
| SDXL Inpainting 0.1, add | a dark noisy disc | no disc, a smaller seagull | 116 s | 9.5 GB (9.4) |
| FLUX.2 [klein] 9B, replace | good | good | 235 s | 11.8 GB (12.6, before 9.8) |
| FLUX.1 dev, add | a lighter disc | a faint outline, clouds painted anew | 719 s | 10.7 GB (10.9) |
| Juggernaut XL v7, AI Canvas extend | good | good, no seam | 163 s | 9.7 GB (9.4) |

Restore's repair with FLUX.2 [klein] 4B (scratches on the lighthouse photo, 4 steps): 166 s, 8.7 GB (9.5); the first
test photo (a fox) was refused by Restore's own face check (the fox's head counted as a new face), as it should.

**FLUX.1 Fill [dev]** (YarvixPA's Q4_K_S GGUF, 6.8 GB, base components from black-forest-labs/FLUX.1-Fill-dev with a
Hugging Face token; 50 steps, guidance 30 as its card says). First run: a black or flat brown mask in all three
cases. In float16 (the app computes FLUX.1 in float16 where bfloat16 is slow) its activations overflow at 1024 px and
guidance 30, NaN from step 4–10 on (plain diffusers at 512 px stayed clean in both); bfloat16 is clean, so FLUX.1
Fill now always computes in bfloat16. After that:

| Case | result | per picture | peak (plan) |
| --- | --- | --- | --- |
| add | a seagull, no disc, the sky continues | 817 s (14.2 s/step, step caching 27 of 50) | 13.6 GB (10.6) |
| replace | a rabbit, the best of all models | 782 s | 14.2 GB (10.6) |
| remove | sky, a little haze | 424 s (20 of 50 steps) | 14.8 GB (10.6) |

The peak lies 3–4 GB above the plan, and not while denoising (10.3–11.0 GB, as planned): a new prompt loads the
staged 4 bit T5 next to the transformer, +5.2 GB against 3.1 planned. Cause: transformers' quanto quantizer leaves the
layers a model keeps in float32 out, T5's wo (1.0B of its 4.76B parameters), so 2.0 GB of the "4 bit" T5 stayed 16
bit. In 4 bit too, one of three test prompts went off (cosine to the 16 bit embedding 0.91 against 0.97); in 8 bit
they stay as close as before (0.959 / 0.969 / 0.975 against 0.961 / 0.969 / 0.975), so the cache now quantizes them in
8 bit (only with a bfloat16 text encoder; float32 guards against float16 overflow). Restored alone: +3.96 GB instead
of 5.2. FLUX.1 Fill with a new prompt: 11.9–12.6 GB instead of 13.1–13.6. Tried and dropped: restoring the cache
straight onto the GPU (20.3 GB, quanto lays out its empty 16 bit weights there first), and reading the cache mapped
from the disk instead of into the heap (no change: quanto copies into tensors of its own). T5 alone in a process: 3.2
GB as planned, after moving to the GPU the process keeps 1.2 GB on the CPU side, which macOS takes back on the next
load (4.3 → 3.1 GB). A general surcharge in the plan would have changed ten measured plans of other models, so FLUX.1
Fill alone gets one (+2.0 GB while a new prompt is encoded): on 16 GB it plans T5 in 8 bit and lets the transformer
make room for a new prompt. Through the engine on the Mac mini, three jobs (the first with the one-time 8 bit
quantization of T5): peak 10.9–11.0 GB, under the budget of 12; a cached prompt needs neither. In the test app
(2026-11-05), two new prompts, 8 steps: 313 and 289 s per job, of which the picture took 254 s each, so a new prompt
costs about 35 s (T5 in 8 bit loaded and encoded, the transformer loaded again; the first job 60 s with loading the
model); peak 10.9 GB both times (planned 10.0). FLUX.1 Fill is in the recommended models now.

## 7bg. Fibo 2.0 Edit Turbo on MLX, Mac mini M4 16 GB: where an edit takes its memory (2026-11-05)

Masked edits on MLX peaked at 13.1–13.8 GB on the Mac mini (7bf, first round) against a plan of 11.5; the M2 measured
11.0–11.1 for the same jobs (7aj). Through the app's MLX engine, 1024², 4 steps, seed 7, the footprint sampled per
phase of mflux's run:

| Job | Whole | prompt encoded | denoising | VAE decode |
| --- | --- | --- | --- | --- |
| masked edit (add a seagull) | 250 s | 8.7 GB | 13.2 GB | 10.8 GB |
| masked edit (replace the fox) | 248 s | 8.8 GB | 13.2 GB | 10.8 GB |
| edit without a mask (a snowy night) | 252 s | 8.9 GB | 13.4 GB | 10.9 GB |
| text to image | 123 s | – | 10.5 GB | 10.7 GB |

The peak lies in the steps of an edit, masked or not: the picture to edit goes along as context tokens (twice the
tokens, twice the time per step); the prompt with its picture and the decode stay low. On the M4 that costs 2.9 GB
above text to image, on the M2 0.2. The plan counts it now for every edit on MLX (`edit_gb`), so the job notes when
less memory is free than that; how the steps could take less on the M4 is open. In the test app afterwards: the
masked edit planned at 14.4 GB, measured 13.5 GB, 250 s.

## 7bh. Restore's repair with a consistency LoRA, Mac mini M4 16 GB (2026-11-05, test DMG)

A helper for Restore: lrzjason's consistency LoRAs for FLUX.2 [klein] (huggingface.co/lrzjason/Consistance_Edit_Lora,
Apache-2.0; `f2k_4B_consist_20260314` 368 MB and `f2k_9B_lcs_consist_20260415` 332 MB, made for the Base models
against drift while editing). Restore's repair (repair only, size kept, 4 steps, seed 7, LoRA at 1.0) on three cases:
the AI-made photo of two women (832 × 1024, made old: sepia, half size, grain, JPEG 35, five scratches, dust, a
stain) with the damage painted and without a mask (the whole photo), and the lighthouse with painted scratches (7bf).
LM Studio held 6.9 GB on the Mac mini during the run (the user's, left running).

Both files fail in the app: they name 20 (4B) and 32 (9B) of their layers `lora.down/up` and the rest `lora_A/B`;
diffusers' reader takes one naming per file, so 80 % / 77 % of the layers found their place and the job was refused.
Measured with copies renamed to `lora_A/B` only (all layers found).

| | 4B | 4B + LoRA | 9B | 9B + LoRA |
| --- | --- | --- | --- | --- |
| Women, painted damage: time, peak | 141 s, 9.7 GB | 129 s, 11.7 GB | 289 s, 13.0 GB | 271 s, 14.7 GB |
| Women, whole photo: time, peak | 108 s, 10.6 GB | 111 s, 11.7 GB | 221 s, 12.5 GB | 251 s, 14.9 GB |
| Lighthouse, painted scratches: time, peak | 112 s, 9.5 GB | 116 s, 11.7 GB | 227 s, 12.5 GB | 256 s, 14.8 GB |
| Planned | 9.5 GB | 9.5 GB | 9.8 GB | 9.8 GB |
| Guard (whole photo): change in the picture | 3.0 % | 4.1 % | 4.3 % | 3.8 % |
| Women vs the clean picture, PSNR whole / faces (painted) | 23.6 / 25.1 | 23.1 / 25.1 | 23.8 / 25.1 | 23.4 / 25.1 |
| Women vs the clean picture, PSNR whole / faces (whole photo) | 18.5 / 18.9 | 15.6 / 14.7 | 18.6 / 17.8 | 16.5 / 15.0 |

(The damaged input: 20.5 / 25.1. PSNR on luminance with the levels matched outside the damage.)

Seen at full size:
- Lighthouse: without the LoRA both models left the scratches as light streaks; with it 4B removed them entirely and
  9B left one faint streak.
- Women, painted: all four removed the scratches and the stain; no difference to see.
- Women, whole photo: 9B without the LoRA coloured the sepia photo (red bricks, green hedge) despite the rule "do not
  colorize it"; with the LoRA it stayed sepia. 4B stayed sepia either way; with the LoRA it left a few dust specks and
  moved the picture a little (the lower PSNR of both LoRA runs is mostly that shift).
- All results passed the guard rails; none was refused.

Memory: the plan of every FLUX.2 [klein] edit with a picture is too low. The picture goes along as reference tokens;
the plan counts that only for inpainting with a mask (`engine.py`, `inpaint_reference`), Restore hands the generation
no mask: 9B 12.5–13.0 GB against 9.8 planned, 4B up to 10.6 against 9.5. The LoRA adds another 1.1–2.2 GB.

Checked in the test app afterwards (same day, test DMG, nothing else running on the Mac mini; the original LoRA file,
fetched as the helper on first use; option "Consistency LoRA" in Restore; repair only, 4 steps, seed 7):

| | Time | Peak | Planned | Guard |
| --- | --- | --- | --- | --- |
| Lighthouse, 4B, option on | 130 s | 10.8 GB | 12.9 GB | 0.1 % |
| Women, painted, 4B, option on | 116 s | 11.7 GB | 12.9 GB | 0.2 % |
| Lighthouse, 4B, option off | 105 s | 9.6 GB | 11.2 GB | 0.1 % |
| Lighthouse, 9B, option on (repairs without it) | 238 s | 12.5 GB | 12.6 GB | 0.2 % |

The mixed file loads whole now (no refusal); 9B shows the note that the LoRA is made for 4B. The pictures match the
first run: with the option 4B removes the lighthouse scratches entirely, without it they stay as streaks; the women stay
sepia with scratches, dust and stain gone. The plans now lie above every peak.

## 7bi. Image to image with FLUX.2 [klein] 4B and the consistency LoRA, Mac mini M4 16 GB (2026-11-05, test DMG)

klein has no image to image of its own: the picture goes along as a reference and the prompt says what to change, so
the consistency LoRA of 7bh works there too. Three edits (4 steps, guidance 1, seed 7, size of the picture): a snowy
winter night at the lighthouse (the whole picture), a red coat for the woman on the left (a small part), the black and
white photo of the two women as a loose watercolour (the style). The LoRA as a user LoRA (the original file).

| | without | LoRA 0.5 | LoRA 1.0 |
| --- | --- | --- | --- |
| Time | 115–131 s | 107–121 s | 108–110 s |
| Peak (planned 11.2) | 9.5–9.8 GB | 10.0–10.1 GB | 10.1 GB |
| PSNR to the picture: winter / coat / watercolour | 9.2 / 11.5 / 11.8 | 10.1 / 12.6 / 12.9 | 17.7 / 13.3 / 14.3 |

(PSNR on luminance, the input scaled to the result; a higher value is closer to the picture.)

Seen:
- Without the LoRA every edit is done in full, but the picture is painted anew: the winter night has another coast,
  trees and a lamp; the watercolour has a new background in colour.
- LoRA 1.0 keeps the picture and holds the edit back: a little frost and the sunset sky stays, a pale pink coat, the
  watercolour only washed out.
- LoRA 0.5 does both: night and snow on the same coast and lighthouse, a red coat with the rest unchanged, a light
  watercolour on the same photo.

Checked in the test app afterwards with the new option "Keep the picture" (the helper at 0.5): the three 4B pictures
are pixel for pixel those of the run above, 108 s each, peak 10.0-10.1 GB, planned 12.9 GB (the helper's 1.7 GB
counted). 9B: 216 s, 12.0 GB (planned 12.6), the note that the LoRA is made for 4B, edited without it. The first job
waited 28 minutes between the engine's start and loading the model (every earlier run: 3-60 s): macOS asked on
the Mac mini's screen for the removable volume (7bj); the denoising itself took 108 s.

## 7bj. Security updates checked on the Mac mini M4 16 GB (2026-11-05, test DMG)

Electron 44.5.1 → 44.10.2 (Chromium 152.0.7977.169); in all three runtimes certifi 2026.10.23, filelock 4.2.9,
setuptools 84.2.1, in Diffusers and ComfyUI Pillow 12.3.0 → 13.0.0 (CHANGELOG, *Security updates*). One job per
engine and family, the same seed, first with Electron 44.10.2 on the old runtimes, then on the new ones (the test DMG
brought the Mac mini's runtimes to the new lock at its first start: 4, 3 and 4 packages, 2 s each):

| Job | old runtimes: time, peak | new runtimes: time, peak | planned |
| --- | --- | --- | --- |
| SD 1.5 (DreamShaper 8), 512², 20 steps | 34 s, 3.8 GB | 32 s, 3.8 GB | 3.6 GB |
| Z-Image Turbo, 1024², 8 steps | 195 s, 12.0 GB | 192 s, 12.0 GB | 11.9 GB |
| FLUX.2 [klein] 4B, 1024², 4 steps | 72 s, 7.0 GB | 71 s, 7.0 GB | 9.9 GB |
| klein 4B, Image to image, Keep the picture | 119 s, 10.1 GB | 118 s, 10.1 GB | 12.9 GB |
| klein 4B, Restore repair with the consistency LoRA | 120 s, 10.8 GB | 117 s, 10.9 GB | 12.9 GB |
| FLUX 3 Image Klein (MLX, 8 bit), 1024², 4 steps | 74 s, 10.8 GB | 73 s, 10.6 GB | 10.0 GB |
| FLUX.1 [schnell] 8 bit GGUF, streamed, 1024², 4 steps | 339 s, 15.9 GB | 258 s, 15.9 GB | 12.0 GB |

All pictures are fine; seven pages (Start, Models, Hardware, Settings, Image to image, Restore, Licences) look as
before. A fetch from the page to the internet stays blocked (as meant).

Then uv 0.13.7, Python 3.11.18 and ComfyUI 0.44.0 (CHANGELOG, same entry): the test DMG fetched uv, made the venvs
of Diffusers and ComfyUI again on 3.11.18 (59 packages from the cache in 7 s; MLX moved with uv's link to 3.11.18 by
itself), fetched ComfyUI 0.44.0 and its 6 changed packages; 23 s in all. The same jobs again, and ComfyUI:

| Job | time, peak | planned |
| --- | --- | --- |
| SD 1.5, Z-Image, klein 4B, Keep the picture, Restore, FLUX 3 MLX | 43, 191, 72, 127, 117, 74 s; peaks as above (±0.1 GB) | as above |
| FLUX.1 [schnell] 8 bit, streamed | 248 s, 15.9 GB | 12.0 GB |
| Anima Turbo (ComfyUI), 1024², 10 steps | 103 s, 8.8 GB | 9.1 GB |
| MOSS-Image 8-step DMD (ComfyUI), 1024², 8 steps | 209 s, 9.1 GB | 9.2 GB |
| NetaYume v4 (ComfyUI), 1024², 20 steps | 322 s, 10.7 GB | 8.9 GB |
| Upscale ×2, Real-ESRGAN (ComfyUI) | 18 s, 5.9 GB | – |

All pictures are fine. NetaYume took 10.7 GB as in 7af (10.8 at 45 steps, planned 11.6), but is planned 8.9 GB now; release todo.

Found, not changed: FLUX.1 [schnell] 8 bit streamed takes 15.9 GB against 12.0 planned on 16 GB (and reads 105 GB
from the disk per picture); release todo.

The test machine: each ad-hoc signed test build is a new app to macOS, and the first start waits for the question
about files on the removable volume (2TB_FangX) on the Mac mini's screen, at 0 % CPU: 28 min at 18:16, 2.5 min at
19:16, 6 min at 20:25; the permission's entry in the TCC database was written in the same second the engine or the
runtime installation went on. Test builds are signed with one fixed self-signed identity since; the next new build
started without the question (engine after 25 s). Released builds (Developer ID) keep their identity anyway.

## 7bk. Quanto against GGUF for the denoiser, Mac mini M4 16 GB (2026-11-05/06)

Diffusers' Quanto backend "is deprecated and will be removed in version 1.0.0" (its docs); VulKara quantizes the
denoiser through it (Transformers' Quanto, for the text encoders, has no such note). The candidate with no new
package: GGUF, written once tensor by tensor (`convert_gguf`, the diffusers names kept, which diffusers' single-file
loader takes without converting). A probe script with the app's runtime (Python 3.11.18, diffusers 0.41, torch
2.14.1), one process per variant, prompt encoded once before, 1024², seed 7, everything held on the GPU (so the peaks
are higher than in the app and compare only with each other). Z-Image's 16 bit (12 GB) swapped on 16 GB (5 GB swap
at 5 % CPU, stopped): its reference picture is from the M2 (24 GB); the same GGUF Q8_0 on the M2 and the M4 differ
by 37.8 dB, the share of the chip.

| FLUX.2 [klein] 4B, 4 steps | load | s/step | peak | read | to 16 bit |
| --- | --- | --- | --- | --- | --- |
| 16 bit | 11.6 s | 10.6 | 14.5 GB | 5.2 GB | – |
| Quanto 8 bit | 26.1 s | 11.2 | 13.9 GB | 7.8 GB | 29.8 dB |
| GGUF Q8_0 (4.12 GB, 43 s to write) | 7.4 s | 11.4 | 13.5 GB | 4.0 GB | 36.2 dB |
| Quanto 4 bit | 24.9 s | 12.0 | 10.4 GB | 7.7 GB | 20.1 dB |
| GGUF Q4_0 (2.18 GB, 8 s) | 3.7 s | 12.5 | 9.6 GB | 2.4 GB | 22.0 dB |

| Z-Image Turbo, 8 steps | load | s/step | peak | read | to 16 bit (M2) |
| --- | --- | --- | --- | --- | --- |
| Quanto 8 bit | 89.9 s | 19.3 | 13.7 GB | 23.5 GB | 31.8 dB |
| GGUF Q8_0 (6.54 GB, 108 s to write) | 13.2 s | 19.2 | 12.5 GB | 6.5 GB | 25.3 dB |
| Quanto 4 bit | 91.4 s | 20.3 | 11.4 GB | 23.4 GB | 22.9 dB |
| GGUF Q4_0 (3.47 GB, 102 s) | 6.7 s | 21.0 | 10.2 GB | 3.7 GB | 21.5 dB |

(16 bit on the M2: 38.8 s/step, 20.0 GB; GGUF Q8_0 there 39.8 s/step, 14.9 GB, 25.4 dB.)

GGUF takes 0.4–1.3 GB less and loads in a fraction of the time (written once; Quanto quantizes from 16 bit at every
load here, the app keeps a quantized cache), and is as fast per step at 8 bit, 3–4 % slower at 4 bit. Its pictures
are closer to 16 bit for klein and further for Z-Image; at full size all are the same fox, the 4 bit ones with
moved details. Quality is no reason against either; the open questions for a switch are the text encoders
(Transformers' Quanto stays) and models without a single-file mapping in diffusers.

## 7bl. The denoiser as a GGUF copy in the app, Mac mini M4 16 GB (2026-11-06, test DMG)

After 7bk the Diffusers engine writes a quantized denoiser once as GGUF (Q8_0/Q4_0, `gguf_cache.py`) instead of
quantizing it with Diffusers' Quanto backend; ControlNets in 8 bit are quantized by optimum-quanto itself. Every family
with a quantized denoiser on the Mac mini, through the app (Text to image on klein 4B and Z-Image runs on MLX here and
does not touch it). The second run of a model, from the copy; the first one wrote it:

| Job | copy | first run (writes the copy) | s/step | peak (plan), from the copy | with Quanto before |
| --- | --- | --- | --- | --- | --- |
| klein 4B, Keep the picture (LoRA) | Q8_0, 4.12 GB | 354 s (copy 46 s) | 108 s per picture | 12.6 GB (12.9), MLX still held 5.4 GB | 108 s, 10.1 GB (7bi) |
| klein 9B, 768 px, 4 steps | Q4_0, 5.11 GB | 237 s (copy about 2 min) | 17.6 | 9.0 GB (9.8) | 17.0, 9.0 GB (7be) |
| FLUX.1 dev + Turbo-Alpha, 8 steps | Q4_0 | 449 s | 30.2 | 10.9 GB (10.9) | about 32, 9.6 GB (7be) |
| SD 3.5 Medium, 10 steps | Q8_0, 2.63 GB | 394 s | 8.0 | 4.8 GB (10.4) | – |
| Qwen-Image 2.1, 8 steps, guidance 1 | Q8_0, 7.56 GB | 562 s (guidance 4) | 21.5 | 12.3 GB (11.9) | 43.9 (7bd, other settings) |
| Juggernaut XL + ControlNet Canny, 8 bit ControlNet | – | 165 s | 6.0 | 11.2 GB (11.5) | 5.97, 11.6 GB (7bc) |

Qwen-Image 2.1 with guidance 4 (two passes per step, 42.8–42.9 s/step, 11.4–12.4 GB) gave a blur at 8 steps; with its
own guidance 1 the fox is right: the setting of the test, not the copy (all 297 tensors within 0.4 % of the source,
none missing, the names taken as they are). A new prompt on Qwen-Image costs 31 s (435 against 404 s): the text encoder
in its stage, then the denoiser's copy loaded again. 4 bit for "auto" in place of that would save part of those 31 s
of 435 at 20–22 dB instead of 30–36 (7bk): left as it is. The first SD 3.5 run failed in the first test build: the
converter had packed its position table (`pos_embed`, a buffer) to 8 bit, which was not unpacked again; now only
weights are packed and buffers are unpacked too. Writing a copy took about as long as Quanto's one-time quantizing
(klein 9B in 4 bit about 2 min, as in 7be). The old Quanto copies of the denoisers were removed on the way.

## 7bm. FLUX.1 [schnell] 8 bit GGUF: streamed in 16 bit or a 4 bit copy in memory, and NetaYume's plan (2026-11-06)

The 8 bit file (12 GB) does not fit a 16 GB plan whole, so the engine streams its transformer from the SSD, unpacked to
16 bit (`stream_cache`, 22 GB): every step reads it again, 98–106 GB per picture, 248–339 s, peak 15.9 GB against a
plan of 12.0 (7bj). A probe (runtime of the app, everything on the GPU, prompt encoded before, 1024², 4 steps, seed 7)
with the file written once as Q4_0 (6.7 GB, 63–74 s from the Q8_0 file, tensor by tensor):

| | load | s/step | picture | read | peak (probe) |
| --- | --- | --- | --- | --- | --- |
| Q4_0 copy in memory | 13.2–13.7 s | 27.2 | 112 s | 6.7 GB | 14.0–14.5 GB |
| the Q8_0 file whole (swaps on 16 GB) | 74.4 s | 38.3 | 156 s | 41.0 GB | 18.6 GB |

The 4 bit picture is the same fox (21.0 dB to the 8 bit one). In the app FLUX.1 dev's 4 bit copy took 10.9 GB (7bl);
streamed in 16 bit the plan of the blocks in flight is below what they take (15.9 against 12.0), which a 4 bit copy
in memory avoids. Open: the 4 bit copy in the app.

NetaYume v4 on ComfyUI took 10.7 GB against a plan of 8.9 (7bj): the plan counts the text encoder dropped after the
prompt, and ComfyUI drops it only when less than the memory kept free is left (`--cache-ram`, 4 GB on 16 GB). On an
otherwise empty Mac mini it keeps it (under the budget of 12); with 8 GB wired it used 8.7 GB (7ae). Not a fault.

## 7bn. Picture to prompt on the Mac mini M4 16 GB (2026-11-06)

Florence-2 base and large (florence-community, MIT, transformers' own class) with `<MORE_DETAILED_CAPTION>` (3 beams),
Qwen3-VL 2B Instruct (Apache-2.0) asked for "one paragraph prompt for an image generator: subject, setting, light,
colours, style, camera", 16 bit on MPS, three pictures (the two women, the lighthouse, a fox):

| Model | files | load | per picture | peak |
| --- | --- | --- | --- | --- |
| Florence-2 base | 0.46 GB | 2.3 s | 1.0–3.7 s | 2.2 GB |
| Florence-2 large | 1.55 GB | 1.9 s | 2.4–3.1 s | 4.2 GB |
| Qwen3-VL 2B | 4.26 GB | 3.8 s | 8.4–9.4 s | 7.7 GB |

Both Florence-2 sizes describe a third woman "in the middle" of the two and put the floral pattern on the wrong
clothes; their texts read as descriptions ("The image is a photograph of …"). Qwen3-VL 2B gets the two women and their
clothes right and writes prompt-like text with light, colours and camera; it called the hedge of the black and white
photo "dark green", and 200 tokens cut its texts mid-sentence. In 8 bit it would take about half the memory (not
measured).

## 7bo. Fibo 2.0's edit on the M4 and the M2: attention (2026-11-06)

7bg left open why a Fibo 2.0 edit on MLX takes 2.9 GB above text to image on the M4 and 0.2 on the M2. Twice the tokens
would need 3.8 GB if the attention scores were materialised (24 heads, 9216 tokens, 16 bit). `mx.fast.scaled_dot_product_attention`
of that size (MLX 0.32.4) takes no memory beyond its inputs on either Mac (bfloat16 and float16): the fused kernel runs
on both. The cause lies elsewhere and stays open.

## 7bp. FLUX.1 [schnell] 8 bit GGUF streamed: the peak is the one-time unpacking, done again when the compute type flips (2026-11-06, Mac mini M4 16 GB, test DMG)

Through the app (queue taken, no other job on the Mac mini; 1024², 4 steps, a new prompt each), the engine's
footprint sampled every 2 s and `VK_STREAM_PROFILE=1`:

| Run | what happened before denoising | picture | job | peak (plan 12.0) | swap |
| --- | --- | --- | --- | --- | --- |
| first | the GGUF file unpacked into the stream cache again (16:27:20–16:29:01) | 147 s | 466 s | 14.2 GB | up to 6.7 GB |
| second | the cache used as it is | 122 s | 138 s | 9.0 GB | unchanged |

Denoising streamed takes 9.2 GB in both, under the plan; each picture reads 80.9 GB of blocks (3.4 GB/s, 20 %
waiting for the SSD when nothing else reads). The peak of 7bj and 7bm (15.9 GB, 248–339 s) was the unpacking, not the
blocks in flight: Diffusers reads the whole 12.7 GB GGUF file into memory (`tensor.data.copy()` in
`load_gguf_checkpoint`) before the blocks are written one by one. It ran again because the stream cache is kept per
compute type and the engine's check whether bfloat16 is slow flips on the M4: its logs say "fast" and "slow" on the
same days (2026-11-05: one of each, 2026-11-06: two "fast", one "slow"), a timing of ten 1024×2048 matmuls against a
limit of 1.3. Every flip unpacks the cache again (and computes the next pictures in the other type). Steady, the
streamed picture takes 122 s against 112 s for a 4 bit copy in memory (7bm).

After the fix (the unpacking reads the GGUF file memory-mapped, the bfloat16 check timed once and kept; the cache's
marker removed to unpack it again): unpacking 17:17:31–17:18:46, the engine at 4.9 GB at most, swap unchanged (2.4
GB); the blocks are byte for byte those of the copying read (flux1-dev Q4_K_S on the Mac mini, under the queue: 58
files the same, 3.2 GB instead of 8.8, 53 s instead of 58). Two pictures: 9.2 / 8.9 GB (plan 12.0), 270 s with the unpacking, 162 s without, 139 s
for the picture itself (bfloat16, timed "fast" and kept).

## 7bq. Fibo 2.0 Edit Turbo on the M4: where the edit's extra memory lies (2026-11-06, Mac mini M4 16 GB, test DMG)

Through the app (queue taken, 1024², 4 steps, seed 7, the engine sampled every 2 s): text to image 129 s, peak 10.95
GB (plan 11.5), MLX's own peak 10.2 GB; the edit of the lighthouse ("Make it a snowy winter night") 248 s, peak 13.41
GB (plan 14.4), MLX's peak 14.6 GB, swap 2.4 → 5.6 GB. Both load the model again for the job (8.8 GB in use, the text
encoder loaded only to encode). The edit's footprint stays at about 11 GB through its steps (text to image about 10);
its peak is one short rise to 13 GB right before the first step. A probe with mflux alone (text encoder kept, one
step) splits the parts: encoding the picture to edit takes +3.9 GB in one piece and +1.9 GB in the tiles the engine
uses on 16 GB (so not the cause), a step of the edit +1.6 GB above what is held, the same with every block evaluated
on its own (no graph held over). Left as the likely cause: the prompt is encoded with the picture (Fibo's text encoder
sees it) while the transformer is in memory; not measured yet.

Measured with mflux alone (the engine's order: all but the text encoder read at load, the text encoder dropped
before the loop; 1024², 2 steps, seed 7, queue taken, no okAI job): as the engine runs it 123 s, MLX's peak 2.0 GB
encoding the picture, 10.1 / 10.2 GB in the steps, 10.3 GB decoding, swap 2.0 → 1.9 GB; with the prompt evaluated
and the text encoder dropped right after it 123 s, 5.3 GB for the prompt, then the same 2.0 / 10.1 / 10.2 / 10.3 GB.
So the late prompt costs nothing: evaluated lazily inside the first step, the dropped text encoder's weights come in
and go again as they are used. The suspected cause is ruled out, and mflux alone does not reach the app's 14.6 GB.
A first run of the same probe right after an okAI job (swap 5.6 GB used at its start) ended in Metal's
"Insufficient Memory"; the app's own measurement above also started with 2.4 GB in swap. The app measured again
on a quiet Mac (queue taken, no okAI job, swap 1.9 GB at the start, same picture, 4 steps, seed 7): 252 s, 55 s a
step, peak 13.53 GB (plan 14.4), MLX's peak 14.6 GB again, swap 1.85 → 4.75 GB within 8 s of the first step, back to
2.3 GB a minute later. So the rise is the app's, not okAI's. The probe differs in one point: its loop over the model's
attributes read nothing at load (an mlx Module keeps its parts as items; "loaded 0.0 GB"), so the transformer came in
lazily inside the first step, after the prompt; the engine reads the transformer at load (8.8 GB in use) and the
staged text encoder then comes in on top of it for the prompt, inside the first step. A corrected probe (the parts read as the
engine does, 4 steps, queue taken, swap 2.1 GB) splits it: in the engine's order, but the picture to edit evaluated as
soon as it is encoded, load 13 s, 232 s, MLX's peak 10.7 GB encoding the picture, 10.3/10.4 GB in the steps and the
decode, swap 2.06 → 2.22 GB; with the prompt evaluated and the text encoder dropped before the rest is read, 244 s,
5.5 GB for the prompt, 10.8 / 10.3 GB, the same. So the order of prompt and transformer does not matter; what lifts
the app to 14.6 GB is that nothing is evaluated before the loop: the picture's encoding (VAE in tiles), the lazy
prompt and the first step run as one graph. Evaluating the encoded picture on its own looked enough (−3.9 GB, same time),
but in the app it was not: with it the test app still peaked at 13.21 GB (MLX 14.2 GB, 254 s, swap 2.0 → 5.1 GB). A
probe through the engine's own _generate_fibo2 (source copy, 4 steps, three runs) finds the peak before the loop:
MLX 14.2 GB up to the encoded picture, then 10.4 / 10.3 GB in the steps, the same with keep_encodings switched off and
with Progress not evaluating (245–250 s each). Fibo's prompt of an edit is encoded with the picture by the text
encoder and evaluated there, with the transformer already read: 8.8 + about 5.5 GB. The probe above with the prompt
first and the rest read after it peaked at 10.8 GB.
In the test app that order (prompt evaluated, text encoder dropped, then the rest read) changed nothing: 259 s, peak
13.25 GB (MLX 14.3 GB), swap 2.3 → 5.7 GB. The reason the probes stayed lower: they set mflux's TilingConfig
themselves, while the engine's low_ram() leaves Fibo untiled, because mflux marks the FLUX.2 VAE Fibo uses as
supports_implicit_tiling = False (each tile has its own GroupNorm statistics, which shifts colour between tiles). So
the app encodes the picture to edit in one piece, +3.9 GB (probe 1), next to the transformer: 8.8 + 3.9 + the
activations. The tiled numbers of the probes (10.7 GB) are not a fair target for the app: they would cost colour
seams.

## 7br. Picture to prompt: Qwen3-VL 2B in 16 and 8 bit on the Mac mini M4 16 GB (2026-11-07)

Qwen/Qwen3-VL-2B-Instruct (Apache-2.0, revision 8964489, SHA256 checked) in the diffusers runtime (transformers
5.18.0, MPS), asked for "one paragraph that an image generator can use as its prompt … the subject, the setting, the
light, the colours, the style and the camera", greedy, at most 300 new tokens, four pictures (the sepia photo of two
women, the lighthouse, a fox, the same two women in black and white); queue taken, swap 0.2 → 0.5 GB:

| Weights | load | per picture | tokens | peak footprint |
| --- | --- | --- | --- | --- |
| bfloat16 | 7.4 s | 7.8–11.7 s | 156–212 | 5.30 GB |
| int8 (optimum-quanto qint8, bf16 activations) | 10.4 s | 54.0–63.7 s | 159–190 | 5.58 GB |

8 bit saves only 1 GB at load (4.07 against 5.07 GB) and not at the peak, and is 5–6 times slower (quanto's int8
matmul on MPS); 16 bit stays. Every text ended on its own before 300 tokens (200 cut them in 7bn). Both describe the
two women, their clothes and the pose right in both photos; both still call the hedge of the black and white photo
"dark green", and the sepia one adds a "red brick wall". The texts read as prompts (light, colours, style, camera).

## 7bs. Phase 3: the recommended models, five runs each, against the target (2026-11-08, Mac mini M4 16 GB, test DMG)

Target (agreed 2026-11-06): the measured footprint at most 10 % above the app's plan, swap added at most 2 GB, five
runs per model. Test DMG 0.7.11 25b4894+ (built 2026-11-07 18:06), Hardware → Benchmark over CDP, the model's own
settings, 1024² (DreamShaper 512²), the benchmark prompt and seed. One model per queue lock (~/mini-queue): the test
app started under the lock and quit before it was freed; 30 s free between two models. 13 models, one per runtime and
plan kind (plans/BENCHMARK_PHASE3.md); the first seven ran 12:23–13:55, the other six 14:17–18:29.

| Model | Precision | Steps | s/step | First picture | Pictures 2–5 | Peak (first / 2–5) | Plan | Over plan | Swap added (max) | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DreamShaper-8 | unet 16 bit | 25 | 0.51 | 24 s | 14–14 s | 3.80 / 3.78–3.79 GB | 3.6 GB | +6 % | 0.00 GB | met |
| Juggernaut-XL-v7 | unet 16 bit | 35 | 3.87 | 165 s | 140–140 s | 8.91 / 8.72–8.76 GB | 9.4 GB | -5 % | 2.03 GB | **missed** |
| FLUX.2-klein-4B | transformer 4 bit, text encoder 4 bit | 4 | 11.13 | 76 s | 50–50 s | 6.85 / 6.85–6.85 GB | 9.9 GB | -31 % | 0.00 GB | met |
| Z-Image-Turbo | transformer 8 bit, text encoder 8 bit | 9 | 17.49 | 214 s | 162–162 s | 12.03 / 8.87–8.87 GB | 11.9 GB | +1 % | 2.80 GB | **missed** |
| Anima-Turbo | transformer 16 bit, text encoder 16 bit | 10 | 5.94 | 98 s | 62–85 s | 9.36 / 9.42–9.99 GB | 9.1 GB | +10 % | 0.00 GB | met |
| SD3.5-Medium-repaired | transformer 8 bit, text encoder 3 8 bit | 40 | 8.10 | 365 s | 324–329 s | 9.72 / 5.94–5.94 GB | 10.4 GB | -7 % | 2.94 GB | **missed** |
| FLUX-3-Image-Klein-MLX-8bit | transformer 8 bit, text encoder 8 bit | 16 | 13.21 | 235 s | 216–218 s | 10.36 / 10.55–10.63 GB | 10 GB | +6 % | 0.63 GB | met |
| Fibo-2.0-Edit-Turbo-MLX | transformer 8 bit, text encoder 8 bit | 4 | 24.63 | 129 s | 124–132 s | 10.94 / 10.83–11.02 GB | 11.5 GB | -4 % | 1.61 GB | met |
| ERNIE-Image-Turbo | transformer 4 bit, text encoder 4 bit | 8 | 28.47 | 273 s | 232–235 s | 10.11 / 8.73–8.73 GB | 11.2 GB | -10 % | 0.42 GB | met |
| FLUX.2-klein-9B | transformer 4 bit, text encoder 8 bit | 4 | 27.52 | 174 s | 116–116 s | 11.41 / 8.96–9.01 GB | 9.8 GB | +16 % | 4.35 GB | **missed** |
| FLUX.1-schnell-Q8 | transformer 16 bit, streamed from the SSD, text encoder 2 8 bit | 4 | 29.25 | 134 s | 122–122 s | 8.92 / 8.91–8.93 GB | 12 GB | -26 % | 0.00 GB | met |
| NetaYume-Lumina-v4 | transformer 16 bit, text encoder 16 bit | 45 | 14.06 | 688 s | 677–680 s | 10.43 / 10.51–10.51 GB | 8.9 GB | +18 % | 2.39 GB | **missed** |
| GonzaLomo-Chroma | transformer 16 bit, streamed from the SSD, text encoder 8 bit | 30 | 53.66 | 1744 s | 1611–1623 s | 9.46 / 8.92–9.32 GB | 11.5 GB | -18 % | 2.29 GB | **missed** |

Swap added per run: Juggernaut 2.03 / 0 / 0 / 0 / 0, Z-Image 2.80 / 0 …, SD 3.5 2.94 / 0 …, klein 9B 4.35 / 0 …,
Chroma 2.29 / 0 …, NetaYume 2.22 / 2.39 / 2.07 / 1.78 / 1.85 GB. Swap in use at the start of a run stayed between 0.4
and 1.4 GB.

Result: 7 of 13 meet the target in all five runs (DreamShaper, klein 4B, Anima, FLUX 3 Klein, Fibo MLX, ERNIE,
FLUX.1 schnell Q8). Five miss it only with the first picture, the one that loads the model: Juggernaut, Z-Image,
SD 3.5 and Chroma by the swap (2.0–2.9 GB), klein 9B by both (11.41 GB, +16 %, 4.35 GB swap); pictures 2–5 of these
stay inside the plan with no swap. NetaYume misses it in every run: 10.4–10.5 GB against a plan of 8.9 (+17–18 %),
swap 1.8–2.4 GB, the same as 7bj (10.7 GB). The times per picture spread by less than 2 % after the first one
(Anima 62–85 s the exception), so five runs are enough to compare builds.

Queue state per model (owner of the lock before the run, other projects' processes before and after, from 14:17 on):
the lock was always held by the measurement itself; no okAI or LmAI job ran during any run. LM Studio was open at the
start of DreamShaper (idle), closed for all others. During Chroma an okAI job (LmAI-test/monitor/p1.command) queued
at 16:35 and waited on the lock without load; it started at 18:29:46, after the lock was freed (the count "others=3"
after Chroma is its waiting shell and tee). An LmAI job is scheduled for 2026-11-09 02:00 through the same lock.
FLUX 3 Klein's queue state after the run was taken at 14:15 (the first script stopped after the run; owner unchanged,
nothing else ran).

## 7bt. Phase 3 after the approved changes: before and after (2026-11-09, Mac mini M4 16 GB, test DMG)

Changes (approved 2026-11-08): the MLX engine saves the quantized model of Z-Image, ERNIE-Image and FLUX.2 [klein]
(`mlx_q<bits>`, as for Krea 2 and Ideogram 4); ComfyUI encodes with VulKara's node VulKaraEncodeAndFree, which frees
the text encoder before the sampler, when the plan counts it staged (SHARED, a picture, no LoRAs, no prompt padding,
not Fibo); Hardware → Benchmark has *New prompt per picture*. Test DMG 0.7.11 fc4da6a (built 2026-11-08 19:19); the
tests on the mini passed first (typecheck, vitest 398, i18n, clean, pytest 485 + 18 skipped). Same conditions as 7bs:
one model per queue lock, model defaults, 1024², the benchmark prompt and seed, five pictures. First pass 2026-11-09
03:09–03:34 and 06:41–10:31 (paused for an LmAI job), second pass 11:45–12:42. No other project's job ran during a
run (others=0, apart from NetaYume same prompt: 3 waiting shells of a queued okAI job); LM Studio closed throughout.
Raw data: plans/bench/2026-11-08_phase3_after.jsonl and 2026-11-09_phase3_cold.jsonl.

| Model | Case | First picture before → after | Peak first before → after | Swap first before → after | Pictures 2–5 before → after | Peak 2–5 before → after | Swap 2–5 after | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| FLUX.2-klein-4B | MLX, from mlx_q4 (2nd pass) | 76 → 62 s, 14.9 → 4.2 GB read | 6.85 → 6.91 GB | 0 → 0 | 50 → 51 s | 6.85 → 6.91 GB | 0 | met |
| Z-Image-Turbo | MLX, from mlx_q8 (2nd pass) | 214 → 188 s, 30.5 → 10.1 GB read | 12.03 → 11.69 GB | 2.80 → 2.71 GB | 162 → 165 s | 8.87 → 8.89 GB | 0 | **missed** by the first picture's swap |
| ERNIE-Image-Turbo | MLX, from mlx_q4 (2nd pass) | 273 → 252 s, 21.6 → 6.2 GB read | 10.11 → 8.97 GB | 0.42 → 0 | 232–235 → 238 s | 8.73 → 8.87–8.98 GB | 0 | met |
| NetaYume-Lumina-v4 | ComfyUI, same prompt | 688 → 692 s | 10.43 → 9.22 GB | 2.22 → 0 | 677–680 → 683–684 s | 10.51 → 9.18–9.22 GB | ≤ 0.25 GB | **met** (plan 8.9, +4 %) |
| NetaYume-Lumina-v4 | ComfyUI, new prompt per picture | – → 692 s | – → 9.22 GB | – → 0 | – → 683–687 s | – → 9.21–9.22 GB | ≤ 0.38 GB | met |
| Anima-Turbo | ComfyUI, same prompt | 98 → 100 s | 9.36 → 8.63 GB | 0 → 0 | 62–85 → 64–87 s | 9.42–9.99 → 8.06–10.02 GB | 0 | met (+10 %, at the limit as in 7bs) |
| Anima-Turbo | ComfyUI, new prompt per picture | – → 101 s | – → 9.78 GB | – → 0 | – → 63–86 s | – → 8.70–10.01 GB | 0 | met (+10 %) |
| FLUX.2-klein-9B | Diffusers, same prompt | 174 → 140 s | 11.41 → 10.13 GB | 4.35 → 0 | 116 → 116 s | 8.96–9.01 → 8.99–9.04 GB | 0 | met, see below |
| FLUX.2-klein-9B | Diffusers, new prompt per picture | – → 172 s | – → 11.64 GB | – → 4.33 GB | – → 165–169 s | – → 8.98–12.41 GB | 3.59–5.34 GB | **missed** in every picture |

The first pass wrote `mlx_q4`/`mlx_q8` during its first picture (Z-Image Turbo 10 GB in 16 s, klein 4B 4.3 GB): its
first pictures (klein 4B 80.5 s, Z-Image 228.5 s, ERNIE 281.5 s) were that one-time cost; the table takes the first
picture of the second pass, the first start reading only the saved files. Disk: 4.3 + 10 GB + ERNIE's mlx_q4 more.

NetaYume: the picture at the same prompt and seed is identical pixel for pixel before (CLIPLoader, 2026-11-08 15:26) and
after (VulKaraEncodeAndFree, 2026-11-09 08:37). ComfyUI still reads about 10 GB per picture: it drops the model after
each picture below --cache-ram, unchanged.

FLUX.2 [klein] 9B: the first pass's better first picture was not a change of ours: its encodings came from the prompt
cache on disk (log: "prompt embeddings from the prompt cache"), filled by 7bs, so the text encoder never loaded; in
7bs it did. With a new prompt per picture (the real case for a user) every picture loads the text encoder (Qwen3 8B,
8 bit, 34–37 s, about 14.5 GB read per picture) and misses the target: peak up to 12.41 GB against 9.8 planned
(+27 %), 3.6–5.3 GB swap per picture, 165–172 s instead of 116 s. The footprint sampled every second
(~/vk_test/klein9b_probe_fresh.log on the mini): while the text encoder loads the engine grows to 10–11 GB and the swap
jumps by up to 3 GB; after it is freed the engine drops to 2–3.5 GB, loads the transformer and then holds 11–12 GB
while generating, where the same prompt holds 9.0 GB. Why 2–3 GB more stay while generating after a text encoder load
is open (not measured further).

Result against the target: NetaYume now meets it in every run (was +17–18 % and 2.4 GB swap); ERNIE's first picture
no longer swaps; klein 4B, Z-Image and ERNIE load 13–26 s faster from a third of the data. Still missed: Z-Image's
first picture by its swap (2.71 GB): the saved model loads transformer and text encoder together (engine log "after
loaded: 11.0 GB in use", MLX peak 12.0 GB in the first picture) and frees the text encoder only before denoising,
although the encodings came from the prompt cache; and klein 9B whenever the prompt is new, which 7bs did not show (its pictures 2–5 reused the prompt).

## 7bu. Z-Image without its text encoder, klein 9B probe (2026-11-09, Mac mini M4 16 GB, test DMG 8aaf6c1)

Approved after 7bt: (A) the MLX engine no longer reads the text encoder of a staged model (Z-Image, Krea 2, Ideogram 4)
when the prompt's encodings are in the prompt cache on disk (the weights stay lazy until materialize, which now
skips it; a new prompt loads the model again, as after a freed text encoder); (B) a probe for FLUX.2 [klein] 9B: the
Diffusers engine logs what PyTorch and Metal hold after the text encoder is freed, after the denoiser is loaded and
after each picture (and empties Metal's cache once more after loading the denoiser). Tests on the mini first (typecheck,
vitest 398, i18n, clean, pytest 485 + 18 skipped), then one model per lock, 13:07–13:37, others=0, LM Studio closed.
Raw data: plans/bench/2026-11-09_phase3_fix.jsonl.

| Model | Case | First picture | Peak first | Swap first | Pictures 2–5 | Peak 2–5 | Swap 2–5 | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Z-Image-Turbo | MLX, mlx_q8, prompt cached | 214 (7bs) → 188 (7bt) → 180.5 s | 12.03 → 11.69 → 8.97 GB | 2.80 → 2.71 → 0 GB | 165 s | 8.91–8.97 GB | 0 | **met** |
| FLUX.2-klein-9B | Diffusers, new prompt per picture | 172 → 175 s | 11.64 → 11.76 GB | 4.33 → 5.32 GB | 164–169 s | 12.41–12.42 GB | 4.5–5.2 GB | missed |

Z-Image's log: "text encoder not read (prompt encoded before)", 6.7 GB in use after loading (11.0 before), 6.5 GB read
from disk instead of 10.1.

klein 9B, engine log per picture (the same in all five): after the text encoder is freed 0.2 GB in tensors, Metal held
11.4 GB and still 2.4 GB once its cache was emptied (1.3 GB at the first picture); after the transformer loaded 5.3 GB
in tensors, 5.6 GB held by Metal. The process footprint at the same times (sampled every second): 3.9 GB right after
the text encoder (Metal 1.3 GB, so about 2.6 GB outside Metal), 9.3–9.7 GB after the transformer (Metal 5.6 GB, about
4 GB outside), 11 GB while generating. With the same prompt (7bt) it holds 9.0 GB while generating. So the 2–3 GB that
stay after a new prompt are memory of the process outside Metal's tensors: about 1–2 GB that Metal keeps although
empty_cache ran, the rest CPU memory left from loading the text encoder (Qwen3 8B, 8 bit, about 8.7 GB read per
picture). Which allocation holds the CPU part is open. Emptying Metal's cache after loading the transformer changed
nothing (5.6 GB before and after).

## 7bv. Diffusers with a new prompt: the cause, two attempts that did not help, the GGUF denoiser read mapped (2026-11-09, Mac mini M4 16 GB)

Follow-up of 7bu (FLUX.2 [klein] 9B missed the target with a new prompt per picture). Each step measured on the mini
through the queue lock, tests passed first each time; raw data plans/bench/2026-11-09_phase3_{b2,b1,c}.jsonl, the
probe plans/bench/reload_probe.py.

1. **Heap given back** (malloc_zone_pressure_relief after the text encoder, the denoiser and each picture): 0.0 GB
   given back each time, klein 9B unchanged (peak 11.4–12.4 GB, swap 2.8–5.2 GB). Taken out again.
2. **Text encoder in a short process of its own** (the embeddings handed over through the prompt cache; its whole
   memory goes back when it ends): klein 9B peak 11.8–12.1 GB, swap 4.0–5.1 GB, 166–174 s, the same as without.
   The footprint showed why: the engine held 0.7 GB while the other process encoded, and 10–11 GB again while
   generating once it had loaded the transformer. Taken out again.
3. **Probe, the denoiser alone** (the engine's LoadedModel: load, then the transformer out and in three times, no
   text encoder). After loading the 4 bit GGUF copy of klein 9B's transformer the process held 8.8 GB with 5.6 GB in
   Metal, and kept 8.8 GB with the transformer out again (Metal 0.2 GB, no CPU tensor or numpy array alive, malloc gave
   back 0.0 GB). `footprint` at that point: 3.2 GB MALLOC_LARGE, 2.2 GB IOAccelerator. diffusers 0.41 reads a GGUF file
   with a copy of every tensor (`load_gguf_checkpoint`: `torch.from_numpy(tensor.data.copy())`); read as views of the
   mapped file instead (streaming._gguf_mapped, used for unpacking since 7bp) the process held 5.75 GB after loading
   and fell back to 0.7–2.7 GB with the transformer out.
4. **Change kept (2102d25): every GGUF denoiser copy loads mapped.** Measured with a new prompt per picture:

| Model | Peak before (B1 build) → after | Swap per picture before → after | Time per picture before → after | Generating (engine, sampled) |
| --- | --- | --- | --- | --- |
| FLUX.2-klein-9B | 11.78–12.05 → 11.41–12.42 GB | 3.99–5.13 → 3.92–5.40 GB | 166–174 → 158–170 s | 11–12 → 10 GB |
| SD3.5-Medium-repaired | 11.08–11.12 → 9.72–10.77 GB | 3.97–4.61 → 3.48–4.14 GB | 364–375 → 359–373 s | – |

The pictures came out as before (looked at: klein 9B and SD 3.5, full picture). klein 9B is about 6 s faster per
picture and holds about 1–2 GB less while generating; SD 3.5's peak is now inside its plan (10.4 GB, at most +4 %).
What stays: loading the text encoder for a new prompt. Qwen3 8B in 8 bit (klein 9B) alone took the separate process
to 11 GB (step 2), more than the 9.8 GB the plan counts for the stage, and macOS swapped while it loaded (3.6–6 GB in
use for a few seconds, then back to about 1.7 GB). This is the peak the benchmark shows for klein 9B; with the same
prompt (encodings from the prompt cache) klein 9B meets the target (7bt). Not changed further in Phase 3: the plan's
count of the text encoder stage and how its 8 bit copy loads are a separate task (plans/RELEASE_TODO.md).

## 7bw. The staged text encoder of FLUX.2 [klein] 9B: three ways to load its 8 bit copy (2026-11-09, Mac mini M4 16 GB)

Probe plans/bench/te_probe.py (the engine's LoadedModel, the text encoder pipeline as encode() loads it, two new
prompts, footprint sampled every 0.05 s), one run per way through the queue lock:

| Way | Load | Peak | Tensors / Metal loaded | Left in the process once freed |
| --- | --- | --- | --- | --- |
| today: load_file into CPU memory, requantize on the CPU, then to the GPU | 26–27 s | 11.17 GB | 9.50 / 10.08 GB | 4.90–4.92 GB (Metal 0.08) |
| the file read as views of a copy-on-write mapping | 32–39 s | 11.16 GB | 9.50 / 10.08 GB | 4.91–4.92 GB |
| load_file and requantize straight on the GPU | 245–248 s | 20.51–20.56 GB | 9.50 / 13.43 GB | 2.83–5.91 GB |

Qwen3 8B in 8 bit holds 9.5 GB of tensors itself, so the stage peaks at about 11 GB on any way (the plan counts 9.8 for
the whole stage). The 4.9 GB left after freeing do not come from reading the file (mapped, the same is left): they
stay from rebuilding the model with optimum-quanto on the CPU. That library is deprecated in diffusers (removed with
1.0, plans/RELEASE_TODO.md); replacing it for text encoders is the place to fix this. Nothing changed in the app.

## 7bx. Fibo 2.0 Edit (MLX) on 16 GB: the transformer read after the text encoder and the picture (2026-11-09, Mac mini M4)

The idea deferred in 7bq, tried (b9f76b7): staged, the transformer stays lazy at loading and DropTextEncoder reads it
once the text encoder is dropped; the encoded picture to edit is evaluated at once (mflux left it lazy, computed only
at the first step beside the transformer). Hardware → Benchmark over CDP with an input picture
(plans/bench/bench_edit.mjs): Fibo-2.0-Edit-Turbo-MLX, 4 steps, guidance 1, "the same place on a snowy winter evening",
seeds 11-13, one model per queue lock, others=0; before with the test DMG of 4fa5185, after with b9f76b7.

| | Engine peak | Swap added | Time per picture | App peak |
| --- | --- | --- | --- | --- |
| before | 13.53–13.56 GB | 2.76–3.29 GB | 253–258 s | 12.9–13.9 GB |
| after | 11.02–11.05 GB | 1.60–1.96 GB | 254–274 s | 11.2–11.9 GB |

The pictures are identical pixel for pixel (all three seeds). The plan (14.4 GB) still counts the old peak; the
engine now stays 3.4 GB under it, and the swap is inside the target (at most 2 GB). The MLX log after a picture:
8.8 GB in use, peak 10.3 GB.

## 7by. Object removal: LaMa against RORem (2026-11-10, Mac mini M4 16 GB)

Before building "Remove object" (plans/K2_OBJEKT_ENTFERNEN.md). Six pictures of RORem's own test set
(LetsThink/RORem_dataset, testset_RORem, 1024×1024, masks from 3 % to 50 % of the picture), Diffusers runtime of
0.8.1 (diffusers 0.41.0, torch 2.14.1, MPS, fp16). LaMa: VulKara's `restore.fill` (ONNX on the CPU, 512 crops).
RORem: LetsThink/RORem at 22d02de (SDXL inpainting, UNet 5.1 GB), the maker's settings (guidance 1, strength 0.99,
512), seed 1. The test set has no ground truth pictures, so the quality is judged by looking at every result.

| | time per picture | GPU memory (MPS driver) |
| --- | --- | --- |
| LaMa | 1.3 s (2.3–6.3 s with the first load) | — (CPU, under 1 GB) |
| RORem 512, 50 steps | 25–27 s | 8.8 GB |
| RORem 512, 20 steps | 10.3–10.4 s | 8.8 GB |
| RORem 512, 8 steps | 4.6 s | 8.8 GB |
| RORem 1024, 20 steps | 43–45 s | 14.1 GB (too much for 16 GB) |

RORem loads in 13 s. Round 1 (mask exactly on the object, hard edge): both leave a ghost of the object (outline of the
jet, coin shape, dark patch). Round 2 (mask grown by 15 px, soft edge outwards), what the pictures show:

- small object on a plain background (jet 5 %, cat on a carpet 16 %): LaMa clean in 1.3 s, RORem clean as well;
- large area (laptop on a wooden table 54 %, horse 27 %): LaMa smears (grey band, blur); RORem fills with plausible
  wood grain or background, a slightly lighter patch stays (colour matching I1 is needed);
- object in front of a face or a hand (camera 7 %) and a coin on a stack (10 %): all fail; RORem paints a new coin.
- the whole picture at 512 instead of a crop, and the maker's quality prompt: no clear difference.

Decision for the tool: grow the mask (about 1.5 % of the picture side) and blend softly; LaMa by default and for
small masks, RORem 512 at 20 steps for large areas or "Thorough"; never 1024 on 16 GB.

## 7bz. Object removal with shadows: ObjectClear against LaMa and RORem (2026-11-10, Mac mini M4 16 GB)

After the first tests of "Remove" the user saw shadows and fragments stay. A shadow finder of our own (darker than
the background around, same colour, touching the object) was tried in two versions on 24 pictures of RORem's test
set: the first took neighbouring animals, buildings and trees, the stricter second found almost no real shadow, so
it is not built in. Then ObjectClear (jixin0101/ObjectClear at c73af80, fp16 weights 7.3 GB, S-Lab licence,
non-commercial; its own code from github.com/zjx0101/ObjectClear at c052d91, run only on the test drive) with its
maker's settings (shorter side 512, 20 steps, guidance 2.5) against LaMa and RORem as VulKara runs them now (grown
mask, local colour match, soft blend), on ObjectClear's 5 example pictures (shadows; chosen by its makers) and the
6 pictures of 7by.

| | time per picture | GPU memory |
| --- | --- | --- |
| LaMa (VulKara) | 1.4 s at 1024², 5–38 s on 4–19 MP photos | CPU |
| RORem (VulKara) | 10.5 s at 1024², 15–48 s on 4–19 MP photos | 8.8 GB |
| ObjectClear | 20 s at 1024², 30–38 s on large photos (load 16 s) | 9.5–10.8 GB |

What the pictures show: ObjectClear removes the shadows with the object (bicycle on a road, vase on a table, a hand
with flowers in front of a wall, a cat on tiles), where LaMa and RORem leave the shadow or a dark patch; it also
fills the face behind a camera plausibly. All three fail on the coin on a stack and the horse (a new coin, legs or
a saddle are painted in). On calm backgrounds (dancer in the clouds, laptop, jet, cat on a carpet) all three are
good, LaMa smears the laptop's large area.

## 7ca. ObjectClear in VulKara: full resolution, memory (2026-11-10, Mac mini M4 16 GB)

VulKara's own ObjectClear (engines/diffusers/objectclear.py, plans/OBJECTCLEAR_NACHBAU.md) now runs as a third filler
of "Remove" (method `objectclear`, only when asked for; Auto and Thorough unchanged). The whole picture goes in at
shorter side 512 (longer side at most 1024), the model gets VulKara's grown mask, and the result is put back at full
resolution: the area = grown mask joined with ObjectClear's attention map (threshold 128, widened as the model's own
fusion does, only the parts touching the mask), then VulKara's local colour match and soft blend; outside that area
the photo stays to the pixel. Same 11 cases as 7bz, seed 1, through the engine's `remove_object` job (load per job,
put back included), Diffusers runtime of 0.8.1 (diffusers 0.41.0, torch 2.14.1, MPS, fp16), weights from a helper
folder checked by pinned.fetch (c73af80, sha256 per file). Peaks: `torch.mps.driver_allocated_memory` sampled every
10 ms, footprint = macOS' `interval_max_phys_footprint` of the process per job.

Savings (step 5): the fixed prompt's text embeddings are computed once and kept beside the weights
(`prompt-embeds-<encoder checksums>.safetensors`, 0.6 MB), so the two text encoders (1.6 GB) are no longer loaded;
only CLIP's image half is read; the object embedding and both VAE encodings run before the UNet is read, and CLIP is
freed first. "Before" is the step 4 code (whole pipeline at once), run again in the same session right after "after".

| per job, 11 cases | before | after |
| --- | --- | --- |
| time per job, mean (range) | 95.2 s (79.6–125.3) | 90.5 s (62.2–124.0) |
| until the first step (reading weights, encodings) | 42.9 s | 32.8 s (47.1 s on the first job: text encoders once) |
| MPS driver peak | 9.94–10.24 GB | 7.01–8.38 GB |
| process footprint peak | 10.61–11.39 GB | 7.57–9.36 GB |

Peaks are 7.0 GB at 512×512 (1024² inputs) and 8.3 GB at 912×512 / 512×768 (the photos). The results with the
savings are bit-identical: the 11 full-resolution results after equal those before (max. difference 0), and the
work-size result, attention map and fused picture equal step 3's (oc_cmp/own) on all 11.

- Longer side capped at 1024: a 3:1 panorama at 1536×512 (no cap) took 11.3 GB MPS and 155 s, capped to 1024×352
  8.2 GB and 92 s (with the savings). 11.3 GB plus the app leaves too little on 16 GB; up to 2:1 the short side stays 512.
- VAE tiling not used: this VAE's tile size is 512 (sample_size), so tiling would split every picture above 512 px and
  change the result; the VAE at up to 1024×512 is not where the peak is.
- Times are slow and spread: during all runs okAI's embedding server (llama-server, bge-m3) worked beside us (5–16 %
  CPU, its memory grew from 3.7 to 4.9 GB), swap 0.7–2 GB; the queue lock was ours (okAI's server does not take it).
  RORem took 55–65 s per job in the same session (7by: about 24 s with loading). Read the times as a comparison
  within the session, not as absolute values; the memory peaks are not affected.

What the full-size pictures show (contact sheets original | LaMa | RORem | ObjectClear): the shadows of the bicycle,
the vase with flowers, the hand with flowers and the cat go with the object, where LaMa and RORem leave them; at the
size of the sheets no edge of the put-back shows. The cat's area also lightens a little of the tree shadow next to it, and a
faint outline stays there. The jumping dancer's shadow on the ground stays (not touching the mask). The coin on the
stack and the horse fail as in 7bz (a new coin, new trousers and cloth are painted in).

## 7cb. Remove on pictures with architecture: LaMa, RORem, ObjectClear (2026-11-11, Mac mini M4 16 GB)

28 pictures of the RORem test set (test_set_1024, with its masks) showing buildings, streets, a station and reliefs:
vehicles in front of facades, a bus, a train at a platform, a flag in front of trees, a building beside a skyline,
figures on a relief; masks 3–48 % of the picture. Each through VulKara's engine job (remove_object, loading per job,
seed 1), the three methods one after the other; okAI's queue was free.

| Method | Time per job (mean) | MPS peak | Process footprint peak |
| --- | --- | --- | --- |
| LaMa (Fast) | 1.5 s | – (CPU, ONNX) | 1.2 GB |
| RORem (Thorough) | 26.9 s | 8.9 GB | 10.4 GB |
| ObjectClear (With shadows) | 32.0 s | 7.0 GB | 8.6 GB |

Looked at on contact sheets (mask | LaMa | RORem | ObjectClear, 720 px each), best result per picture:
ObjectClear about 19, RORem 3 (a tower against the sky, a goods train, a column next to a relief), LaMa 1 (the edge of
a building against white sky), the rest even (small objects at the edge: all three good).

- Vehicles: LaMa and RORem leave a dark patch where the car stood, the shadow under it, at 4–48 % of the picture
  (a car at 4 % in a car park, 5 % on cobbles, 12 % beside two people). ObjectClear takes it away with the car and
  continues the street, kerb and parked cars behind it.
- ObjectClear invents in about 6 of 28: another taxi or car in a traffic jam, a crane at the edge of the sky, a
  kiosk where the bus stood, new ornaments where a figure of a relief was. LaMa and RORem paint a plain surface
  there instead (relief: a smooth stone face).
- Large buildings against the sky: RORem gave the cleanest sky; ObjectClear put another building there.

Decision (user, 2026-11-11): Auto takes ObjectClear whenever it is downloaded and allowed (not in a build with
commercially usable models only), whatever the size of the mask; without it LaMa below 15 %, RORem above as before.

## 7cc. ObjectClear beyond the painted mask: only lighter, never another face (2026-11-11, Mac mini M4 16 GB)

Hand test (user): a man painted out of a group photo (1.2 % of the picture), but 4.4 % changed. ObjectClear's
attention area ("effects", joined to the painted mask) spilled onto the neighbour's face and arm and onto papers on
the table, which were painted anew; the neighbour got a different face. In the spilled area the result was lighter
in 48 % and darker in 52 % of the pixels: no shadow, just a repainted neighbourhood.

New rule (remove.py `shadows()`, `other_faces()`): beyond the painted mask ObjectClear's area counts only where its
fill is lighter than the photo (Lab L, smoothed with sigma = half the mask growth, more than 3 units; a removed shadow
gets lighter), only the parts touching the grown mask, and never on a face: YuNet (the face detector of the face
restoration helper, 0.2 MB, already used by Restore) finds the faces; each face whose eyes, nose and mouth all lie
outside the painted mask is protected as an ellipse in its slightly enlarged square, where only the painted mask itself
is replaced (no soft edge) and the colour match does not measure. Without the face detector downloaded the lighter
rule alone applies; the engine log names the protected boxes. The painted mask is replaced as before; outside the
final area the photo stays to the pixel.

Measured on ObjectClear's cached raw result per case (one ObjectClear run each, seed 1, through the engine's
`_objectclear_fill`), then the engine's `remove_object` with the old and the new remove.py, so that only the rule
differs. Share = pixels changed outside the painted mask, of the whole picture (the grown edge of 1.5 % included).

| Set | Cases | changed outside the painted mask, before → after (mean) | after, range | beyond the grown mask, before → after |
| --- | --- | --- | --- | --- |
| 7bz/7ca (photos, RORem test pictures) | 11 | 14.3 % → 6.5 % | 2.2–13.2 % | 10.7 % → 3.0 % |
| 7cb (architecture) | 28 | 11.7 % → 6.0 % | 0.7–20.6 % | 9.6 % → 3.9 % |
| hand test (group photo) | 1 | 4.65 % → 1.08 % | | 3.84 % → 0.37 % |

The rule costs 0.02–0.2 s per picture (Lab and blur only around the marked area, YuNet at most 1280 px). Faces were
protected in 7 of 40 pictures (the two riders, the man at the shop door, the man beside the taxi, the woman beside the
limousine, the painted boy at the stop sign, the two men shaking hands, four people of the hand test).

What the contact sheets (original with mask | before | after) show:

- Shadows that still go: bicycle, vase with flowers, hand with flowers, cat (7ca), and the car shadows of 7cb (car
  park, cobbles, the street with two people, the parked cars); at the size of the sheets as before.
- Hand test: the neighbour's face stays identical: in his face square only the 168 pixels the user painted changed and
  4 in its corners outside the protected ellipse (before: 5092); his arm and the papers keep their original. Where the man's outline lies inside the neighbour's protected
  ellipse, a thin light sliver of it stays next to the neighbour's cheek and hand.
- What stays now: things ObjectClear removed along with the object that are lighter than what it paints there, such
  as the white flag pole of the flag picture (7cb, a diagonal ghost of the pole stays) and a small grey piece of the
  car beside the striped sleeve; the repainted sleeve, van lettering and neighbouring vehicles keep their original
  instead. A reflection in water that is lighter than the water would also stay (no such case in the sets).

Review fixes (same day): the lighter test, its smoothing and the touching check now run at most at 1024 px on the
longer side (ObjectClear's fill has no finer detail), the rest of the rule at full size. `shadows()` on a synthetic
24 MP picture (6000×4000, effects over 29 % of it), Mac mini: 0.23 → 0.05 s, peak of numpy/OpenCV allocations
555 → 76 MB (tracemalloc), process max RSS 948 → 437 MB. Faces are now looked for whenever ObjectClear ran (also a
neighbour in the soft edge of the mask), a face at the picture's edge keeps its whole ellipse, and a broken face
detector file no longer loses the result (a note says faces were not protected). Against the run above, 35 of the
40 results are bit-identical; the five photos with a longer side above 1024 px differ in 0.6–1.8 % of their pixels by at most
21 levels along the edges of the kept shadow area; changed share outside the painted mask within ±0.1 point.

## 7cd. Remove: Compare, people and click selection after the second hand test (2026-11-11, Mac mini M4 16 GB)

Hand test (user, conference photo and the bottles picture), after which Compare (one picture with each method on
this Mac) was added: 5 Compare jobs with LaMa, RORem and ObjectClear took 63–72 s for all three pictures. ObjectClear
invented a bottle where a red one was removed (LaMa and RORem clean), and at 23 % of the picture all three methods made
things up (ghosts, longer tables, objects), as expected for large areas.

People. With a man painted out of the back row (1.1 % of the picture), ObjectClear smeared the woman next to him,
who was not painted. Neither detector knew her: YuNet found five faces, not hers (small, looking down), and Apple
Vision's person masks (`VNGeneratePersonInstanceMaskRequest`, which Apple documents for up to four people) found the
four people in front, two of them merged into one. A probe with Vision's person rectangles
(`VNDetectHumanRectanglesRequest`, full and upper body) found 12 boxes, the painted man among them, but not her (at the
picture's edge, cut off). Added: Vision's person map protects every person of whom less than 10 % is painted from
ObjectClear's effects beyond the mask (grown by the mask growth), and the colour match does not measure on them; the
engine asks the app's helper only when ObjectClear ran. On her picture changes beyond twice the growth went from 0.36 %
to 0.11 % of the picture, but her face stays smeared: it lies in the soft edge of the painted mask, where ObjectClear's
fill is its own repainting of the whole picture at 512 px, not the original.

Tried and left out: effects beyond the mask only below half the painted object's height (shadows on the ground), on
ObjectClear's cached raw output of all 7cc cases plus this one, only the rule differing; changed beyond the grown mask
(mean): 7bz/7ca 3.04 → 2.48 %, 7cb 3.93 → 3.65 %, hand tests 0.53 → 0.49 %, the woman's picture 0.70 → 0.69 %. It does
not reach the soft edge and would keep shadows falling sideways, so it brings nothing for the case it was meant for.
For a person right beside the object Thorough or Compare is the choice (RORem left her as she was).

Click selection (SAM 2.1 tiny). A click on a green glass bottle gave a pattern of dots (every other pixel), so LaMa
left the bottle and RORem shreds of it. SAM's 256 px mask had been cut at 0 and then made big; now only the parts at
the click stay, one-pixel gaps are closed (3 × 3 at 256 px), holes are filled, and the model's values are made big
before the cut. The same bottle at three click points and all three candidates: one piece each (70 % of the bottle's
box, the rest background), no dots.

## 7ce. Photo upscaler 4xBHI_dat2_real against SwinIR and Real-ESRGAN (2026-11-11, Mac mini M4 16 GB)

4xBHI_dat2_real (DAT2, Philip Hofmann, CC-BY-4.0, the author's release `4xBHI_dat2_real.safetensors`, 139,792,588
bytes, SHA-256 1f651fe8…5b38f6) against SwinIR-M ×4 GAN (Enhance → Upscale) and Real-ESRGAN x4plus (the Upscale
page's model), all three through `photo_tools` (spandrel 0.4.2, MPS, the same tiling with overlap 32). One tile
after a warm-up; Metal = peak of `driver_allocated_memory`, sampled every 5 ms.

| Model | 256² tile | 384² | 512² | fp16 |
| --- | --- | --- | --- | --- |
| SwinIR-M ×4 GAN | 2.8 s, 2.3 GB | 6.3 s, 4.6 GB | 11.3 s, 7.2 GB | not taken (spandrel: no half), same result |
| Real-ESRGAN x4plus | 0.9 s, 1.2 GB | 2.0 s, 2.4 GB | 3.6 s, 4.5 GB | 0.66 s at 256², max diff 2, mean 0.06 |
| 4xBHI_dat2_real | 3.6 s, 3.5 GB | 8.1 s, 6.2 GB | 14.6 s, 11.5 GB | not taken (spandrel: no half), same result |

Five photos of the RORem test set made web-like (512 px, saved as JPEG quality 60), enlarged to 2048 px with the
largest tile within 10.8 GB (a 16 GB Mac's Metal budget less 1 GB): SwinIR 11.2 s each (one 512 tile), Real-ESRGAN
3.5 s, DAT2 32.0 s (tile 384; 512 needs 11.5 GB). DAT2 takes about 3 × SwinIR's and 9 × Real-ESRGAN's time; a 1024 px
photo would take about 2 minutes, one of 2048 px about 8.

Seen at full size (crops 512² of the 2048 px results): on the car, the high-rise, the limousine and the two men DAT2
keeps the most natural texture (asphalt grain, brick, the emblem's detail), where Real-ESRGAN smooths into plastic and
SwinIR paints harder edges; faces are about even. On the noisiest picture (grey foliage before a house) DAT2 turned
the noise into a fine grid pattern, worse than both others there.

In the app (Enhance → Upscale ×4 → Natural (slow), test build 2026-11-11, queue free before and after): the variant
was downloaded on first use and its checksum matched; a 512 px photo became 2048 px in 23.5 s from queue to result,
the first download included (the engine's photo tool step 18.8 s). The variant's own tile table let `metal_tile` take
one 512 tile on the empty 16 GB Mac (Metal budget 12.7 GB less 1 GB): peak 12.3 GB, swap unchanged (748 → 732 MB).

## 7cf. Face detailer (Refine faces) with SD 1.5 and SDXL (2026-11-13, Mac mini M4 16 GB)

Test build, Text to image, seed 1234, each model with the maker's settings: epiCPhotoGasm (SD 1.5, 25 steps,
guidance 7) and Juggernaut-XL-v7 (SDXL, 35 steps, guidance 4.5, DPM++ 2M SDE). Four prompts (full body 2:3, group
and street 3:2, close-up portrait 1:1; SD 1.5 at 512/768, SDXL at 832/1216/1024), each without and with Refine faces
at strength 0.4. Queue lock held by the test throughout (no okAI or LmAI job); swap 0.3–0.9 GB, no growth. Times from
queue to result; "peak" is the job's measured footprint.

| Model, picture | Without | With | Faces refined | Peak without / with |
| --- | --- | --- | --- | --- |
| SD 1.5, full body | 23.0 s¹ | 45.4 s | 1 | 4.8 / 4.9 GB |
| SD 1.5, group (backs turned) | 23.0 s | 23.7 s | 0 | 4.8 / 4.8 GB |
| SD 1.5, street | 23.0 s | 70.8 s | 4 | 4.8 / 4.9 GB |
| SD 1.5, portrait | 13.8 s | 14.6 s | 0 (fills the picture) | 4.8 / 4.8 GB |
| SDXL, full body | 155.0 s¹ | 197.5 s | 1 | 10.0 / 10.1 GB |
| SDXL, group | 134.8 s | 376.5 s | 4 | 9.8 / 10.1 GB |
| SDXL, street | 136.7 s | 340.8 s | 3 | 10.1 / 10.2 GB |
| SDXL, portrait | 140.1 s | 140.0 s | 0 (fills the picture) | 8.9 / 9.0 GB |

¹ The first job of each model also loaded it (34.1 s and 155.0 s); the SD 1.5 row shows the later jobs' 23 s.

Per face about 10–25 s with SD 1.5 and 40–70 s with SDXL (a pass at the picture's size with 40 % of the steps, plus
finding the faces); no new memory peak, the inpainting pipeline shares the loaded model.

The first run refined no face with SD 1.5: Restore's face finder leaves out faces whose landmarks spread less than
14 px (CodeFormer can not restore them), and a 29 × 37 px face in a 512 × 768 picture spreads about 12. The detailer
now takes faces from 6 px (`FACE_DETAIL_MIN`); YuNet at its threshold 0.7 found no face on the group seen from behind.

Seen at full size: the SD 1.5 full-body face turned from smeared features into a clean face; SDXL's group faces got
sharper eyes, teeth and skin, the people stay recognisable (one man gained stubble); no seams. In the SDXL street
one blurred figure became a clear man; with the tiniest faces the head and shoulders around them are painted too, so
another blurred figure became a different passer-by and a back of a head a profile, plausible but a change of the
scene.

Image to image (same build, SD 1.5, the full-body picture as input, strength 0.6, "red coat" added): 1 face refined,
29.6 s, peak 3.8 GB, the face clean and without seams.

## 7cg. Extend (outpainting): FLUX.2 [klein] 4B with and without the outpaint LoRA, Juggernaut XL (2026-11-13, Mac mini M4 16 GB)

Test build, five SDXL pictures (street, interior, group of friends, landscape, oil painting; 1216 × 832), each
extended left and right by 15 % and on all four sides by 25 %, seed 77, result 1216 × 832. Queue lock held by the
test throughout (no okAI or LmAI job); swap 0.9 GB at the end, no growth. Times from start to result; "peak" is the
job's measured footprint.

| Variant | Way | Time per picture | Peak |
| --- | --- | --- | --- |
| A | klein 4B (distilled), AI Canvas Extend today (prefill + inpaint, 4 steps) | 100–126 s | 9.0–9.5 GB |
| B | klein 4B (distilled) + fal outpaint LoRA 1.1, green border, edit, fixed prompt, 4 steps, guidance 1 | 104 s (129 s with load) | 10.1 GB |
| C | Juggernaut XL v7, AI Canvas Extend today | 139–145 s (160 s with load) | 10.2 GB |
| D | klein **Base** 4B + LoRA 1.1, 50 steps, guidance 4 (2 pictures) | 2504–2585 s | 10.1 GB |

The LoRA came as the repo's ComfyUI file (`…_comfy_converted.safetensors`, `diffusion_model.*` names); the PEFT file
(`flux-outpaint-lora.safetensors`, `base_model.model.*` with FLUX.2 original names) is refused by the LoRA import
("Target modules … not found"), a renaming fault of the import.

Seen at full size:

- **A:** in 4 of 10 cases (interior 15 %, landscape 15 % and 25 %, painting 25 %) the smeared prefill bars stay,
  the model does not paint over them; the other 6 are good.
- **B:** all 10 extended coherently, no seams; people cut by the edge are completed (group 15 %: both half people
  become whole). But the whole picture is redrawn with a green cast: in the known part green rises by 5–19 of 255 on
  average (mean difference 6.5–17.7). The original would have to be put back and the new border colour-matched.
- **C:** all 10 extended; in the group (15 %) ghostly, greenish faces at both edges.
- **D:** no green cast (a slight shift to magenta instead), quality like B, but 42–43 minutes per picture.

In the app (test build, same day, queue lock held, no okAI or LmAI job): AI Canvas → Extend with FLUX.2-klein-4B
now takes route B with the pinned PEFT file (`flux-outpaint-lora.safetensors`, loaded unchanged since the LoRA import
fix), then puts the original back and matches the border's tone along the edge (blend_into). The same ten cases with
the source prompts, plus the landscape (15 %) without a prompt: 104–126 s per picture (147 s for the first, with the
73 MB download and loading), peak 10.0–10.2 GB, plan 11.6 GB. All eleven extended without seams, the known part
unchanged, the people cut by the edge completed with right faces and hands; the green cast stays only as a slight
tint in the widest borders (25 % on all sides). Phase correlation of route B against the originals: no shift in any
case, so no realignment is needed.

FLUX.2-klein-9B on today's route (prefill + inpaint, 4 steps, guidance 1, the same ten cases and prompts, test build,
queue lock held): 212–268 s per picture, peak 10.9–13.0 GB, swap 1.4 GB at the end. The smeared prefill bars stay in
7 of 10 (street both, interior 15 %, landscape both, painting both); interior 25 % and the group both are good. Cause
in diffusers 0.41: Flux2KleinInpaintPipeline always takes the start picture as a reference too
(`ref_images = [image_latents_encoded]`), so with an extension it shows the model the smeared bars, which the editing
model keeps.

FLUX.2-klein-9B with the green border and the fixed prompt, without a LoRA (the outpaint LoRA is made for 4B; same
ten cases, 4 steps, guidance 1, test build, queue lock held): 216–270 s, peak 10.7–11.8 GB. The border stays green in
all ten (black in the landscape at 15 %); the model keeps the green as part of the picture. Without the LoRA the
green border does not work.

With the stand-in (test build, FLUX.2-klein-9B chosen, klein 4B installed beside it): the three 9B failures interior
15 %, landscape 15 % and painting 25 % ran on 4B with the LoRA, 106–121 s, peak 10.1 GB, all three extended without
bars or seams; each job carries the note.

## 7ch. FLUX.2 [klein] inpainting: the start picture as reference, without it, or with the mask blanked (2026-11-14, Mac mini M4 16 GB)

Flux2KleinInpaintPipeline (diffusers 0.41.0, unchanged on main and in 0.43.0) always takes the start picture as
reference tokens too (`ref_images = [image_latents_encoded]`, line 1136). Probe on VulKara's own engine (source copy,
no app change), only the reference swapped: **R** as today, **N** reference tokens dropped, **M** reference with the
masked part's latents set to 0 (the VAE's mean). Extensions took the prefill + inpaint route (outpaint LoRA and 4B
stand-in switched off). 4 steps, guidance 1, seed 77. Queue lock held throughout, no okAI or LmAI job; swap 0 GB
before the 4B series, 1.0 GB left from an aborted 9B load before the 9B series, 1.0 GB after. Cases: bottles (green
bottle → "a shiny red apple"), fox → "a grey wolf", cabin → "empty sandy lake shore … no building", landscape and
street from 7cg extended left and right by 15 %. 9B ran R and M only (N was the worst in all five 4B cases).

| Model | Variant | Time per picture | Peak |
| --- | --- | --- | --- |
| klein 4B | R | 114–116 s (126 s with load) | 9.4–10.0 GB |
| klein 4B | N | 51–52 s | 7.9–8.1 GB |
| klein 4B | M | 101–102 s | 8.9–9.1 GB |
| klein 9B | R | 255–259 s (223 s for the first) | 10.9–11.7 GB |
| klein 9B | M | 213–214 s | 10.7–11.9 GB |

R ran first for each case, so it alone encoded the case's new prompt; the 12–17 % lead of M over R is most likely that,
not the blanking (open, not checked). N's halving is real: half the image tokens.

Seen side by side:

| Case | 4B R | 4B N | 4B M | 9B R | 9B M |
| --- | --- | --- | --- | --- | --- |
| bottle → apple | bottle gone, no apple | box and pink blob, seam | like R | like 4B R | like R |
| fox → wolf | wolf in the fox's pose and tail | wolf, square seam in the snow | **own wolf, no seam** | fox pose and tail | **own wolf**, faint edge |
| cabin gone | **clean** | picture in picture | trees, rectangle visible | clean | clean |
| landscape 15 % | **prefill bars stay** | extended, hard seams | **extended**, light haze left | **bars stay** | **extended**, smudge at one edge |
| street 15 % | **clean** | wrong scale, seams | seam on the right | **blur left, bar right** | **clean** |

- N (no reference) loses the picture's context: seams and pasted-looking parts in all five 4B cases.
- M fixes every case where R kept the prefill bars (4B landscape, 9B landscape and street) and lets a repaint leave
  the old shape (wolf); it is worse than R where R was already clean (4B cabin, 4B street).
- No apple in any variant: the mask (130 × 370 px around the bottle) or 4 steps; not a reference effect.

## 7ci. ObjectClear painting the object again: caught by its edges (2026-11-14, Mac mini M4 16 GB)

Hand test (test build): the bottles picture with a 16 % mask (the blue bottle painted loosely with the brush, the
orange one chosen with Select subject); With shadows left both bottles paler, Auto (ObjectClear) painted the blue one
dark grey, LaMa removed both. Probe on the engine's own code (queue lock held, no okAI or LmAI job), ObjectClear's raw
output and the app's result after colour match and blend, seeds 1 and 2:

| Mask | Seed 1 | Seed 2 |
| --- | --- | --- |
| both bottles | dark and olive bottles painted | both removed |
| blue bottle, brush | a brown bottle painted | a clear bottle painted |
| orange bottle, Select subject | removed | removed |

Raw output and app result look alike: the colour match does not cause it. Signal: correlation of the grey gradients
inside the painted mask, result against photo. The three failures 0.46–0.63, the three removals 0.08–0.21; all 128
kept results of 7bz–7cd (LaMa 39, RORem 39, ObjectClear 50; arch/run, arch/run2, oc45 before/after) at most 0.21,
median 0.01–0.04. Limit 0.35 (`remove.KEPT`); above it the part is filled again as Auto without ObjectClear.

In the app (test build, queue lock held): Auto on the same mask, seed 1: "ObjectClear kept the object: filled again
without it", then RORem (16 %), 66 s, peak 8.8 GB, both bottles gone; seed 2: ObjectClear kept its result, 35 s,
7.1 GB, both bottles gone. Only three failures are known, all on this picture; other kinds of pictures are open.

## 7cj. ObjectClear beside an unpainted person: soft edge and effects (2026-11-15, Mac mini M4 16 GB)

Follow-up of 7cd (the woman beside the painted man in the conference picture, 1024², grown by 15 px). On
ObjectClear's cached raw output of all 41 cases of 7cc/7cd (the engine's 0.9.0 code, only the rule differing; queue
lock held, no okAI or LmAI job; no person map, as in 7cc). Her area: the box left of the mask (60 × 145 px) without
the painted part; "changed" = more than 8 of 255 in any channel.

| Rule | Her area changed | Mean diff there | Changed beyond the grown mask (mean, 41 cases) |
| --- | --- | --- | --- |
| 0.9.0 | 63.6 % | 37.3 | 3.53 % |
| LaMa's fill in the soft edge beyond the painted mask | 63.4 % | 38.5 | 3.51 % |
| no soft edge (the original right up to the painted mask) | 18.4 % | 16.1 | 2.38 % |

Most of the damage does not come from the soft edge: ObjectClear repaints her as another figure in its own 512 px
picture, its effects map covers her upper body, and as the repaint is lighter than her dark jacket, `shadows()` takes
it as a removed shadow. LaMa in the soft edge changes nothing (LaMa repaints that strip too); without the soft edge her
face stays, but a hard seam and a light patch of ObjectClear's fill on her chest remain, so neither is usable.

Also tried: a part of the effects counts only where the detail stays (a shadow changes the light, not the texture),
measured as the correlation of the high-pass lightness, fill against original, per part. It does not separate: the
removed shadows of 7bz/7ca 0.02–0.07 (ObjectClear's fill has little detail at 512 px), her parts 0.29–0.34. Left
out; for a person right beside the object Thorough or Compare stays the choice (7cd: RORem left her as she was).

## 7ck. Cross-attention K/V of the prompt once per picture (L2, 2026-11-15, Mac mini M4 16 GB)

The idea from protoart-studio (`kv_cache.py`, no figure given): the prompt is the same in
every step, so the `to_k`/`to_v` projections of each cross-attention layer could be computed once per picture. Own
probe on the UNet alone (diffusers 0.41.0, torch 2.14.1, MPS, float16, batch 2 as with guidance, same random latents
and prompt states, 20 steps, warm-up first, best of three alternating runs; queue lock held, no okAI or LmAI job, swap
225 MB unchanged): each layer's `to_k`/`to_v` replaced by one that keeps its output while its input is the same tensor.

| Model | Cross-attention layers | Without | With | Faster | Same result |
| --- | --- | --- | --- | --- | --- |
| Juggernaut-XL-v7 (SDXL), 1024² | 70 | 76.77 s | 76.06 s | 0.9 % | bit-equal |
| epiCPhotoGasm (SD 1.5), 512² | 16 | 20.49 s | 20.45 s | 0.2 % | bit-equal |

As estimated beforehand (77 prompt tokens against 4096 or 16384 picture tokens: the projections are about 1–2 % of
the UNet's work), far below the 5 % the todo asked for. Not built in.

## 7cl. SeedVR2-3B through mflux against Real-ESRGAN and DAT2 (U1, 2026-11-15, Mac mini M4 16 GB)

SeedVR2-3B (Apache-2.0) as mflux 0.24 runs it (`SeedVR2`, `ModelConfig.seedvr2_3b()`): only the two files it needs,
`seedvr2_ema_3b_fp16.safetensors` and `ema_vae_fp16.safetensors` of `numz/SeedVR2_comfyUI` at revision 09ced710
(6.8 GB, 77 s download, test cache on FangX). The five 512 px web-like photos of 7ce (JPEG quality 60) to 2048 px,
seed 42, softness 0; queue lock held, no okAI or LmAI job; peak = MLX's `get_peak_memory` per picture.

| Model | Per picture | Peak | Swap after |
| --- | --- | --- | --- |
| Real-ESRGAN x4plus (7ce) | 3.5 s | 4.5 GB | – |
| 4xBHI_dat2_real (7ce) | 32.0 s | 6.2 GB | – |
| SeedVR2-3B, 8 bit | 118.4–121.0 s | 15.52 GB | 0.22 → 2.31 GB |
| SeedVR2-3B, 16 bit | 127.6–148.8 s | 18.08 GB | 2.22 GB |

Seen at full size (crops 512² of the 2048 px results against bicubic, Real-ESRGAN and DAT2): SeedVR2 is the best of
the three on every picture. Faces become faces (the conference men's eyes and glasses, the woman crossing the street,
where Real-ESRGAN and DAT2 made masks), the noisy grey foliage becomes leaves and clapboards instead of a grid, the
limousine's windows and door lines are clean. It invents, too: the taxi's number plate is new lettering, and the
high-rise's left façade has more window strips than the photo shows. On a 16 GB Mac at 2048 px it is not usable as it
is: four times DAT2's time, and its peak fills the memory and pushed 2 GB into swap (the model card's ~21 s on an M2
Ultra does not carry over).

Smaller outputs and mflux's low-ram saver (`MemorySaver`: 1 GB MLX cache limit, the transformer freed before
decoding, the VAE tiled where mflux allows it), 8 bit, a fresh model per picture with the saver (as one app job),
the same five photos; queue lock held, swap 0.4–1.8 GB throughout, not growing:

| Output | Plain | Low-ram |
| --- | --- | --- |
| 1024 px | 31.3–39.0 s, 15.46 GB | 36.0–38.1 s, 11.24 GB |
| 1536 px | 67.9–72.8 s, 15.49 GB | 75.0–75.1 s, 11.26 GB |
| 2048 px | 118.4–121.0 s, 15.52 GB | 126.8–127.0 s, 11.29 GB |

The low-ram picture at 2048 px is bit-equal to the plain one; the peak drops by 4.2 GB to within a 16 GB Mac's Metal
budget (12.7 GB) for about 7 % more time. The peak hardly depends on the output size; the time grows with the pixels.
At 1536 px the conference men's faces look as good as at 2048 px (crop scaled to the same size).

In the app (test build 2026-11-15, Enhance → Upscale ×4 → Detailed, queue lock held throughout, swap 0.27 → 0.26 GB):
the first job downloaded both files through the app (75 s) and took 207 s in all; 512 → 2048 px 132 s after the
download, 512 → 1024 px 38 s, 1024 → 2048 px (×4 asked, made smaller to the limit with a note) 128 s; peak 10.3–11.1 GB.
The app's 2048 px result is bit-equal to the probe's low-ram one. A stop while loading ended the job after 27 s (the
loading is not interrupted), one in the upscaling phase after 1 s; the next job ran normally (38 s).

## 7cm. Cutting out: Apple Vision against BiRefNet lite (N1, 2026-11-15, Mac mini M4 16 GB)

Apple Vision's `VNGenerateForegroundInstanceMaskRequest` through the app's own helper (`subject-mask`, as Select
subject uses it, all instances) against the photo tool *Remove background* (BiRefNet lite, ONNX fp16 on the CPU,
`photo_tools.apply`, output mask). Each run in its own process as a job runs (`/usr/bin/time -l`), after one warm-up;
15 pictures: the five example pictures, the bottles, the conference picture of 7cd and eight of the RORem test set
(1024 px); queue lock held, no okAI or LmAI job, swap 0.26 GB unchanged.

| | Apple Vision | BiRefNet lite |
| --- | --- | --- |
| Time per picture | 0.12–0.33 s (median 0.15) | 5.23–5.67 s |
| Peak of the process | 0.04–0.06 GB | 9.93–9.94 GB |
| Download | none (macOS 14) | 0.1 GB once |
| Subject found | 12 of 15; none in three scenes without a subject (cabin, street, lighthouse: exit 4) | always something |

Masks (threshold 0.5) where both found one: one clear subject (astronaut, fox, bottles, mushroom, flower, the two
towers) IoU 0.95–0.99, both cut cleanly; Vision's edge is a little softer (1–3 % of the picture between 5 and 95 %
against 0.4–1.5 %), at full size a faint dark rim on the fox's white tail, BiRefNet's crisper. Several things or a
scene: Vision keeps every foreground instance (the plate with the cheese and the glasses beside the wine, the whole
crowd, all eight horse pictures), BiRefNet the most striking one (only a lamp post of a street with high-rises, three
of the crowd's faces); IoU 0.004–0.87. Both made a dark blob of the conference table's shadow. Neither is better on
every picture; Vision is 35 times faster and needs no memory to speak of.

In the app (test build 2026-11-15, Enhance → Remove background → Apple Vision (fast), queue lock held): the fox cut out
in 3.9 s with the engine's start, the bottles' mask in 0.2 s, footprint 0.18 GB; BiRefNet on the fox 6.8 s, 9.35 GB.
The cabin (no subject) ended at once with "Apple Vision found no subject in this picture: try Standard (BiRefNet)".

## 7cn. LoRA training on 16 GB: mflux's memory options, and Z-Image Turbo (T1, 2026-11-16, Mac mini M4 16 GB)

The app's trainer (engines/mlx/train.py: mflux 0.24, quantized base, gradient checkpointing) on 6 AI example pictures,
512 px, rank 16, 12 steps, one run after another under the queue lock. Peak is the process footprint (sampled every
0.5 s), swap as vm.swapusage before and after. On 16 GB the trainer picks a 4 bit base for klein 4B (`choose_bits`).

| Run | Base | s per step | Whole run | Peak | Swap before → after |
|---|---|---|---|---|---|
| klein 4B as the app trains today | 4 bit | 15.1 | 217 s | 11.49 GB | 0.21 → 1.63 GB |
| klein 4B, `cache_limit_gb: 2` | 4 bit | 15.4 | 216 s | 8.54 GB | 1.01 → 0.60 GB |
| klein 4B, `low_ram: true` | 4 bit | 15.1 | 215 s | 9.79 GB | 0.60 → 0.59 GB |
| Z-Image Turbo (mflux example targets, ostris training adapter v2) | 8 bit | 18.1 | 285 s | 13.25 GB | 0.59 → 3.41 GB |

| klein 4B as the app trains now (`cache_limit_gb: 2` on Macs below 32 GB, train.py `cache_limit`) | 4 bit | 15.2 | 214 s | 8.37 GB | 0.89 → 0.83 GB |
| Z-Image Turbo, `cache_limit_gb: 2` | 8 bit | 18.1 | 283 s | 13.24 GB | 0.83 → 2.22 GB |
| Z-Image Turbo, `cache_limit_gb: 2` | 4 bit | 17.1 | 264 s | 10.24 GB | 0.95 → 0.94 GB |
| ERNIE-Image-Turbo, `cache_limit_gb: 2` (mflux example targets, no adapter) | 4 bit | 21.4 | 309 s | 10.90 GB | 1.18 → 1.12 GB |
| ERNIE-Image-Turbo, `cache_limit_gb: 2` | 8 bit | 23.3 | 360 s | 14.32 GB | 1.12 → 3.71 GB |

- MLX's buffer cache is what grows: bounding it (`cache_limit_gb`) takes 3 GB off the peak at the same speed and the
  swap no longer grows; `low_ram` (pictures encoded to disk first) saves less (1.7 GB).
- The per-step time on the M4 equals the M2's (about 15 s, section 8).
- Z-Image Turbo trains with mflux 0.24 as it is; at 8 bit it is too heavy for 16 GB (2.2-2.8 GB swap, the cache limit
  does not lower its peak); at 4 bit with the cache limit it fits (10.2 GB, no swap, 17.1 s per step). mflux fetches its
  training adapter (ostris/zimage_turbo_training_adapter, Apache-2.0, 338 MB) into `~/Library/Caches/mflux/loras`, not
  into HF_HOME (`MFLUX_CACHE_DIR` moves it); removed after the run.
- ERNIE-Image-Turbo (Apache-2.0, as ERNIE-Image) trains with mflux 0.24 without a helper adapter; 4 bit fits 16 GB
  without swap, 8 bit needs 24 GB. The memory plan with ERNIE's generating activations (2.5 GB) over the base
  estimates 11.2 GB for 4 bit and 16.5 for 8 (measured 10.9 and 14.3): 16 GB → 4 bit, 24 GB → 8 bit.
- In the app (test build 2026-11-16, Training → Z-Image-Turbo, 6 AI example pictures, *Quick test*, queue lock held):
  4 bit with the cache limit as planned (`choose_bits`, `cache_limit`), 100 steps (102 with the last epoch) in 1844 s,
  about 17.3 s per step, peak of the training process 10.0 GB; the adapter came pinned into the helpers folder and
  nothing went to `~/Library/Caches/mflux`. The LoRA (`family: z_image`, 35 M parameters) made a picture at 768 px with
  8 steps on MLX (9.7 s per step, peak 8.6-12.2 GB) and on Diffusers (101 s, Metal 12.0 GB). Swap rose only while
  the Diffusers engine loaded after the MLX one (+1.4 GB for a few seconds, back afterwards; 5.3 GB the first time,
  with its one-time preparation of the model), not while training.
- ERNIE in the app (test build 2026-11-16, Training → ERNIE-Image-Turbo, the same 6 pictures, *Quick test*): 4 bit with
  the cache limit, timesteps 1-8 as in mflux's example, 100 steps (102) in 2195 s, about 21.4 s per step, peak of the
  training process 11.0 GB; swap 0.95 GB at the start, at most 1.93 GB over training and the picture after it (not
  told apart). The LoRA (`family: ernie`, 506 of 506 keys) made a picture at 768 px with 8 steps on MLX in 122 s (peak
  8.3 GB); against the same seed without it the picture turned soft and the fox's eyes closed: the LoRA took the look
  of the 6 AI example pictures, as expected from such a set.
- The Base models in the app (test build 2026-11-17, imported through Models: Z-Image-Base in 123 s, ERNIE-Image-Base
  in 143 s; Training, the same 6 pictures, 512 px, *Quick test*, rank 16; peak of the training process from `top`,
  1 GB steps; swap before → after training and the picture):

  | Base model | Training (100 steps, 102 with the last epoch) | s per step | Peak training | Picture 768 px with the LoRA (MLX) | Peak picture | Swap |
  |---|---|---|---|---|---|---|
  | Z-Image-Base (4 bit, cache limit) | 1667 s | 15.8 | about 10 GB | 39 steps, guidance 4: 779 s | 12.2 GB | 0.48 → 0.96 GB |
  | ERNIE-Image-Base (4 bit, cache limit, timesteps 5-45) | 2237 s | 21.4 | about 11 GB | 50 steps, guidance 4: 1599 s | 10.2 GB | 0.96 → 0.88 GB |

  Both fit 16 GB as the Turbo models do, at the same per-step time. The pictures take long because the Base models
  ask for 39 and 50 steps with guidance (two passes per step). ERNIE's fox is clean; Z-Image-Base writes the trigger word as small text
  into the bottom right corner. The same prompt and seed without the LoRA (789 s, 12.0 GB) shows that text too, only
  fainter: the unknown word in the prompt causes it, the LoRA from 100 steps on 6 pictures makes it sharper and adds a
  thin line along the top edge. The fox itself is clean in all three pictures.

## 7co. Creative upscaling as SDXL tiles with the Tile ControlNet (K1, 2026-11-16, Mac mini M4 16 GB)

The five 512 px photos of 7cl, first to 2048 px with DAT2 (7ce), then painted again in 9 tiles of 1024 px (¼ overlap,
Gaussian weights with sigma half a tile, as protoart's tiled.py) through the app's Diffusers engine: one img2img job
per tile with epiCRealism XL v8, ControlNet Union ProMax in tile mode, 20 steps, CFG 6, seed 42, a neutral photo
prompt; the engine's memory plan put the ControlNet in 8 bit (1.3 GB). Queue lock held; a first probe that loaded
everything in 16 bit without the plan reached 18 GB and swapped, it was stopped.

| Strength, ControlNet weight | Per picture (9 tiles) | Peak | Swap |
| --- | --- | --- | --- |
| 0.3, 1.0 | 385-409 s | 11.13-11.20 GB | flat |
| 0.45, 1.0 | 550-574 s | 11.13-11.19 GB | flat |
| 0.6, 0.5 (two pictures) | 714-736 s | 11.13-11.20 GB | flat |

Seen at full size (512² crops against DAT2 alone and SeedVR2's 2048 px low-ram result of 7cl): at 0.3 and 0.45 with
the ControlNet at full weight the tiles keep so close to the blurred DAT2 picture that hardly anything changes (the
woman crossing the street keeps her mask-like face, the dark facade's windows stay smears). Loosened (0.6, weight 0.5)
the brick shows texture and the woman gets a face, but another, younger one, and the taxi's sign new lettering;
SeedVR2 rebuilds the face closer to the photo and draws the windows and the grille cleanly in about a fifth of the
time (132 s in the app). No tile seams were seen. Only photos were tried, no generated pictures.

## 7cp. LTX-2.3 text to video with sound: ltx-2-mlx against ComfyUI GGUF (2026-11-17, Mac mini M4 16 GB)

One clip of 2 s with sound (768×512, 49 frames at 24 fps, seed 42, the same prompt: a fox in snow at sunrise with
footsteps and birdsong), both through the distilled two-stage path of upstream: 8 steps at half size, the latent ×2
with the spatial upscaler 1.1, 3 refining steps, CFG 1, the same sigmas. Queue lock held, test folders on FangX, the
time from start (loading and text encoding included) to the saved mp4.

| Route | Weights | Time | Peak | Swap |
| --- | --- | --- | --- | --- |
| A: ltx-2-mlx 0.18.0 (MIT), `--distilled` | dgrauet/ltx-2.3-mlx-q4 (int4, 19 GB of files) + Gemma 3 12B MLX 4 bit (7.5 GB) | 333 s | 14.36 GB | +0.5 GB |
| B: the app's ComfyUI 0.44 runtime | unsloth Q4_K_S GGUF (13.1 GB) + Comfy-Org Gemma 3 12B fp4_mixed (9.4 GB), VAEs, connectors | 1037 s | 21.13 GB | +0.55 GB |

- Route A again the same evening (one queue job, in this order; the first run of the day above had cold files):

  | Run | Time | Peak | Swap |
  | --- | --- | --- | --- |
  | 5 s (121 frames) with sound | 494 s | 14.49 GB | flat (0.3 → 0.5 GB) |
  | 2 s from a start picture (`--image`, the square fox.jpg cropped to 3:2) | 256 s | 14.49 GB | flat |
  | 2 s, `--low-ram` (transformer blocks streamed from mmap) | 229 s | 14.38 GB | flat |

  The peak does not come from the transformer (low-ram leaves it unchanged); the VAE decode stayed at 7.7 GB (2 s)
  and 8.9 GB (5 s) of Metal. The 5 s clip keeps the fox steady over all 121 frames; the start picture is kept and
  the fox starts to walk; low-ram gave the same clip as without.
- The app's own path (`engines/mlx/ltx23.py`, run in the LTX test venv with no `ffmpeg` on PATH): ltx-2-mlx's
  prompt encoder loads Gemma and the connector together (8.0 + 6.3 GB, the 14.4 GB peak above); loaded one after the
  other, with Gemma freed once its hidden states are computed, and the transformer streamed (`low_ram_streaming`),
  2 s at 768 × 512 took 249 s at a peak of **8.0 GB** in all (decoding 6.9 GB), swap flat; the mp4 written with PyAV
  (H.264 + AAC 48 kHz stereo, AI notice in the metadata). PyAV's wheels carry FFmpeg with libx264/libx265 (GPL): the
  app encodes with Apple's `h264_videotoolbox` instead (synthetic 49 frames + tone: 49 frames, 2.04 s, AAC stereo).
- In the app (test instance, test DMG, 2026-11-17): MLX runtime brought to the new lock at start (ltx-2-mlx archive at
  its commit, content hash checked; av and mlx-arsenal added, 2 s), LTX-2.3 installed from Models → Recommended (20.5 GB
  in 3 min, plan 11.8 GB, fits 16 GB), Gemma from the button on the Video page (7.5 GB in 1.5 min, pinned and checked).

  | Run in the app | Size | Time | Peak |
  | --- | --- | --- | --- |
  | 2 s from the prompt, with sound (6 runs, 3 of them with the page captured every 3 s) | 896 × 512 | 305-333 s | 8.3-9.1 GB |
  | 5 s from the prompt, with sound | 896 × 512 | 581 s | 9.6 GB |
  | 5 s from a start picture (through the page) | 704 × 704 | 618 s | 8.0 GB |
  | 2 s at 720p without sound | 1280 × 704 | 470 s | 8.3 GB |
  | 5 s at 720p with sound (the example clip, seeds 2026 / 7 / 42) | 1280 × 704 | 1090-1151 s | 11.1-11.6 GB |

  Two runs (2 s and 5 s, right after a failed start-picture run while pages were switched) ended in Metal's GPU
  watchdog (`kIOGPUCommandBufferCallbackErrorTimeout`, ml-explore/mlx#3267, closed by MLX as won't fix; its maintainer
  advises `AGX_RELAX_CDM_CTXSTORE_TIMEOUT=1`). Not seen again: 6 of 6 runs without the variable, 5 of 5 with it (same
  times, 310-345 s for 2 s); the app sets it for the MLX engine and trainer. The start picture first failed: ltx-2-mlx
  compresses it with the ffmpeg program as well; the app does that one frame through PyAV like Lightricks' pipeline.
- A: stage 1 9-22 s per step, stage 2 42-50 s per step, decoding with sound 15 s (its own tiling, Metal peak 7.7 GB).
  It calls the `ffmpeg` program (14 places in its code, `find_ffmpeg`); the app has none, it writes videos through
  PyAV. Its lock pins 62 packages, 13 with known OSV advisories (pillow 12.1.1, transformers 5.3.0, urllib3 2.6.3,
  requests 2.32.5 and others): test venv only, an app runtime would need its own pins.
- B: started with the app's flags but without its memory node (no LOW_VRAM streaming), so ComfyUI loaded Gemma
  (11.2 GB) and the transformer (12.8 GB) completely; most of the footprint stayed in mapped file pages, the swap grew
  little. Gemma as unsloth GGUF did not load: ComfyUI-GGUF builds Gemma's tokenizer with `protobuf`, which the app's
  ComfyUI runtime does not have (`sentencepiece` 0.2.2 is pinned); Comfy-Org's safetensors carry the tokenizer.
- Seen frame by frame and as a spectrum: A's fox is well formed and steady in warm backlight, the sound shows bird-like
  tonal lines. B's fox is well formed too but the picture has a strong blue cast and the fox leaves the frame at the
  end; the sound shows footstep clicks. One seed each, not a quality ranking.
- Licences: LTX-2 Community License (free below USD 10 M yearly revenue; redistribution with the licence), Gemma Terms
  of Use (2026-04-01: recipients get the agreement and the use restrictions, a Notice file for non-hosted copies,
  Google claims no rights in outputs, may restrict usage remotely).
- Downloads: huggingface_hub's Xet transfer (hf_xet 1.4.2) stalled twice with open connections and 0 bytes in, without
  any timeout; plain HTTP (`HF_HUB_DISABLE_XET=1`) with `HF_HUB_DOWNLOAD_TIMEOUT` ran through at 60-90 MB/s.

## 7cq. Four SDXL models for the recommended list (Neue Modellliste, 2026-11-18, Mac mini M4 16 GB)

Candidates from the list of 2026-11-03 (plans/LOCALLY_UNCENSORED_STUDY.md 4), licences read at the source (Hugging Face
API and the licence texts): Animagine XL 4.0 (cagliostrolab, CreativeML Open RAIL++-M), RealVisXL V5.0 (SG161222, Open
RAIL++-M), NoobAI-XL 1.1 (Laxhar, Fair AI Public License 1.0-SD: derivatives under the same licence, outputs free),
Juggernaut XL v9 (RunDiffusion, CreativeML OpenRAIL-M; on Hugging Face, so without the Civitai token v7 needs). Not
measured: SD Turbo (SD 2.1 at 512 px, SDXL Turbo is listed already), WAI-illustrious-SDXL (left out for now).
Imported through Models (Hugging Face, Diffusers folders, 6.5 GB each, 83-163 s), then as 7bs: Hardware → Benchmark over
CDP, five pictures, the model's own settings, 1024², the benchmark prompt and seed, one model per queue lock, no other
job on the mini. Test DMG 0.9.0 369b0af+ (Animagine's first series 99b9276+).

| Model | Maker settings (as imported) | s/step | First picture | Pictures 2–5 | Peak (first / 2–5) | Plan | Over plan | Swap added (max) | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Animagine-XL-4.0 | 28 steps, CFG 5, Euler a | 3.90 | 133 s | 114–114 s | 8.77 / 8.73–8.78 GB | 9.4 GB | -7 % | 1.23 GB | met |
| RealVisXL-V5.0 | 30 steps, CFG 6 (the card names none), DPM++ SDE Karras, its negative | 7.68 | 254 s | 235–235 s | 8.78 / 8.74–8.79 GB | 9.4 GB | -6 % | 1.13 GB | met |
| NoobAI-XL-1.1 | 25 steps, CFG 5, Euler a, its negative | 3.90 | 122 s | 102–102 s | 8.77 / 8.74–8.77 GB | 9.4 GB | -7 % | 1.01 GB | met |
| Juggernaut-XL-v9 | 35 steps, CFG 5, DPM++ 2M Karras | 3.90 | 162 s | 141–141 s | 8.77 / 8.74–8.78 GB | 9.4 GB | -7 % | 0.92 GB | met |

- The first import read two cards wrong (maker_settings.py): Juggernaut v9 lists its settings in a Markdown table and
  got 15 steps from the row of the hires fix (measured so too: 63 s per picture), Animagine got CFG 5.5 (the middle of
  "4-7 (5 Recommended)"; 114 s, the same as with 5). Fixed (tables read, "Hi-Res" cut, the recommended CFG of a range),
  the two settings read again with `main.py maker_settings` and measured again: the table above.
- RealVisXL takes twice as long per step: DPM++ SDE evaluates the model twice per step.
- Juggernaut v9 needs what v7 needed (7bs: 140 s, 8.76 GB) but added less swap (0.92 against 2.03 GB, with which v7
  missed the target).
- One person picture each (832 × 1216, seed 7, the maker's settings and prompt style: tags for Animagine and NoobAI,
  a sentence for the photo models), 114-242 s, peak 9.9 GB: hands, fingers and faces right in all four; RealVisXL
  painted two cups for "a cup … with both hands".

## 7cr. The recommended models not measured in a series yet (Empfehlungsliste bereinigen, 2026-11-18, Mac mini M4 16 GB)

The recommended models installed on the mini without a five-picture series (plans/EMPFEHLUNGSLISTE_BEREINIGEN.md
groups B–D), measured as 7cq: Hardware → Benchmark over CDP, five pictures, the model's own settings, 1024² (SD 1.x
512²), the benchmark prompt and seed, one model per queue lock, no other job on the mini. Test DMG 0.9.0 a375066+.

| Model | Settings | s/step | First picture | Pictures 2–5 | Peak (first / 2–5) | Plan | Over plan | Swap added (max) | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CyberRealistic-Final | maker: 30 steps, CFG 5, DPM++ SDE Karras | 1.04 | 42 s | 32–32 s | 3.80 / 3.78–3.78 GB | 3.6 GB | +6 % | 0.00 GB | met |
| CyberRealistic-Pony-v18 | maker: 30, CFG 5, DPM++ SDE Karras | 7.57 | 259 s | 231–232 s | 8.76 / 8.74–8.78 GB | 9.4 GB | -7 % | 1.35 GB | met |
| epiCRealism-XL-v8 | 30, CFG 6 (the page names none) | 3.86 | 145 s | 120–120 s | 8.76 / 8.73–8.77 GB | 9.4 GB | -7 % | 2.74 GB | missed |
| JANKU Illustrious XL | maker: 30, CFG 5, Euler a | 3.83 | 149 s | 119–120 s | 8.91 / 8.72–8.82 GB | 9.4 GB | -5 % | 2.51 GB | missed |
| Retrordinary | maker: 38, CFG 5.5 | 3.89 | 177 s | 152–152 s | 8.97 / 8.72–8.77 GB | 9.4 GB | -5 % | 2.81 GB | missed |
| LUSTIFY-apexV8 | 30, CFG 6 (the page names none) | 3.86 | 144 s | 120–120 s | 8.91 / 8.72–8.77 GB | 9.4 GB | -5 % | 1.22 GB | met |
| MoP-Mix-asap | maker: 33, CFG 4.5, DPM++ 2M SDE Karras | 3.85 | 156 s | 131–131 s | 8.91 / 8.72–8.77 GB | 9.4 GB | -5 % | 1.81 GB | met |
| MoP-Mix-fustercluck | maker: 11, CFG 1, LCM | 1.98 | 51 s | 26–26 s | 8.91 / 8.73–8.78 GB | 9.4 GB | -5 % | 2.72 GB | missed |
| FLUX.2-klein-9B | 4, CFG 1 | 27.23 | 132 s | 114–114 s | 8.99 / 8.99–10.03 GB | 9.8 GB | +2 % | 0.00 GB | met |
| MOSS-Image-8step-DMD | 8 | 18.70 | 218 s | 207–208 s | 8.75 / 8.41–8.69 GB | 9.2 GB | -5 % | 0.81 GB | met |
| MOSS-Image | 50 | 37.85 | 1965 s | 1953–1955 s | 8.44 / 8.41–8.42 GB | 9.2 GB | -8 % | 1.32 GB | met |
| SD3.5-Medium | 40 | 8.03 | 342 s | 325–325 s | 5.26 / 5.31–5.31 GB | 10.4 GB | -49 % | 0.00 GB | met |
| MiaoMiao-RealSkin-Anima | maker: 30, CFG 5 | 11.90 | 390 s | 361–379 s | 8.83 / 8.05–10.03 GB | 9.1 GB | +10 % (10.2) | 0.10 GB | missed |
| FLUX.1-dev | 50 | 17.01 | 895 s | 839–896 s | 9.96 / 10.00–10.01 GB | 10.9 GB | -8 % | 2.95 GB | missed |
| flux1-dev-Q4_K_S | 28 | 26.39 | 877 s | 687–783 s | 11.82 / 10.13–10.45 GB | 10.6 GB | +12 % | 2.43 GB | missed |
| GonzaLomo-Chroma (streamed) | 30 | 58.36 | 1682 s | 1755–1908 s | 8.00 / 8.01–8.01 GB | 11.5 GB | -30 % | 0.00 GB | met |

Inpainting (the page measures text to image only): five jobs each as 7bf, the fox → "a brown rabbit sitting in the
snow", Change 100 %, seeds 7–11, swap sampled every 2 s.

| Model | Size | Per picture (first) | Peak (first / 2–5) | Plan | Over plan | Swap added | Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SDXL Inpainting 0.1 | 1024² | 82 s (104 s) | 8.89 / 8.83–8.87 GB | 9.4 GB | -5 % | 0.10 GB | met |
| SD 1.5 Inpainting | 512² | 16 s (26 s) | 3.83 / 3.77–3.81 GB | 3.6 GB | +6 % | 0.00 GB | met |
| FLUX.1 Fill Q4 | 1024² | 712 s (753 s) | 10.94 / 10.02–10.05 GB | 10.0 GB | +9 % | 0.00 GB | met |

- Seven of the Civitai models had no maker settings: imported before 2026-10-15 (d718c70, settings read on import);
  later imports have them. The first series ran with VulKara's 30 steps and CFG 6, which painted MoP Mix fustercluck
  (a DMD model) oversaturated and embossed. Read again with `main.py maker_settings` and measured again: the table
  above. With the maker's LCM and 11 steps fustercluck takes 26 s instead of 120 s and looks right. epiCRealism,
  LUSTIFY, Chroma, MOSS-Image, the FLUX.1 GGUFs and the inpainting models have no settings the reader finds.
- The swap of the SDXL single files (Civitai) is added while loading, in the first picture only, and it is not the
  model's: with the same memory it was 1.2–2.7 GB, and between the two series CyberRealistic Pony went from 2.59 to
  1.35 GB and JANKU from 1.42 to 2.51 GB. The Diffusers folders of 7cq added 0.9–1.2 GB. Cause not measured.
- FLUX.2 [klein] 9B (7bt: 12.4 GB with a new prompt per picture) and SD 3.5 Medium (7bv: 3.5–4.6 GB swap) now meet the
  target with the benchmark's one prompt; GonzaLomo Chroma streams and takes half an hour per picture.
- Pictures checked (contact sheets): lighthouses without faults; Retrordinary paints very dark,
  JANKU a framed sepia drawing with lettering. Inpainting: one picture of SDXL has a second
  animal behind, one of SD 1.5 a rabbit with three ears, one of FLUX Fill a blurred rabbit.

- Where the swap comes from (a script outside the app, epiCRealism, `from_single_file` vs `from_pretrained`): the
  pipeline is built from the file in 3 s with almost no memory (mapped); moving it to the GPU (`.to("mps")`) added
  2.83 and 2.22 GB swap from the file, 1.08 GB from the same model saved as a Diffusers folder (save_pretrained, 50 s,
  6.5 GB). Why is not measured; a guess: the converted tensors of the file are memory macOS has to swap out, those of
  the folder pages it can drop.
- Then (approved 2026-11-18) the import and the first load turn an SDXL file into a folder
  (`importer.migrate_single_sdxl`); the seven SDXL files on the mini converted with the test DMG (50–95 s each) and
  measured again as above:

| Model | Swap added as a file (series) | As a folder | Per picture | Peak (first / 2–5) | Target |
| --- | --- | --- | --- | --- | --- |
| epiCRealism-XL-v8 | 2.74 | 2.26 GB | 120 s | 8.80 / 8.79–8.83 GB | missed |
| JANKU Illustrious XL | 1.42 / 2.51 | 1.47 GB | 120 s | 8.80 / 8.77–8.81 GB | met |
| Retrordinary | 2.48 / 2.81 | 0.60 GB | 150 s | 8.80 / 8.76–8.84 GB | met |
| MoP-Mix-fustercluck | 1.28 / 2.72 | 1.39 GB | 26 s | 8.79 / 8.76–8.81 GB | met |
| CyberRealistic-Pony-v18 | 2.59 / 1.35 | 1.50 GB | 231 s | 8.84 / 8.77–8.86 GB | met |
| LUSTIFY-apexV8 | 1.22 | 1.45 GB | 123 s | 8.80 / 8.77–8.81 GB | met |
| MoP-Mix-asap | 1.83 / 1.81 | 2.05 GB | 133 s | 8.80 / 8.78–8.83 GB | missed |

- 2.06 GB swap on average as a file (12 series), 1.53 as a folder (7), over 2 GB 6 of 12 against 2 of 7; time and
  memory the same, the pictures the same with the same seed. The Hugging Face folders of 7cq added 0.9–1.2 GB.
  epiCRealism and MoP Mix asap leave the recommended list (decided 2026-11-18: the target as approved).

Step 3 (models downloaded for the series, 2026-11-18/19, test DMG 0.9.0 48c24fa+, same method). The series stopped
after seven models for a new test build; evaluated 2026-11-21. Swap added = highest swap of the five pictures minus the
lowest at their start.

| Model | Steps | s/step | First picture | Pictures 2–5 | Peak (first / 2–5) | Plan | Over plan | Swap added | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SD-1.5 (512²) | 25 | 0.51 | 25 s | 14 s | 3.81 / 3.79 GB | 3.6 GB | +6 % | 0.00 GB | met |
| SD-2.1 (768²) | 10 | 1.21 | 25 s | 14 s | 5.83 / 5.77–5.79 GB | 4.1 GB | +42 % | 0.00 GB | missed |
| Dreamlike-Diffusion-1.0 | 25 | 0.51 | 25 s | 14 s | 3.71 / 3.66–3.67 GB | 3.6 GB | +3 % | 0.00 GB | met |
| Arcane-Diffusion | 25 | 0.51 | 22 s | 14 s | 3.80 / 3.78 GB | 3.6 GB | +6 % | 0.02 GB | met |
| Mo-Di-Diffusion | 25 | 0.51 | 22 s | 14 s | 3.80 / 3.78 GB | 3.6 GB | +6 % | 0.00 GB | met |
| Realistic-Vision-5.1 | 25 | 0.51 | 34 s | 14 s | 4.40 / 3.79 GB | 3.6 GB | +22 % | 0.00 GB | missed |
| Counterfeit-V2.5 | 20 | 0.51 | 33 s | 11 s | 4.33 / 3.67–3.68 GB | 3.6 GB | +20 % | 0.01 GB | missed |

- The three misses are the app's plan, not a shortage: SD 2.1 stays at 5.8 GB in every picture (the plan reckons
  4.1 GB at 768²); Realistic Vision and Counterfeit go over only in the first picture (load), later 3.7–3.8 GB.
  None swaps, all far below 16 GB.
- Pictures checked (contact sheet, 35): lighthouses without faults; SD 2.1 paints a watermark-like lettering in two,
  Counterfeit a light vertical streak in two; Mo-Di and Arcane look like SD 1.5 without their trigger words in the
  benchmark prompt.

Step 3 continued (2026-11-21, same test DMG and method, the mini free of other jobs between the locks):

| Model | Steps | s/step | First picture | Pictures 2–5 | Peak (first / 2–5) | Plan | Over plan | Swap added | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DucHaiten-AIart (512²) | 25 | 0.51 | 41 s | 14 s | 4.40 / 3.79 GB | 3.6 GB | +22 % | 0.00 GB | missed |
| ReV-Animated-1.2.2 (512²) | 25 | 0.51 | 39 s | 14 s | 4.64 / 3.78 GB | 3.6 GB | +29 % | 0.01 GB | missed |
| SDXL-Base-1.0 | 30 | 3.87 | 142 s | 121 s | 8.77 / 8.74–8.78 GB | 9.4 GB | -7 % | 1.57 GB | met |
| SDXL-Turbo (512²) | 3 | 0.48 | 27 s | 2 s | 8.76 / 8.74–8.75 GB | 8.28 GB | +6 % | 0.49 GB | met |
| DreamShaper-XL-v2-Turbo | 6 | 3.88 | 49 s | 27–28 s | 8.77 / 8.73–8.78 GB | 9.4 GB | -7 % | 0.22 GB | met |
| FLUX-3-Image-Klein-MLX-6bit | 16 | 13.44 | 237 s | 220 s | 9.39 / 9.34–9.40 GB | 8.7 GB | +8 % | 0.07 GB | met |
| Chroma1-Flash (transformer 4 bit, quantized on load) | 12 | 28.34 | 539 s | 344 s | 10.62 / 7.75–7.79 GB | 11.5 GB | -8 % | 4.02 GB | missed |
| Chroma1-HD (transformer 4 bit, quantized on load) | 40 | 56.73 | 2492 s | 2275–2276 s | 10.62 / 7.75–7.80 GB | 11.5 GB | -8 % | 4.39 GB | missed |

- DucHaiten and ReV Animated miss like Realistic Vision and Counterfeit: weights in 32 bit (4.0 and 5.1 GB), only the
  first picture is over the plan, no swap.
- Both Chroma1 models were not streamed although the recommended list says they stream below 20 GB: the plan picked
  an on-the-fly 4 bit transformer (79 s quantizing, 89 s for the text encoder, 37 GB read for the first picture); the
  4 GB swap comes from that load. GonzaLomo Chroma (streamed, above) added none. Cause not looked into yet.
- FLUX.1 [schnell] Q4 and SD 3.5 Large not measured: Hugging Face refused the token again (gated). GhostMix was not
  installed (the import of 2026-11-18 had not kept it); imported again and measured separately.
- Pictures checked (contact sheet, 40): **Chroma1-Flash paints all five pictures covered in coarse coloured noise**
  (lighthouse only faintly visible) – unusable as set up; Chroma1-HD with the same 4 bit plan is clean. DreamShaper XL
  Turbo paints two moons in one picture. All others without faults.
- GhostMix v2 had been filed as a LoRA by the import of 2026-11-18 (a full SD 1.5 checkpoint with 216 tensors of a
  merged LoRA left in it; registry.is_lora took any LoRA tensor for a LoRA). Fixed (a LoRA needs most of its tensors
  to be LoRA tensors), imported again with test DMG 0.9.0 6bfed4c+ as a model (2.2 GB) and measured: 25 steps, 0.57
  s/step, 21 s first / 15 s, peak 3.80 / 3.78 GB, plan 3.6 GB, +6 %, swap 0.00 GB: target met. Pictures without
  faults (one with a signature-like scrawl in a corner).

Step 4 (2026-11-21, test DMG 0.9.0 40af80e+): the four SD 1.5 models in 32 bit saved in 16 bit once
(importer.migrate_fp32 for the three Diffusers folders, migrate_single_file for ReV Animated's file), on their first
use; then five pictures each, same method.

| Model | Disk before / after | First use (conversion) | Steps | s/step | First picture | Pictures 2–5 | Peak (first / 2–5) | Plan | Over plan | Swap added | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Realistic-Vision-5.1 | 4.0 / 2.0 GB | 44 s, 4.48 GB | 25 | 0.51 | 22 s | 14 s | 3.80 / 3.79 GB | 3.6 GB | +6 % | 0.00 GB | met |
| Counterfeit-V2.5 | 4.0 / 2.0 GB | 38 s, 4.40 GB | 20 | 0.51 | 19 s | 11 s | 3.72 / 3.66–3.67 GB | 3.6 GB | +3 % | 0.00 GB | met |
| DucHaiten-AIart | 4.0 / 2.0 GB | 39 s, 4.48 GB | 25 | 0.51 | 21 s | 14 s | 3.81 / 3.79 GB | 3.6 GB | +6 % | 0.00 GB | met |
| ReV-Animated-1.2.2 | 5.1 / 2.0 GB | 46 s, 4.67 GB | 25 | 0.51 | 22 s | 14 s | 3.84 / 3.80 GB | 3.6 GB | +7 % | 0.00 GB | met |

- The one-time conversion goes over the plan once (+22–30 %, no swap), as the 32-bit load did before at every first
  picture; afterwards the first picture takes 19–22 s (Realistic Vision and Counterfeit took 33–34 s in 32 bit).
- Pictures checked (contact sheet, 20): lighthouses without faults; Counterfeit paints its signature-like lettering in
  a corner again (the model, not the conversion).
- SD 2.1: the plan of SD 2.x now reckons 4.0 GB activations at 1024² (2.25 at 768²), 5.8 GB peak as measured above.
  The first import again failed (Hugging Face's Xet storage refused every connection from both Macs for some hours);
  imported again once it answered (test DMG 0.9.0 693ef4e+): the plan says 5.8 GB, 9 GB of memory. Five pictures: 10
  steps, 1.22 s/step, 25 s first / 14 s, peak 5.83 / 5.77–5.79 GB, plan 5.8 GB, +1 %, swap 0.00 GB: target met.
  Pictures as before (a watermark-like lettering in two, the model).
- Chroma1-Flash's noise: one picture with the same seed, transformer 4 bit (as planned) against 16 bit streamed from
  the SSD (quant_request q8 in the test profile; q8 did not fit, the engine streamed): 4 bit coarse coloured noise, 16
  bit streamed clean (517 s, 8.36 GB, no swap). Chroma1-HD stays clean in 4 bit; the distilled Flash does not. The
  engine plans again at every load from quant_request (engine.py), the plan kept in model.json is only shown.
- Fixed (memory.NO_Q4_FAMILIES: Chroma is streamed in 16 bit, never held in 4 bit; test DMG 0.9.0 ad9e5d3+), then
  measured with the plan as the app makes it:

| Model | Steps | s/step | First picture | Pictures 2–5 | Peak (first / 2–5) | Plan | Swap added | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chroma1-Flash (16 bit streamed) | 12 | 28.16 | 352 s | 320–323 s | 7.44 / 7.58–7.59 GB | 11.5 GB (old manifest) | 0.01 GB | met |
| Chroma1-HD (16 bit streamed, one picture) | 40 | 54.07 | 2347 s | – | 7.93 GB | 11.5 GB (old manifest) | 0.00 GB | swap met (4.39 GB before) |

  Pictures checked: all six clean. Streamed is even faster than the 4 bit plan (Flash 320 s against 344 s, HD 2347 s
  against 2492 s for the first picture): no 37 GB read and no quantizing at the load. Both stay out of the
  recommended list (decided before the fix); GonzaLomo Chroma and imported Chroma fine-tunes profit.

The two gated models (2026-11-22; the stored Hugging Face token had been more than the token, 65-79 characters, and
was refused with 401 – the app now cleans and checks a pasted token). Imported with test DMG 0.9.0 d459fe8+, five
pictures each, same method:

| Model | Steps | s/step | First picture | Pictures 2–5 | Peak (first / 2–5) | Plan | Over plan | Swap added | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| FLUX.1-schnell-Q4 (GGUF Q4_K, T5 4 bit) | 4 | 32.17 | 269 s | 121–136 s | 11.69 / 9.81–9.86 GB | 10.6 GB | +10 % | 3.73 GB | see below |
| SD3.5-Large (transformer 8 bit in memory) | 28 | 21.06 | 860 s | 594–595 s | 10.89 / 10.88–10.94 GB | 11.7 GB | -6 % | 6.39 GB | missed |

- Both swap only while the first picture loads (23 / 41 GB read: the text encoder quantized once into qcache, SD 3.5
  Large's 8 bit GGUF copy written once). Loaded a second time after a fresh start (one picture each): FLUX.1 [schnell]
  Q4 0.00 GB swap (159 s, 7 GB read) – the swap was once after the import, the model stays (user); SD 3.5 Large 4.98 GB
  swap again (630 s, 11 GB read): its 8 bit plan leaves 0.4 GB of the 12 GB budget.
- SD 3.5 Large streamed in 16 bit (ssdStreaming always in the test profile, one picture): 0.05 GB swap, 21.71 s/step,
  787 s, 322 GB read from the SSD. Fixed (user: "Streamen statt 8 Bit"; registry stream_before_quant,
  memory.stream_first: streamed when the shrunk plan leaves less than 1 GB, i.e. on 16 GB; 24/32 GB keep 8 bit,
  unmeasured), then with the plan as the app makes it (test DMG 0.9.0 750561b+): 28 steps, 21.69 s/step, 611 s first
  / 574–601 s, peak 10.60 / 10.45–10.62 GB, plan 11.3 GB, -6 %, swap 1.03 GB: target met, and faster than in memory.
- Pictures checked (contact sheets, 16): lighthouses without faults.
- The token check of the same build in the test instance: Hugging Face "valid", Civitai "valid" (civitai.com/api/v1/me).

## 7cs. The Intel-Mac build: SD 1.5 on the CPU (2026-11-23, MacBook Pro 2017, Intel Core i5-7360U, 8 GB)

The Intel-Mac build (`VK_ARCH=x64`, plans/INTEL_MACHBARKEIT.md) on a MacBookPro14,1: two cores / four threads, Intel
Iris Plus 640 (no MPS: PyTorch runs on the CPU in float32), 8 GB, macOS 15.8.3 through the OpenCore Legacy Patcher,
a Docker VM of about 2 GB running beside it. Runtime: torch 2.2.2, diffusers 0.35.2, transformers 4.57.6
(`constraints-x64.txt`). SD 1.5 (`stable-diffusion-v1-5`), "a red fox sitting in a snowy forest, photo", 512 × 512,
20 steps, guidance 7, seed 42, no face detail; the same picture in every run.

| Run | Plan | per step | picture | swap after |
| --- | --- | --- | --- | --- |
| plain diffusers script (no app), float32 | in memory | 23.4 s | 467 s (+ 84 s first load) | 3.9 GB |
| app, reserve 4 GB (as on Apple chips) | unet 16 bit, streamed from the SSD | 39.6 s | 856 s | not read |
| app, SSD streaming off | refused: "needs about 8 GB, this Mac has 8 GB" | – | – | – |
| app, reserve set to 1 GB (Settings) | unet 16 bit, in memory | 15.1 s | 426 s | 3.4 GB |
| app with the CPU reserve of 1 GB (default, final build) | unet 16 bit, in memory | 17.3 s | 494 s | 3.2 GB |

Streaming took 2.6 times as long as holding the model and letting macOS swap: the 4 GB reserve is meant for the GPU's
share of unified memory, which an Intel Mac does not have. Without a GPU the plan now keeps at least 1 GB (20 % of
8 GB = 1.6 GB: a budget of 6.4 GB). For comparison: SD 1.5 at 512 px on an Apple chip takes 0.72–1.55 s per step
(the epiCPhotoGasm row above), 10 to 20 times faster.

## 7ct. A FLUX.1 [dev] fine-tune (GGUF Q8_0) beside a running virtual machine (2026-11-24, M2 24 GB)

Reported: a picture with xeHentaiAnimeFLUX_04 (FLUX.1 [dev] fine-tune, `model.gguf` Q8_0, 12.65 GB, on an exFAT USB
SSD) took 3031 s, the GPU busy for a few seconds and then idle for over 30 s. Beside it ran a Parallels VM since
16:09 (6.4 GB resident + 9.4 GB compressed), Java (3.2 GB), ClamAV (2.2 GB); swap 10.7 of 12 GB used. Probe in a
test instance with its own profile: 1024², 2 steps, guidance 3.5, seed 7, plan "transformer Q8_0, text encoder 2
8 bit", planned peak 18.2 GB.

| Run | per step | 2 steps | read | peak | pages back from the swap |
| --- | --- | --- | --- | --- | --- |
| VM running (app 0.10.2) | 81.6 s | 478 s | 49.2 GB | 18.7 GB | 3.68 million (≈ 59 GB) |
| VM quit (app 0.10.5) | 47.4 s | 189 s | 24.3 GB | 16.1 GB | 1.12 million (≈ 18 GB) |

The running VM made each step 1.7 times as long and doubled what was read; 28 steps at 81.6 s match the reported
picture. Without the VM macOS still read 18 GB back from the swap (the other programs and what was swapped out
before), so 47.4 s is not yet the speed of a quiet Mac. The memory note (`memory.short_of`) assumes that idle programs
can move to the swap; a running VM is not idle and takes its pages back at once. Both probes ended with "the content
filter could not check the result": `~/VulKara/annotators` is a dangling link into the earlier
app's folder, which is gone, and `mkdir(exist_ok=True)` raises on it (the test profile's default models folder;
the user's own profile keeps its helpers elsewhere).

## 7cu. Remove object: LaMa, RORem and FLUX.2 [klein] 4B with fal's remove LoRA (0.11.0, 2026-11-25, Mac mini M4 16 GB)

The eleven cases of 7bz (five photos 3.4–19 MP, six 1024² pictures with masks of 3–50 %), released app 0.10.5 from
its DMG with its own profile, queue lock held only by this run (no okAI job), swap 2.09 GB before and 2.34 GB after.
LaMa and RORem through Inpainting → Remove; klein through Image to image on a crop of twice the mask box (long side
1024) with a red frame of 6 px around the grown box, prompt "Remove the highlighted object from the scene", the
model's own 4 steps, guidance 1, seed 1, LoRA scale 1.1 (all as on the model card), then only the grown, softened
mask area pasted back into the original.

| Way | time per picture | peak | removed |
| --- | --- | --- | --- |
| LaMa | 1.9–9.5 s (first 9.5 s with loading) | 1.2–7.9 GB | 11 of 11, as in 7bz |
| RORem | 26.4–32.8 s | 9.5–10.0 GB | 11 of 11, as in 7bz |
| klein 4B + remove LoRA | 77.7–119.0 s | 10.2–11.9 GB | 0 of 11 |

klein took the red frame away in every case but left the object: the bicycle (case 00) kept everything but a
smeared rear wheel, the vase (01) became a pale ghost, the cat, dancer, coins, laptop, camera, the cat beside the dog
and the horse stayed as they were. LaMa and RORem looked as in 7bz.

Two findings on the LoRA itself: `flux-object-remove-lora.safetensors` on Hugging Face (revision 0e3f5879, 58 441 728
bytes) is cut short: its header lists 76 021 760 bytes of tensors, the file holds 58 424 416, and the Diffusers
reader refuses it ("incomplete metadata, file not fully covered"). The second file,
`kDEkt5q7tDLKOpQJIVMPx_pytorch_lora_weights_comfy_converted.safetensors` (76 038 936 bytes, SHA-256 dc197de6…88ec),
is complete, holds the same 136 F32 tensors as `diffusion_model.…` and loads; this run used it. And the model card
runs it on fal's endpoint `flux-2-klein/4b/base/edit/lora`, i.e. on FLUX.2 [klein] **Base** 4B (undistilled, 50
steps, guidance 4 per its model card), not on the 4-step klein 4B tested here.

Probe on the base model (same day, same app and crops, FLUX.2 [klein] Base 4B imported through the app: 14.9 GB,
8-bit plan, not streamed; its own defaults 50 steps, guidance 4; three cases):

| Case | time | peak | removed |
| --- | --- | --- | --- |
| 00 bicycle (1024 × 688) | 1823 s | 9.6 GB | yes, wheels' shadows too, road and grass continue |
| 01 vase (688 × 1024) | 1658 s | 9.0 GB | yes, wall and table edge clean (the cast shadow outside the mask stays) |
| 10 laptop, mask 50 % (1024²) | 2585 s | 10.0 GB | yes, wood grain and gaps continue |

So the LoRA works on the base model it was trained for, and not on the distilled one. On the M4 16 GB it takes
28–43 minutes per picture against 2–10 s (LaMa) and 26–33 s (RORem), which removed these three cases as well.

With 20 steps instead of 50 (same day, guidance 4, queue lock taken after an okAI test): bicycle 680 s and vase
664 s, both removed as cleanly as with 50 steps; the laptop (mask 50 %) 1037 s, only its screen removed, the base with
keyboard and trackpad stayed. Peaks 9.0–10.0 GB. Fewer steps cost the large object, and even 20 steps take 11–17
minutes per picture.

## 7cv. Faces: CodeFormer against RestoreFormer++ (0.11.0, 2026-11-25, Mac mini M4 16 GB)

Six portraits made with FLUX.2 [klein] 4B (896 × 1152, its own 4 steps; five single faces, one couple) as the truth,
made old (three times smaller, softened, grain, JPEG 35, back to size; every other one grey), then Restore's
`restore_faces` of the released 0.10.5 engine on MPS with its defaults (faithful 90 %) at strength 0.6 (the default)
and 1.0. RestoreFormer++ = the authors' release v1.0.0 (`RestoreFormer++.ckpt`, Apache-2.0, 294 MB, SHA-256
613fe528…e3a2) through a small loader of our own on spandrel's RestoreFormer parts (spandrel 0.4.2 knows only v1: the
++ decoder also attends at 32 px, on the encoder's features of that size, with 4 heads instead of 8); the file is read
with `weights_only` (its pickle holds only plain tensors), all 441 tensors in place. Queue lock held only by this run.

PSNR / SSIM of the face squares against the truth:

| Case | CodeFormer 0.6 | RestoreFormer++ 0.6 | CodeFormer 1.0 | RestoreFormer++ 1.0 |
| --- | --- | --- | --- | --- |
| 0 elderly woman | 29.17 / 0.766 | 28.61 / 0.760 | 27.57 / 0.729 | 26.87 / 0.712 |
| 1 man, beard (grey) | 25.50 / 0.666 | 24.96 / 0.649 | 24.80 / 0.647 | 23.66 / 0.610 |
| 2 woman, glasses | 25.80 / 0.657 | 25.16 / 0.646 | 24.87 / 0.633 | 23.76 / 0.612 |
| 3 man, dark skin (grey) | 28.36 / 0.717 | 27.84 / 0.710 | 27.76 / 0.701 | 26.75 / 0.685 |
| 4 woman, park | 29.55 / 0.797 | 29.22 / 0.778 | 28.41 / 0.773 | 27.80 / 0.732 |
| 5 couple, faces ~200 px (grey) | 24.64 / 0.640 | 24.83 / 0.642 | 24.02 / 0.602 | 24.18 / 0.599 |

Both take 0.33–0.38 s per face; Metal held 2.9 GB with both loaded; RestoreFormer++ loads in 0.3 s. Seen at full
size: neither invents anything (no changed eyes, glasses or jewellery, grey stays grey), both lose the freckles of
case 2. CodeFormer is sharper and has more contrast but smooths older skin (case 0 loses wrinkles); RestoreFormer++ is
softer, keeps more of the age lines (cases 0 and 5) and looks flatter on case 3. CodeFormer is closer to the truth in
five of six cases by the numbers, RestoreFormer++ only on the small faces of the couple.

## 7cw. Upscalers: 4x-UltraSharp and 4xNomos2_hq_dat2 against Real-ESRGAN and 4xBHI_dat2_real (0.11.1, 2026-11-25, Mac mini M4 16 GB)

The script and the five web-like photos of 7ce (RORem test set, 512 px, JPEG quality 60, to 2048 px), all through
`photo_tools` (spandrel 0.4.2, MPS, fp32, the same tiling with overlap 32, the largest tile within 10.8 GB). New:
4x-UltraSharp (Kim2091, HF rev. 920fe218, `4x-UltraSharp.safetensors`, ESRGAN, CC BY-NC-SA 4.0) and 4xNomos2_hq_dat2
(Philip Hofmann, release 4xNomos2_hq_dat2, `.pth` with only `params`, DAT2, CC BY 4.0). Queue lock held; swap 1.6 →
3.0 GB over A and B together.

| Model | 512² tile | Metal | per photo |
| --- | --- | --- | --- |
| Real-ESRGAN x4plus | 3.70 s | 4.45 GB | 3.7 s (tile 512) |
| 4x-UltraSharp | 3.55 s | 4.46 GB | 3.5 s (tile 512) |
| 4xBHI_dat2_real | 15.22 s | 11.45 GB | 32.0–34.8 s (tile 384) |
| 4xNomos2_hq_dat2 | 14.56 s | 11.45 GB | 32.0–32.2 s (tile 384) |

Seen at full size (600² crops of the 2048 px results): 4xNomos2's pictures are broken — offset stripes and blocks
across every photo, faces and edges falling apart — although spandrel reads it with the same DAT settings as
4xBHI_dat2 (embed 180, split [8, 32], depth 6 × 6), which looks right with the same tiling; the cause is not found.
4x-UltraSharp is as fast as Real-ESRGAN and sharper on cars, façades and glass, but on these JPEG photos it turns
faces into waxy, painted masks and adds a hard texture to walls; Real-ESRGAN stays smooth, 4xBHI_dat2 the most
natural (as in 7ce).

Cause of the stripes (2026-11-26): not the loader. All 2116 tensors of the file sit in spandrel's model with the same
values, and the author's own ONNX export (`4xNomos2_hq_dat2_fp32.onnx`, SHA-256 f5b0b05f…, onnxruntime on the CPU)
paints the same stripes on an untiled 128² crop; they lie on JPEG's 8 px grid. The author made it "for usage on
non-degraded input". Again on the same five photos made 512 px but saved as PNG (no JPEG): 4xNomos2 is clean and close
to 4xBHI_dat2, a little smoother with less grain, faces, number plate and emblem natural; Real-ESRGAN 8.2 s (tile 384),
both DAT2 models 33.3–33.6 s per photo. So it suits only clean originals (camera files, PNG), and breaks on the
JPEG pictures most people enlarge.

## 7cx. Depth Anything V2 Small, Base and Large (0.11.1, 2026-11-25, Mac mini M4 16 GB)

The transformers pipeline `depth-estimation` as `preprocess.depth` runs it (MPS), Small = VulKara's helper
(Apache-2.0), Base (HF rev. b1958afc, 390 MB) and Large (rev. 7581137e, 1.34 GB), both CC BY-NC 4.0; three photos of
the RORem test set (two men at a table, high-rises, a limousine under a tree) and two portraits of 7cv (an elderly
woman, a couple in a garden). Time per picture after a warm-up; Metal = peak of `driver_allocated_memory`.

| Model | load | per picture | Metal peak |
| --- | --- | --- | --- |
| Small | 0.5 s | 0.06–0.23 s | 1.29 GB |
| Base | 0.8 s | 0.16–0.22 s | 1.50 GB |
| Large | 2.1 s | 0.50–0.67 s | 3.33 GB |

Seen at full size: all three place people, cars and buildings correctly. Base and Large draw finer edges — single
strands of hair, the plants behind the couple, the street lamp and its brackets — where Small rounds them off;
Large is a little crisper than Base. All three are fast enough to make a control picture without waiting.

## 7cy. LTX-2.3: longer clips, larger sizes, 30 fps (0.11.1, 2026-11-25/26, Mac mini M4 16 GB)

Route A of the app (ltx-2-mlx, distilled two-stage, the q4 weights, Gemma 3 12B 4 bit, with sound) called through the
engine's own `ltx23.run`, one process per case; 30 fps only by setting the module's `FPS` in the script (the app has 24
fixed). The fox prompt of 7cp, seed 42; time from start (loading and text encoding included) to the saved mp4; peak =
MLX's `get_peak_memory`; a watchdog would have ended a run at 6 GB more swap. Queue lock held (handed to okAI between
the first and the other runs; a 20 s run was lost there and repeated).

| Case | Size | Frames | Time | Peak | Swap | File |
| --- | --- | --- | --- | --- | --- | --- |
| 10 s, 24 fps | 768 × 512 | 241 | 933 s | 9.10 GB | flat | 5.0 MB |
| 20 s, 24 fps | 768 × 512 | 481 | 2079 s | 9.11 GB | flat | 9.9 MB |
| 5 s, 720p, 24 fps | 1280 × 704 | 121 | 1091 s | 10.95 GB | flat | 5.8 MB |
| 5 s, 1080p, 24 fps | 1920 × 1088 | 121 | 3362 s | 15.96 GB | +1.5 GB | 13.1 MB |
| 5 s, 30 fps | 768 × 512 | 153 | 571 s | 9.10 GB | flat | 3.2 MB |
| 5 s, 24 fps: ltx-2-mlx's own command line (7cp, not the engine) | 768 × 512 | 121 | 494 s | 14.49 GB | flat | – |

The length does not raise the peak (ltx-2-mlx streams the blocks, `low_memory`), it raises the time a little more
than in proportion (20 s: 2.2 × the 10 s run). 720p fits easily; 1080p reaches the 16 GB Mac's limit, swaps 1.5 GB
and takes 56 minutes for 5 s. Sizes are snapped to LTX's 64 px grid (720 → 704, 1080 → 1088). Seen (first, middle and
last frames, the 1080p middle frame at full size): the fox stays the same animal over 20 s, four legs, head and tail
right in every frame checked, the 1080p frame sharp in fur, bark and snow; every clip has its AAC sound track at
48 kHz, none silent (listening was not possible here).

## 7cz. Scans: finding and cutting out the photos of a flatbed scan (0.11.3, 2026-11-27, Mac mini M4 16 GB)

`engines/diffusers/scans.py` without a model (OpenCV): the photos are found on a copy with a long side of 1500 px by
the colour of the scanner lid around them, a white paper border is cut off, then each photo is straightened and cut out
of the full scan and written as PNG with the scan's bit depth, DPI and colour profile. Test scans made from the docs
pictures (A4, lid with a light gradient and noise, soft edge shadows); a fresh Python process each, three runs each, all
three alike; finding includes reading the scan. Queue: VulKara held the lock alone (owner before: the measurement), no
swap.

| Scan | photos | find | cut out + PNG | peak |
| --- | --- | --- | --- | --- |
| A4 300 dpi, 8 bit (2480 × 3508) | 3 | 0.14 s | 0.18 s | 0.22 GB |
| A4 600 dpi, 16 bit (4960 × 7016) | 2 | 0.94 s | 1.32 s | 0.77 GB |

In the app (test build, the engine started per call) finding took 0.13–0.98 s per scan. Found right: three photos with
3°, 2° and 1° tilt (one lying sideways, turned upright by the user), a JPEG with a white print border, two 16-bit
photos at 0.5° and 4°; two photos 7 px apart stay two. Not found right by colour alone: a light photo on a white lid
needs its frame drawn by hand (said on the page). Small enough for any Mac: a 600 dpi 16-bit scan needs less than 1 GB.

Intel build (release 0.11.3 x64, MacBook Pro 2017, Intel Core i5-7360U, 8 GB, 2026-11-27): the same three photos of the A4 300 dpi
scan found with the same frames; in the app 26 s for the first call after installing the runtime, then 9–13 s per scan,
the engine process started per call. Only the total was measured; the share of the Python/OpenCV start was not split
off (open).

## 7da. OpenVINO and Flax as other pipeline types (2026-11-27, MacBook Pro 2017, Intel Core i5-7360U, 8 GB)

The question: would `OVStableDiffusionPipeline` (OpenVINO through optimum-intel) or `FlaxStableDiffusionPipeline` (JAX)
make pictures faster, above all on Intel Macs, which run PyTorch on the CPU?

- **Flax:** removed from diffusers in 0.40.0 ("All `Flax*` classes and the `flax` extras are gone", diffusers release
  v0.40.0, PR #14169); the Apple-chip runtime has 0.41. jaxlib's last wheel for Intel Macs is 0.4.38 (2024-12-17, PyPI
  file list). Not pursued.
- **OpenVINO on macOS:** CPU inference only (docs.openvino.ai system requirements; the GPU plugin is for Intel graphics).
  Intel Macs are no longer validated since OpenVINO 2025.0 (release notes 2024.6); the last macOS x86_64 wheel is
  openvino 2025.4.1 (2025-12-17), the last optimum-intel for it 1.27.0 (2.0.0 needs openvino 2026). OSV: no advisories
  for openvino 2025.4.1, openvino-tokenizers 2025.4.1.0, optimum-intel 1.27.0, optimum-onnx 0.1.0.
- **Measured** in a separate test venv with the Intel runtime's set (torch 2.2.2, diffusers 0.35.2, transformers 4.57.6)
  plus those packages; SD 1.5 (`stable-diffusion-v1-5`, fp16 files loaded as float32), 512 × 512, "a red fox sitting in a
  snowy forest, photo", guidance 7, seed 42; seconds per step from a 2-step and an 8-step run.

| Run | per step | peak | note |
| --- | --- | --- | --- |
| PyTorch 2.2.2, float32 (as the Intel build) | 14.7 s | 3.65 GB | load 45 s; swap 1.2 → 2.5 GB during the session |
| OpenVINO via optimum-intel 1.27.0 | – | – | does not load: optimum-onnx 0.1.0 calls `torch.rms_norm`, which torch has only from 2.4; optimum-intel declares `torch>=2.1` |

Conclusion (user's decision 2026-11-27): both dropped. OpenVINO would need models converted elsewhere with a newer torch
and an own pipeline around the OpenVINO runtime, on packages Intel no longer maintains for Macs, and every own model or
LoRA would need the same conversion. The test venv was deleted afterwards.

## 7db. Upright: converging verticals straightened (0.11.4, 2026-11-28, Mac mini M4 16 GB)

`engines/diffusers/upright.py` (OpenCV, no model): segments on a copy with a 1500 px long side, vanishing point by random
pairs plus least squares, one perspective transform, the largest rectangle without empty corners. Three Wikimedia
Commons photos (CC BY-SA, used for testing only: a glass façade shot straight up, a church at a street corner, a timber
façade from below) and the eleven photos of the remove-object set as photos that should stay as they are. Strength 100 %,
one Python process, the time of `straighten` only.

| Photo | size | result | time |
| --- | --- | --- | --- |
| church, slight lean | 1600 × 1065 | straightened, 1524 × 1055 | 0.13 s |
| timber façade, strong lean | 1920 × 2880 | straightened (capped at 25°), 2054 × 2028 | 0.85 s |
| glass façade straight up | 1920 × 1080 | left as it is (vanishing point inside the picture) | 0.12 s |
| 11 everyday photos | 1024–5388 px | 8 left as they are; coins in a hand, a cat on tiles and a camera portrait slightly corrected and cropped | 0.01–0.41 s |

Peak 0.50 GB. The first version took the stems of flowers in a vase and the tiles under a cat for converging verticals
and distorted them badly; since then the vanishing point must lie at least 0.8 picture heights from the middle, the
agreeing lines must spread over a quarter of the width, and a result keeping less than half of the area is not given.

## 8. Earlier references (from the user guide and the changelog)

- Training on the M2 (2025–26): SDXL about 2.5 s per step at 768 px, FLUX.2 [klein] 4B about 15 s, 9B about 30 s,
  Krea 2 about 45 s per step.
- Chroma1-Flash on the M2 with 24 GB: about 7 minutes per picture at 1024 px with its 12 steps and no guidance, about
  52 with guidance (two passes per step); float16 instead of bfloat16 on M1/M2 is about 40 % faster.
- ComfyUI runtime install into an empty folder (2026-10-10): uv 0.12.23 pinned, ComfyUI 0.38.0 and ComfyUI-GGUF
  checked by content hash, 85 packages, a few minutes on a 5 MB/s download.

## 7dc. Draw Things against VulKara on the Mac mini M4 16 GB (2026-11-28)

Why Draw Things is faster (research: plans/COREML_RECHERCHE.md). draw-things-cli v26.1023.0 (`--local --offline`) and
the released VulKara 0.11.4 (from its DMG, Text to image through the queue), one after the other under the queue lock,
the same prompt, seed, size and steps; second (warm) run of each; total time including loading. Memory for both from
the same sampler (wired + active + compressed from `vm_stat`, every 0.5 s, maximum over the run; VulKara's includes
the app itself).

| Model (1024², seed 11, no CFG) | Draw Things 8 bit (q8p) | Draw Things "8-bit S" (i8x) | VulKara 0.11.4 (MLX, 8 bit) |
| --- | --- | --- | --- |
| FLUX.2 [klein] 4B, 4 steps | 47.1 s, 7.7 s/step, system max 10.9 GB | **28.7 s**, 4.5 s/step, 12.0 GB | 49.4 s, system max 13.1 GB (app 6.9 GB) |
| Z-Image Turbo, 8 steps | 135.7 s, 14.0 s/step, 11.9 GB | **68.1 s**, 6.8 s/step, 11.9 GB | 143.4 s, 11.0 GB (app 9.1 GB) |

All pictures clean; "8-bit S" looks like 8 bit. In plain 8 bit Draw Things is as fast as VulKara (-5 %); the gap is
its "8-bit S" format (8-bit integer compute): 1.7× (klein) and 2.1× (Z-Image) as fast, at the same memory. Whether it
used the Neural Engine here is not measured (powermetrics needs sudo). A first comparison against older numbers
(7bj, 71 s / 192 s) overstated the gap (2.4–2.7×).

Neural Engine check (same day, `powermetrics --samplers ane_power,gpu_power,cpu_power -i 1000`, run by the user with
sudo; the averages are over each run including loading):

| Run (Draw Things, 1024², no CFG) | time | CPU | GPU | Neural Engine (avg / max) |
| --- | --- | --- | --- | --- |
| idle | – | 0.55 W | 0.07 W | 0 W |
| FLUX.2 [klein] 4B, "8-bit S" | 34.4 s | 3.6 W | 8.4 W | 0.70 / 2.1 W |
| FLUX.2 [klein] 4B, 8 bit | 49.7 s | 2.3 W | 16.5 W | 0 W |
| Z-Image Turbo, "8-bit S" | 111.7 s | 2.7 W | 6.3 W | 0.66 / 1.5 W |
| Z-Image Turbo, 8 bit | 136.3 s | 1.0 W | 18.2 W | 0 W |

Draw Things uses the Neural Engine on the M4 only with its "8-bit S" models, together with the GPU: the GPU draws half
the power, the ANE works alongside, the CPU more (coordinating). With plain 8 bit the ANE stays off. So the speed-up
is integer compute plus ANE/GPU sharing; how much each part brings is not separable from power alone. Z-Image "8-bit S"
took 111.7 s in this run against 68.1 s before (recording running, a cold start after the 8-bit run): open.

## 7dd. Core AI: one transformer block split between Neural Engine and GPU (2026-11-28, Mac mini M4 16 GB)

Apple's Core AI (macOS 27; coreai-torch 0.4.4, the OS runtime with `USE_OS_COREAI=1`), a test environment apart from
VulKara. Converting the FLUX.2 [klein] 4B denoiser works unchanged (a 1+1-block copy: 0.07 % from PyTorch), but the
whole block runs on the GPU even with the Neural Engine preferred. Split into three Core AI models, one per part:

| One klein single block (fp16, 4608 tokens, random weights) | time | difference to PyTorch |
| --- | --- | --- |
| whole block, GPU (or "Neural Engine preferred": same) | 381.8 ms | 0.0039 |
| split, all three parts on the GPU | 383.7 ms (in 206 / attention 79 / out 99) | 0.0021 |
| split, in-projection on the Neural Engine, rest GPU | **254.9 ms** (in 78 / attention 78 / out 99) | 0.0022 |
| split, in- and out-projection on the Neural Engine | 331.7 ms (out 176: slower there) | 0.0101 |

With the split running for 60 s, `powermetrics` (started by the user with sudo) shows the Neural Engine at 1.95 W on
average (max 1.97 W, idle 0) and the GPU at 12.2 W: the in-projection really runs on the Neural Engine, 2.7× as fast
as on the GPU, and the block as a whole 1.5×. Not yet measured: the whole denoiser with real weights (5 double + 20
single blocks), the hand-over cost between the parts in an app, and the memory.

The whole klein 4B denoiser with its real weights (fp16; the cut version 134 pieces, 72 of them big linears; converting
took 47 min and 32 GB on the M2, the uncut one 5 min and 16.8 GB), on the Mac mini:

| FLUX.2 [klein] 4B denoiser, 1024², one call (= one step) | process memory | time |
| --- | --- | --- |
| PyTorch MPS, bf16 (diffusers, whole picture: 93 s, system max 15.4 GB) | – | 11.2 s |
| Core AI, one model, GPU | **8.0 GB** | **9.8 s** (first load 131 s: specialization, then cached) |
| Core AI, cut into 134 models, all GPU | 30.9 GB (swaps on 16 GB) | 107.9 s |
| Core AI, cut, input projections on the Neural Engine | 30.8 GB (swaps) | 113.3 s |

Both are as exact as PyTorch (0.6–1 % of the largest value). Core AI itself is lean and a little faster than PyTorch on
the GPU; cutting the model into many Core AI models multiplies the memory (each keeps its own buffers) and makes it
unusable on 16 and 24 GB. A gain from the Neural Engine for a whole model needs a split with few pieces (or a single
model whose parts Core AI places itself), which Core AI 1.0 does not offer. Core AI's specialization cache
(`~/Library/Caches/coreai-cache`, 7–19 GB) belongs on the test disk.

## 7de. Develop: RAW and HEIC with Core Image (2026-11-28, Mac mini M4 16 GB)

The Develop page (`develop` helper, Apple Core Image, no model) in the app test on the Mac mini M4 with 16 GB. Six
photos of 24 to 61 megapixels: Canon EOS RP (CR3), Nikon Z 6 and Z 30 (NEF), Sony A7 III (ARW), iPhone 12 Pro (DNG) and
one HEIC. Not yet measured on the Intel Mac.

| What | time | memory |
| --- | --- | --- |
| first preview of a 24-MP NEF, decoding included | about 0.3 s | |
| each further slider change in the helper | 4–12 ms | |
| each further slider change in the app, to the new picture | about 150 ms (120 ms of it the deliberate debounce) | |
| export of all six as JPEG (sRGB, quality 92) | 2.0 s (0.33 s per photo) | +0.6 GB |
| export of all six as TIFF 16 bit (Display P3) | 3.5 s (0.58 s per photo) | +0.9 GB |

Intel Mac (i5-7360U, 0.11.5 release build x64, 2026-11-29): opening a 24-MP NEF (decode + first preview) 5.2 s; JPEG
export of two photos 4.9 s; TIFF 16 bit export of six photos (24–61 MP) 27.6 s, with a slider moved every 3 s during the
export: every preview waited behind the renders and none ended the export (the preview timeout feared in the final
review did not occur). On the Mac mini the release build opens the same NEF in 0.5 s and exports two JPEGs in 1.0 s.


## 7df. Ming-Image 0.2 Design on the Mac mini M4 16 GB (2026-11-30)

Test build 0.11.5 558ef90+ (img2img switched on for `ming_image`), test profile on the FangX, Hardware → Benchmark
through the queue, ComfyUI runtime 0.44.0, 12 steps, CFG 1, euler/simple. Models imported in the app: the recommended
*Ming-Image 0.2 Design* (Comfy-Org int8 image part 6.18 GB + W4A8 text encoder 12.81 GB + VAE; plan on 16 GB: fits,
text may swap, (!) on the card) and realrebelai's `Ming-Image-0.2-Design-Q4_K_S.gguf` from the HF import (recognised as
`ming_image`, text encoder and VAE hard-linked from the first import). Queue: free before (own lock from 20:20), free
after (22:08); no okAI job ran or waited, but the user's okAI-helper app kept its idle embedding server (bge-m3 FP16,
llama-server) with about 4.8 GB, so the int8 runs started with 7.7–10.5 GB free (the app's own "Only … GB free" note).

| Run (seed) | size | s/step | total s | engine peak GB (plan) | peak system GB | swap added GB | read from disk GB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| int8, crystal ball (2147483647), first run | 1024² | 41.0 | 719.5 | 10.6 (10.4) | 14.1 | 2.9 | 29.5 |
| int8, crystal ball (0) | 1024² | 44.3 | 734.1 | 10.0 (10.4) | 14.0 | 3.0 | 27.8 |
| int8, poster "VulKara" (7) | 1024² | 45.1 | 739.2 | 10.2 (10.4) | 14.0 | 2.2 | 27.3 |
| int8, poster "VulKara" (2147483647) | 1024² | 44.4 | 728.7 | 10.0 (10.4) | 14.1 | 2.0 | 28.5 |
| Q4_K_S GGUF (streamed, LOW_VRAM: before the memory-mode fix), crystal ball (2147483647) | 1024² | 23.8 | 513.2 | 8.4 (8.9) | 13.2 | 0 | 25.5 |
| int8, image to image, strength 0.5 (11) | 1024×672 | 15.2 | 346.1 | 10.5 | 13.3 | 2.2 | 26.5 |
| int8, image to image, strength 0.8 (11, same prompt) | 1024×672 | 15.1 | 184.9 | 9.1 | 12.0 | 0 | 0.2 |
| **M2 24 GB, no VM**, int8, crystal ball (2147483647) | 1024² | 41.4 | 696.2 | 10.1 (10.4) | 21.1 | 4.1 | 36.5 |
| **M2 24 GB, no VM**, int8, poster "VulKara" (2147483647), stopped after about 6 steps | 1024² | 41.9 | – | 10.9 app | 20.2 | 2.2 | 29.6 |
| **mini, no embedding server**, int8, crystal ball (2147483647) | 1024² | 21.4 | 425.3 | 10.5 (10.4) | 13.5 | 1.3 | 28.3 |
| **mini, no embedding server**, int8, poster "VulKara" (2147483647) | 1024² | 21.6 | 415.8 | 10.3 (10.4) | 13.7 | 1.8 | 26.1 |
| **mini, no embedding server**, Q4_K_S, crystal ball (2147483647) | 1024² | 21.9 | 416.5 | 10.4 (8.9) | 13.3 | 0 | 25.1 |
| **mini, no embedding server**, Q4_K_S, poster "VulKara" (2147483647) | 1024² | 22.1 | 416.1 | 10.0 (8.9) | 13.5 | 0 | 24.1 |
| **after the memory-mode fix**, Q4_K_S (SHARED), crystal ball (2147483647) | 1024² | 21.9 | 427.0 | 8.2 (8.9) | 12.8 | 0 | 25.5 |
| **after the memory-mode fix**, int8 (SHARED), crystal ball (2147483647) | 1024² | 21.6 | 416.7 | 10.2 (10.4) | 13.4 | 1.9 | 26.2 |

The M2 rows (MacBook Pro M2, 24 GB, same test build from the mounted DMG, own scratch profile, ComfyUI 0.44.0) were
measured again on 2026-12-01 with no VM and no build running (the user's VulKara quit; 62 % of the memory free before,
13.1 GB of old swap pages). Browser windows, Mail and the virus scanner (clamd, up to 64 % CPU) still ran, and the app
counted 15.8 GB held by other programs, so the swap grew by 4.1 GB while the text encoder loaded. The poster run was
stopped after about 6 steps because another project's build (electron-builder) started; its s/step is from the steps
before. On 24 GB the plan fits and the text does not swap, the card shows no (!) (checked in the first M2 run) and no text-swap job note appeared.
The engine peaked at 10.1 GB against the plan's 10.4. The M2 needs 41.4–41.9 s/step, about twice the Mac mini M4's
21.5 (second round below), the same as in the first M2 run under a Parallels VM (41.7–43, 760 / 722 s), so on the M2 this is
most likely its own speed, not the outside load. The crystal ball matches the M4's picture at the same seed. 32 and 64 GB
(default 2048²) are calculated from the plan, not measured.

Second round on the Mac mini (2026-11-30 23:45 to 00:14, queue free before, own lock, free after): okAI-helper's
embedding server had already ended on its own (no llama-server process; okAI-helper itself idle, no okAI job running
or waiting), so nothing of okAI had to be stopped. Same test build, profile and models. Without those 4.8 GB int8 needs
**21.4–21.6 s/step** instead of 41–45, and the picture 416–425 s instead of 720–740: the slow int8 steps of the first
round are explained by the memory the embedding server held (one before/after comparison: swap added 2–3 GB then,
1.3–1.8 GB now). Int8 and Q4_K_S are
now equally fast (21.4–21.6 against 21.9–22.1 s/step). The Q4_K_S's engine peak (10.0–10.4 GB) is above its plan of 8.9
GB by 1.1–1.5 GB, while the first round measured 8.4 GB for the same file; why it differs between the rounds is open, so
the plan is not changed yet (a repeat run decides). The int8 plan (10.4) matched within 0.2 GB.

Third round on the Mac mini, after the memory-mode fix (2026-12-01 02:52 to 03:08, test build 0.11.5 8f680fe from its
DMG, same profile and models, own lock, queue free before and after, no okAI process running or waiting). All rows
above the two "after the memory-mode fix" rows were measured before the fix: the engine then planned with the text
encoder counted (staged 14.1 GB on 16 GB), so the Q4_K_S GGUF ran streamed in LOW_VRAM and the int8 runs recorded a
plan of 14.1 GB (the plan in brackets in those rows is the import's plan from the manifest). Now the engine plans like
the import (`importer._swap_plan`): the Q4_K_S runs in **SHARED** (benchmark precision without "streamed from the
SSD"), its recorded plan is **8.9 GB** and its engine peak 8.2 GB, int8 records 10.4 and peaks at 10.2. Both jobs
showed exactly one note, the text-swap note, and no "Only … GB free". Speed as in the second round (21.9 and 21.6
s/step, 427 and 417 s). Swap 0.54 GB at the start: the Q4_K_S added none, int8 added 1.9 GB while the text encoder
loaded (second round 1.3–1.8). So the Q4_K_S peaks of 10.0–10.4 GB in the second round came from LOW_VRAM; in SHARED the
plan holds, and `ACTIVATIONS_GB["ming_image"]` stays. Both crystal balls looked at in full size: clean glass,
waterfall inside, water running onto the worn table, no artefacts.

Why int8 is no faster than the GGUF on a Mac (ComfyUI 0.44.0 log; the file:line places are read from the source, not
traced at runtime): ComfyUI logs "Native ops: , emulated ops:
… int8_tensorwise …" for the Ming file on MPS, because `supports_int8_compute` returns False on MPS
(comfy/model_management.py:2101–2109: comfy_kitchen's int8 matmul needs `torch._int_mm`, which PyTorch lacks on MPS).
Int8 layers then run with `_full_precision_mm` (comfy/ops.py:1296–1297, `get_disabled_quant_formats` 1872–1884), and
every forward dequantizes the weight (comfy/ops.py:1509–1510): to float32 (`q.float() * scale`,
comfy_kitchen/backends/eager/quantization.py:929–939), rotated back with the ConvRot Hadamard matrix (916–919,
comfy_kitchen/tensor/int8_utils.py:41–55), then cast to bfloat16. The int8 file therefore only saves memory and disk,
not compute; how much of each step the dequantizing takes is not measured (open). The text encoder (W4A8, also emulated)
runs on the CPU in float16 ("CLIP/text encoder model load device: cpu … dtype: torch.float16" in comfyui.log), which
explains the 170–230 s per new prompt.

Quality int8 against Q4_K_S, same seed, looked at in full size (contact sheets in
`/Volumes/2TB_FangX/tests/vk_test/ming/compare/`, a 2× crop below each picture): the crystal ball is equally sharp and
clean in both, same composition, details differ (the GGUF's waterfall wider, more water on the table). The poster
differs: int8 spells "VulKara" and "Pictures made on your Mac" correctly, the Q4_K_S writes the subline as "Pictures
made on i your Mac  your Mac" (a doubled phrase and a stray letter), set too close under the headline. So in this sample the
GGUF is not as good as int8 for text, at the same speed and about 1.5 GB less on disk; one seed per prompt, so how
often the GGUF misspells is open. The user chose int8 for all Macs (no curated entry for the GGUF).

Every run on the Mac mini showed the job note that the text encoder may swap. Reading a new prompt costs about 200–230 s (total minus
the steps): the 12.8 GB text encoder is read from the disk each time and partly swaps; the same prompt again is cached
(strength 0.8: 0.2 GB read). For int8 the engine's peak during the steps matched the plan within 0.5 GB on both Macs (the second-round Q4_K_S peak is open, see above), so `ACTIVATIONS_GB["ming_image"]` (3.0)
and `fallback_params` stay. In the first round the Q4_K_S file ran faster than the int8 file (23.8 against 41–45 s/step); the second round
without the embedding server explains this by the memory it held, not by int8 (rows "mini, no embedding
server").

Pictures, all looked at in full size: the crystal ball is clean in all three runs (glass, waterfall inside, wet worn
table; with seed 0 the water runs over the table's edge); the Q4_K_S picture is nearly the same as int8 at the same
seed. Both posters spell "VulKara" and "Pictures made on your Mac" without a mistake, crisp sans serif type. Image to
image (a photo of a stone church on a street corner): 0.5 keeps the layout and turns it into a winter evening with lit
windows (the blue sign's text becomes gibberish), 0.8 paints a new snowy church in the same street layout. So image to
image stays on for Ming-Image.

Startup recheck (flag `loras-rechecked-8`): a copy of the Q4_K_S file with an old Z-Image manifest and its own `base/`
was re-sorted to `ming_image` (comfy_files, Comfy-Org/Ming-Image, `model.json.bak` kept), `base/` went to the FangX
Trash; its first picture took 595 s in all at 768²: 4 s starting ComfyUI, 192 s + 85 s downloading the text encoder
and VAE, 313 s generating (13.9 s/step; the sign "Back in 5 minutes" spelled right). The mini's IPv6 route to Hugging Face's CDN did not answer: the engine's
import check of the GGUF waited about 9–12 min for the IPv4 fallback each time (the app's own downloads were not slowed).


## 7dg. Develop: helper time limits on Intel against Apple Silicon (2026-12-01)

Setup: the `develop` helper built here (`npm run native`, once with `VK_ARCH=x64`, once for arm64) and driven the way the
app drives it (one JSON line on stdin per request, plain settings, Core Image). Every single request ran in a **freshly
started helper** (cold: nothing held from an earlier photo), 3 runs each of Info, Preview 2000 px (JPEG), Auto and Export
in full size (JPEG, quality as in the app), on each Mac, under the shared test queue lock. Times are wall-clock from the
request written to the reply read, in seconds.

Test photos (own folders, deleted afterwards):

- RAW: `2K4A9927.CR2`, Canon EOS 5DS, 8688 × 5792 (50.3 MP), 58 MB, from raw.pixls.us
  (`https://raw.pixls.us/data/Canon/EOS%205DS/2K4A9927.CR2`); the site's upload form states that every sample is released
  under CC0 (public domain dedication).
- HEIC: made here from a public-domain file of Wikimedia Commons (Heinrich C. Berann, NPS Panorama of Yosemite without
  labels, 12362 × 8227, licence "Public domain" on the file page), scaled to 8688 × 5782 (50.2 MP) with `sips` and
  written with `sips -s format heic -s formatOptions 85` (15 MB).

Hardware: Mac mini M4, `Apple M4`, 17 179 869 184 bytes (16 GB), macOS 27.2.1; Intel Mac, `Intel(R) Core(TM) i5-7360U CPU @
2.30GHz`, 8 589 934 592 bytes (8 GB), macOS 15.8.3. The export on the Intel Mac gave 8688 × 5792 pixels (checked).

| Photo | Operation | Mac mini M4 min / median / max | Intel i5-7360U min / median / max |
| --- | --- | --- | --- |
| RAW 50 MP | Info | 0.36 / 0.37 / 1.26 | 1.05 / 1.06 / 5.02 |
| RAW 50 MP | Preview 2000 px | 0.51 / 0.52 / 0.67 | 1.66 / 1.66 / 4.93 |
| RAW 50 MP | Auto | 0.60 / 0.61 / 0.69 | 2.07 / 2.07 / 7.43 |
| RAW 50 MP | Export, full size | 0.60 / 0.60 / 0.61 | 2.38 / 3.03 / 4.10 |
| HEIC 50 MP | Info | 0.10 / 0.10 / 0.11 | 0.11 / 0.12 / 0.18 |
| HEIC 50 MP | Preview 2000 px | 0.14 / 0.14 / 0.15 | 3.03 / 3.07 / 3.62 |
| HEIC 50 MP | Auto | 0.20 / 0.20 / 0.21 | 3.48 / 3.60 / 3.75 |
| HEIC 50 MP | Export, full size | 0.17 / 0.17 / 0.19 | 4.03 / 4.04 / 4.27 |

The slowest run of each RAW operation is the first one (cold file cache, first read of the 58 MB file). Every cell is
3 cold runs on one Mac each (one machine per column, no repeat on a second Intel Mac).

Second round (2026-12-01, same files, same rules): **TIFF 16 bit export** in full size (Display P3 as in the app), and
an **Info request queued in the same helper behind a running export** (the helper answers one request after the other, so
the app's 30 s timer for the Info also counts the wait). Times in seconds, 3 cold runs each:

| Photo | Operation | Mac mini M4 min / median / max | Intel i5-7360U min / median / max |
| --- | --- | --- | --- |
| RAW 50 MP | Export TIFF 16 bit (302 MB file) | 1.01 / 1.02 / 1.80 | 3.52 / 3.88 / 7.05 |
| HEIC 50 MP | Export TIFF 16 bit (322 MB file) | 0.60 / 0.60 / 0.66 | 4.10 / 4.24 / 4.42 |
| RAW 50 MP | Info queued behind a TIFF 16 bit export, total | 1.01 / 1.02 / 1.03 | 3.39 / 3.40 / 3.50 |
| HEIC 50 MP | Info queued behind a TIFF 16 bit export, total | 0.60 / 0.61 / 0.61 | 4.24 / 4.26 / 4.27 |

Derived limits (rule: highest measured value × 2, rounded up to 10 s, never below the Apple Silicon values of 30 s for
Info/Preview/Auto and 120 s for Export): request: highest is still 7.43 s (Auto; the queued Info took at most 4.27 s) →
14.9 s → 20 s → **30 s**; render: highest is now 7.05 s (RAW TIFF 16 bit, first cold run) → 14.1 s → 20 s → **120 s**.
So the measured Intel limits equal the Apple Silicon ones; the rule only raises them for slower Intel Macs than this one.
Not measured: memory pressure (other apps, less than 8 GB), long batches (many exports in a row in one helper), several
requests queued behind one export (only one Info), a network drive, a second Intel Mac.

## 7dh. Hugging Face download with a black-holed IPv6 route: IPv4 first and Xet (2026-12-02, Mac mini M4 16 GB)

Setup: the Mac mini's IPv6 route is a black hole (`curl -6 https://huggingface.co` gives no answer within 8 s, `curl -4`
answers in 0.05 s). One download of `madebyollin/taesd` `diffusion_pytorch_model.safetensors` (9 793 292 bytes, stored
with Xet on the Hub) with `hf_hub_download` in the diffusers runtime (huggingface_hub 1.33.0, hf-xet as locked), a fresh
`HF_HOME` on the FangX disk for every run, one run per row, under the shared test queue lock. "IPv4 first" =
`engines/diffusers/net.py` `install()`, which every engine process calls at start (sorts `socket.getaddrinfo` results
IPv4 first, same addresses).

| Xet | IPv4 first | Time (s) |
| --- | --- | --- |
| on (default) | no | 81.4 |
| on (default) | yes | 1.1 |
| off (`HF_HUB_DISABLE_XET=1`) | no | 80.6 |
| off (`HF_HUB_DISABLE_XET=1`) | yes | 0.5 |

Conclusion: the time is lost in the Python requests before the transfer (each AAAA address waits for its timeout), not in
the Xet transfer; IPv4 first alone removes it, Xet stays on. Open: very large files over Xet on such a route (only a
9.8 MB file measured), and the run-to-run spread (one run per row).

## 7di. Model radar: how far the Hugging Face lists reach (2026-12-02, Mac mini M4 16 GB)

Question: The radar runs once a week. Does its Hugging Face list "new" (every text-to-image upload, sorted by
creation date) reach back a full week?

The public HF API, 2026-12-02 about 20:25, 5 pages × 50 entries each:

| List | Reaches back to | LoRAs among the 250 |
|---|---|---|
| `pipeline_tag=text-to-image` (the list until 0.11.6) | 2026-11-28 22:39 (about 4 days) | 156 (62 %) |
| … plus `filter=diffusers` | 2026-11-24 07:26 | 186 |
| … plus `filter=gguf` | 2026-10-10 21:19 | 22 |

The API has no filter that leaves LoRAs out, and `library=` was ignored (the same answer as without it).

Change (0.11.8): the list "new" reads up to 10 pages, about 8 days at this rate. A second list, new GGUF uploads,
reads 5 pages; it has few LoRAs, so it reaches back weeks.

The same week was then measured with one live radar run (`radar.run`, since = now − 7 days, IPv4 first like the
engine, ~/vk_test/radar_cov.sh, 2026-12-02 21:58):

| Setting | Entries | of them Hugging Face | of them GGUF | Stages |
|---|---|---|---|---|
| before (5 pages, no GGUF list) | 53 | 29 | 1 | D 6, guess 38, unknown 9 |
| after (10 pages + GGUF list) | 60 | 36 | 3 | D 6, guess 41, unknown 13 |

The radar itself leaves LoRAs out, so the gain is 7 models a week. The first attempt of this measurement ran without
IPv4 first and stood still on the Mini's black-holed IPv6 route; the radar of the app runs inside the engine, which
calls `net.install()` (7dh).

## 7dj. Perspective 2: Horizon, lens distortion, edges (0.11.8, 2026-12-04, Mac mini M4 16 GB)

Question: How long do the new Enhance tools take, and what does filling the empty edges cost? Test DMG of commit
33ccea2, one job per row in the app; the time is the job in the app, the engine already loaded except in the first row
(its start is in it). The engine process stays loaded; its size grew from 0.4 to 2.1 GB over the run.

| Tool | Picture | Edges | Time |
|---|---|---|---|
| Horizon | 12 MP (4256×2832) | Crop | 5.3 s (with the engine start) |
| Horizon | 24 MP (6000×4000) | Crop | 2.4 s |
| Horizon | 24 MP | Fill (LaMa) | 45.9 s |
| Upright | 12 MP | Crop | 1.3 s |
| Upright | 24 MP | Crop | 2.6 s |
| Upright | 24 MP | Fill (LaMa) | 6.0 s |
| Lens distortion (Automatic) | 8 MP (3264×2448) | Crop | 1.3 s |
| Lens distortion (Automatic) | 24 MP | Crop | 3.2 s |
| Lens distortion (Automatic) | 24 MP | Fill | 3.5 s |

Fill is slow where the turn leaves long empty wedges (Horizon: 45.9 s against 2.4 s); LaMa works on squares along the
edge. Lens distortion at 24 MP left hardly any empty area, so Fill cost 0.3 s.

Rectify (Scans, photographed pictures), aspect ratio from the quadrilateral:

- A synthetic photographed print (pinhole camera, f = 0.8 × diagonal, tilted 28°) was found automatically; aspect ratio
  1.690 against 1.683 (0.4 %).
- Zhang and He estimate with ±3 px of corner noise: at most 1.2 % off up to 8° tilt, 2.3 % at 20°, 3.6 % at 35°.
- A pure backward tilt with an assumed focal length of 0.7 × diagonal: −12.8 % (true 0.5 × D) to +9.6 % (1.0 × D). This
  is why the tip is to pick a paper size for such photos.

Finding on LaMa: the fill is good on sky, but milky on buildings at the picture's edge. Therefore the default of
*Edges* is Crop (user decision, 2026-12-04). Test photos: Wikimedia Commons (CC BY / BY-SA), only used for testing.

## 7dk. MLX 4-bit packages (FLUX.2 [klein] 4B, Z-Image Turbo) and Qwen-Image 2.1 over MLX (0.11.9, 2026-12-05/06, Mac mini M4 16 GB)

Question: What do the ready-made 4-bit packages for the MLX runtime cost to install and to run, how do they compare with
the same models quantized at runtime (7bs, 7bt), and does Qwen-Image 2.1 run over MLX on a 16 GB Mac?

Setup: Mac mini M4, 16 GB, no okAI job running, under the shared test queue lock. Prompt "a lighthouse on a rocky coast
at sunset, photo", 1024×1024, seed 42, the maker's steps and guidance. Two runs:

- Spike, 2026-12-05 14:26: mflux 0.24.0 called directly (own scripts, no app, no download); one Python process per
  model; peak = MLX's own peak (`mx`), RSS from `time -l`.
- App test, 2026-12-06 10:58-11:22: test DMG of osc/release-next 2aae2bc (version still shown as 0.11.8), installed
  from the catalog, then two pictures per package (the second one warm). Peak = footprint of the engine process.

Install: with hf-xet 1.6.0 the `snapshot_download` of `mflux-community/z-image-turbo-mflux-q4` stayed at 0-byte
`.incomplete` files for 26 min (2026-12-05, outside the app). With `HF_HUB_DISABLE_XET=1` both packages (klein 4.3 GB and
Z-Image 5.5 GB on disk) downloaded in 2:14 min. In the app (without Xet; the session log has no line with "xet"):

| Package | Install | On disk |
| --- | --- | --- |
| FLUX.2 [klein] 4B MLX q4 | about 50 s | 4.3 GiB |
| Z-Image Turbo MLX q4 | about 55 s | 5.5 GiB |

(The two ran partly in parallel, 11:00:11-11:01:50.) Precision in the engine: transformer 4 bit, text encoder 4 bit.

Pictures in the app (4 steps, guidance 1.0 for klein; 8 steps, guidance 0 for Z-Image):

| Run | Load | Picture | Job | s/step | Plan | Footprint peak | Read |
| --- | --- | --- | --- | --- | --- | --- | --- |
| klein 4B q4, first | 9 s | 49.3 s | 62.3 s | 11.09 | 7.7 GB | 6.96 GB | 4.38 GB |
| klein 4B q4, second | - | 49.7 s | 49.8 s | 11.16 | 7.7 GB | 6.96 GB | 0 |
| Z-Image q4, first | about 11 s | 144.5 s | 155.2 s | 17.40 | 7.9 GB | 8.34 GB | 5.59 GB |
| Z-Image q4, second | - | 144.5 s | 144.6 s | 17.39 | 7.9 GB | 8.34 GB | 0 |

The swap did not change during these runs. Both pictures of a package are bit-identical (same seed). Engine log, klein:
4.6 GB in use after loading, peak 6.1 GB after the picture; Z-Image: 5.9 GB after loading, peak 7.3 GB. Z-Image's
footprint (8.34 GB) was about 6 % over its plan (7.9 GB), klein's is under it; fixed in 2416845 (`activations_gb` 2.25,
plan now about 9.1 GB; the plan columns here show the plan at the time of the test). The pictures were looked at in full size:
a sound lighthouse, rocks and sky, no glitches (no people or hands in the motif).

Against runtime quantization (the same Mac, one picture each, same conditions in the app):

| Model | Source | s/step | First picture | Later pictures | Peak | Plan |
| --- | --- | --- | --- | --- | --- | --- |
| klein 4B | 16-bit repo, quantized to 4 bit at runtime (7bs) | 11.13 | 76 s | 50 s | 6.85 GB | 9.9 GB |
| klein 4B | saved `mlx_q4` of the app (7bt, 2nd pass) | - | 62 s | 51 s | 6.91 GB | - |
| klein 4B | ready-made package (7dk) | 11.09 | 49.3 s (job 62.3 s with the load) | 49.7 s | 6.96 GB | 7.7 GB |
| Z-Image Turbo | 16-bit repo, 8 bit at runtime (7bs) | 17.49 | 214 s | 162 s | 12.03 / 8.87 GB | 11.9 GB |
| Z-Image Turbo | saved `mlx_q8` (7bt) | - | 188 s | 165 s | 11.69 / 8.89 GB | - |
| Z-Image Turbo | ready-made package, 4 bit (7dk) | 17.40 | 144.5 s | 144.5 s | 8.34 GB | 7.9 GB |

The speed per step does not change (klein 11.1, Z-Image 17.4-17.5 s): the package saves the first start, not the
steps. Z-Image's first picture is 70 s shorter than the one from the 16-bit repo (214 s, which read 30.5 GB, 7bt) and 44 s
shorter than the saved 8-bit copy (188 s, 10.1 GB read); the package reads 5.59 GB. The Z-Image package also needs less
memory than 8 bit (peak 8.34 against 11.69 GB at the first picture), because the text encoder is 4 bit too (8 bit
before). The 8 bit in 7bs is not the same precision, so the picture differs.

Not working as meant: the AI canvas offered both packages, although they make pictures from text only (the Z-Image
package even as one that can fill; its family is in `FILL_FAMILIES`, `CanvasPage.vue`); fixed before the release
(dc400d3, checked on the Mac mini with the next test build). The Image to image page did
not offer them. An API job with an input picture on the Z-Image package failed at once (1 ms) with the message that the
package only makes pictures from text; the engine was usable afterwards (a 512² picture in 34.4 s, 3.96 s/step).

Qwen-Image 2.1 straight over mflux 0.24.0 (spike, the weights of the self-import folder, 8 steps, no staging, mflux's
lazy loading, text encoder in 16 bit):

| Quantization | Load | Generation | s/step | mx peak | Max RSS | Swap before → after |
| --- | --- | --- | --- | --- | --- | --- |
| q4 | 2.3 s | 217.5 s | 27.19 | 29.33 GB | 5.96 GB | 2.24 → 18.41 GB |
| q8 | 2.4 s | 218.9 s | 27.36 | 32.88 GB | 6.61 GB | 1.80 → 21.49 GB |

Loading is lazy: the weights are read in the first step (q8: 62 s for it). Both ran to the end, with up to 22.5 GB of
swap in use; the pictures were sound (q4: a pier in the picture, less sunset colour). Peaks of 29-33 GB on a 16 GB Mac
are a swap battle, not usable.

Qwen-Image 2.1 in the app (the self-imported folder, 768², 8 steps, guidance 1.0): the MLX engine refused ("needs about
30 GB RAM") and the job went on with Diffusers, streamed from the SSD, with a note in the history ("Made with Diffusers
instead of MLX"). 6:41 min (400.5 s) in total: load and prompt 4:50 min (one-time quantization of text encoder 32.3 s
and transformer about 2 min, the q8 copy stays in the profile), 8 steps 1:37 min (12.09 s/step), decode and save 14 s.
Plan 10.68 GB, footprint peak 12.3 GB (+15 %), 24.11 GB read, swap 1447 → 2142 MB, 2 GB read back from the swap during 2
steps. Precision: transformer 8 bit, text encoder 8 bit.

**Computed, not measured:** Qwen-Image 2.1 over MLX on larger Macs. The user decided on 2026-12-06 not to measure 24 GB
on another Mac; no 32 GB Mac is available. mflux never quantizes the Qwen3-VL text encoder of Qwen-Image 2.1 (about
17.5 GB in 16 bit). From the app's memory plan (the budget is the RAM minus the larger of 4 GB and 20 %):

| Mac | Budget | Smallest plan | Result (computed) |
| --- | --- | --- | --- |
| 16 GB | 12.0 GB | 26.5 GB (4 bit, text encoder freed after the prompt) | does not fit; Diffusers (measured above: peak 12.3 GB) |
| 24 GB | 19.2 GB | 26.5 GB (4 bit, text encoder freed after the prompt) | does not fit; Diffusers |
| 32 GB | 25.6 GB | 26.5 GB (4 bit, text encoder freed after the prompt) | does not fit; Diffusers |
| 36 GB | 28.8 GB | 26.5 GB (4 bit, text encoder freed after the prompt) | fits, 2.3 GB of room |
| 48 GB | 38.4 GB | 36.5 GB chosen (16 bit, text encoder freed after the prompt) | fits, 1.9 GB of room |

The spike's 29.33 GB peak (q4, text encoder not freed) is 3.04 GB above what the plan said for that case (26.29 GB:
text encoder 17.54 + transformer 4.27 + VAE 0.68 + runtime 1.0 + activations 2.8 GB); why is open (not measured; mflux
reads all parts in the first step). By the user's decision of 2026-12-06 the MLX plan carries that margin: it adds
3.05 GB for Qwen-Image 2.1 (`PLAN_EXTRA_GB`, `engines/mlx/main.py`) to the activations and to the step that encodes the
prompt with the text encoder freed afterwards, and then gives 29.3 GB for the spike's case. The table above includes
it: the encoding step is 26.5 GB (17.54 + 4.27 + 0.68 + 1.0 + 3.05), denoising about 11.8 GB; whether encoding really
needs the 3 GB too is not measured, it is counted to be safe. Before the margin the plan said 23.5 GB and 32 GB fitted
with 2.1 GB of room; under-planned, a 32 GB Mac would have swapped instead of going to Diffusers (the fallback only
follows a plan that does not fit).

What follows for the app: the packages are worth offering on 16 GB (a first start in under a minute, 4.3 and 5.5 GB on
disk, the same speed per step as the runtime-quantized models), as pictures from text only. They must not appear on the
AI canvas. The install must not use Xet (`HF_HUB_DISABLE_XET=1`): with hf-xet 1.6.0 a download stood still for 26 min where
the other path needed 2:14 min for both. Qwen-Image 2.1 stays on Diffusers on 16, 24 and 32 GB; over MLX it runs from 36 GB, as
computed with the measured margin. Open: the Qwen plan measured on a Mac with 36 GB or more. (The Z-Image footprint 6 %
over its plan is fixed in 2416845, plan now about 9.1 GB.)

## 7dl. Large downloads without Xet and the stall watchdog (0.11.9, Mac mini M4 16 GB)

Question: Does a 12.8 GB download without Xet run at the line speed with the 0.11.9 stall watchdog active, what does the
SHA-256 check of such a file cost, and how does the watchdog behave when a download stops? Qwen-Image 2.1 on Diffusers
at 16 GB: where does the peak of 12.3 GB (7dk) come from?

Setup (2026-12-06, 16:20-16:25): Mac mini M4, 16 GB, wired network, outside the shared queue lock (network and disk
only; no okAI job running on either Mac, `pgrep okAI-helper` empty). The app's own code path
(`importer._comfy_base_files`, so `_watched`, the 1 MiB chunk size and the watchdog as in the app) in the Diffusers runtime
of the Mac (huggingface_hub 1.33.0, `HF_HUB_DISABLE_XET=1`), one file into a scratch folder on the external disk; sampled
every 20 s, with a guard (no growth for 300 s kills the process; it did not trigger). The file was deleted afterwards.

| File | Size | Time | Average | Peak RSS | CPU while loading | Watchdog |
| --- | --- | --- | --- | --- | --- | --- |
| `Comfy-Org/Ming-Image`, `text_encoders/ming_image_0.2_ling_mini_2.0_w4a8.safetensors` | 12.81 GB (12,813,574,339 bytes) | 209.2 s (run without the app's IPv4-first setting, see below) | 61.2 MB/s | 101.6 MB | 11-15 % | did not fire |
| Z-Image Turbo q4 package, for comparison (7dk, outside the app) | 9.8 GB (with klein, two packages) | 2:14 min | about 73 MB/s | - | - | - |

About 85 s of the 209 s passed before the first byte: the Python process sat in `SYN_SENT` on an IPv6 address of the
Hub's CDN (`lsof`) until it went on over IPv4 (`curl` from the same Mac answered in 0.4 s). That is an artifact of the
measurement script: it called the importer directly, without `net.install()`, which the Diffusers engine runs at its start
(`main.py`) and which puts IPv4 first for all lookups (7dh); in the app every import runs through that engine. The transfer
itself ran at 100-107 MB/s in every 20 s sample (the wired line), 12.8 GB in about 122 s; the slowest full 20 s window was
100.7 MB/s (progress log of this run), far above the stall threshold. Expected in the app: about 122 s of download plus about 19 s of SHA-256 (derived
from this run, not measured separately). The 85 s without a byte were below the 180 s of the watchdog (it did not fire).

SHA-256 over the finished file (`importer._sha256`, 16 MiB blocks, as the app verifies a base file that another model
already has): 19.0 s, 676 MB/s, CPU 40 %, RSS 99 MB. For the second Ming model that is the whole cost of taking the
12.8 GB over instead of downloading them (209 s here).

Facts of the watchdog (from the code and its tests, Mac mini, not repeated here):

- It counts the bytes in the model folder every second and gives up after 180 s without a new byte. The hub writes in
  chunks; the app sets them to 1 MiB, so a running download looks stalled only below about 5.8 kB/s (1 MiB / 180 s);
  with the hub's own 10 MiB chunks it would have been about 58 kB/s.
- A silent socket (the server keeps the connection open and sends nothing) ends earlier on its own: the hub's read
  timeout gives up on its own; expected from the hub code (5 retries x 10 s read timeout + 1 s, about 66 s), not
  measured; the app counts that like a stall. A stall is tried once more, then the job
  fails with `DownloadStalled` (on imports a message in the app's language; base parts, ControlNets and the helpers for
  control pictures end the job with the engine's English message, as every engine error).
- huggingface_hub 1.33 (the Apple runtimes) deletes the partial file after an error, so the second try starts that file
  from zero (files of the same snapshot that are complete stay); huggingface_hub 0.36 (Intel) keeps it and resumes.
  A restart after a stall late in a 12.8 GB file therefore costs up to the whole download (about 2 min at this line,
  more on a slower one).
- Not measured on the real network: a stall mid-transfer (only against a local test server) and the multi-file
  `snapshot_download` of the Z-Image package.

Qwen-Image 2.1 on Diffusers at 16 GB (app test 0.11.9, 7dk: plan 10.68 GB, footprint peak 12.3 GB, 768², 8 steps): the
peak is not the picture. It happens while a new prompt is encoded, when the 8 bit text encoder is loaded: the same
12.2-12.4 GB were measured in 7bd and 7z (1024², "loading the 8 bit text encoder"), so the peak does not depend on the
picture size. The plan figure 10.68 GB is the denoising phase at 768². Computed from the app's memory plan (analysis in
`plans/fehler_0119/befund_C.md`, not measured): text encoder 9.21 GB in 8 bit, with VAE and runtime about 10.9 GB in
the plan; loading it from the quantized cache costs about 1.3-1.5 GB more than the weights. The one-time quantization of
the 16 bit weights runs in a separate throw-away process that loads them whole; during it the app test saw peaks of 6.4 and
6.9 GB and, over the whole job, the swap going from 1447 to 2142 MB (up by about 0.7 GB). The peak is 0.3 GB above the 12.0 GB
budget of a 16 GB Mac; macOS absorbed it (no crash in any run). Decision of 2026-12-06: documented only, the plan is not
changed (counting the encoding extra in the plan would force the 4 bit text encoder on 16 and 24 GB, which costs quality
and rebuilds the caches; computed in `befund_C.md`).

## 7do. Qwen-Image 2.1 over Diffusers on 16 GB, phase by phase (0.11.12, 2026-12-09, Mac mini M4 16 GB)

Question (continues 7dk and 7dl): which phase makes the 12.3 GB peak of a Qwen-Image 2.1 job on a 16 GB Mac, against the
plan's 10.68 GB (the figure the app showed), and what does the one-time quantization cost?

Setup (2026-12-09 15:39-15:51): Mac mini M4, 16 GB, under the shared test queue lock, no okAI job running or waiting, the
user's VulKara not running. The engine of the source copy (osc/release-next 9113617) started as the app starts it
(`main.py`, one process for all three jobs, line protocol), in the Diffusers runtime of the Mac; the model's manifest
copied into a scratch folder on the external disk, so the quantized cache, the prompt cache and the pictures were new and
the self-imported 16-bit weights were only read. 768², 8 steps, guidance 1.0, seed 42 (as in 7dk). Footprint of the
engine and of its child processes (`footprint`, quantize_once.py) and `vm.swapusage` every 2 s; the phases from the
timestamps of the engine's events. `footprint` prints values above 10 GB in whole GB, so the peaks come from the engine's
own footprint report at the end of each job. Script `~/vk_test/f4_qwen_measure.py` (driver) and `f4_qwen_7do.sh`, log
`~/vk_test/f4_qwen_7do.log`.

| Run | Phase | Time | Engine footprint at most | Swap used |
| --- | --- | --- | --- | --- |
| 1: cache empty, new prompt | quantize the text encoder once (own process) | 94.8 s | 2.2 GB (process: 8.2 GB) | 0.86 → 2.29 GB |
| | load the 8 bit text encoder from the cache, read the prompt | 50.4 s | 12.30 GB | 1.35 → 8.19 GB, back to 1.91 GB |
| | quantize the transformer once (own process) | 135.2 s | 2.8 GB (process: not captured, see below) | 1.92 → 1.80 GB |
| | load the 8 bit transformer | 14.3 s | 8.8 GB | up to 5.41 GB |
| | denoise, 8 steps (12.0-12.3 s/step) | 103.8 s | 9.9 GB | 3.51 → 1.44 GB (3 GB read back in 2 steps) |
| | decode and save | 12.3 s | 10.0 GB | 1.43 GB |
| 2: new prompt, cache there | load the text encoder, read the prompt | 35.4 s | 12.36 GB | 1.42 → 8.21 GB, back to 1.83 GB |
| | load the transformer | 14.8 s | 8.0 GB | up to 4.21 GB |
| | denoise, 8 steps (12.1 s/step) | 98.2 s | 10.0 GB | 3.71 → 1.79 GB |
| | decode and save | 11.7 s | 10.0 GB | 1.78 GB |
| 3: same prompt (kept in memory) | denoise, 8 steps (12.1-12.2 s/step) | 97.3 s | 9.83 GB | 1.74 → 1.69 GB |
| | decode and save | 11.7 s | 10.0 GB | 1.69 GB |

Whole jobs: 418 s (run 1, one-time quantization included; 24.7 GB read), 160 s (run 2, 22.5 GB read), 109 s (run 3, 0
read). The swap ended at 1.62 GB (0.86 GB before). Runs 2 and 3 gave the same picture to the bit (same seed and prompt);
the pictures were sound.

Against the plan (budget 12.0 GB on 16 GB; text encoder and transformer in 8 bit, the transformer released while a new
prompt is read):

| Phase | Plan | Measured | Difference |
| --- | --- | --- | --- |
| reading a new prompt | 10.9 GB (computed, not shown by the app) | 12.30-12.36 GB | +1.4-1.5 GB, 0.3-0.4 GB over the budget |
| denoising at 768² | 10.68 GB (the figure the app showed) | 9.8-10.0 GB | under the plan |
| decode | (in the denoising figure) | 10.0 GB | under the plan |

Results: the peak is reading a new prompt, not the picture, as `befund_C.md` derived from 7z, 7bd and 7dk: about 1.5 GB
above the plan while the 8 bit text encoder is loaded from its cache, and with it macOS moves other memory to the swap:
1.35 → 8.19 GB (run 1) and 1.42 → 8.21 GB (run 2), about 6.8 GB, back under 2 GB 17-21 s after the highest sample.
Denoising and decoding stay under the plan. The one-time quantization runs in its own processes, about 4 minutes in all:
the text encoder's held at most 8.2 GB (the swap up by 1.4 GB); for the transformer's the sampled child process showed at
most 0.76 GB and the swap did not grow, so its footprint is not captured reliably (open: whether the work runs in a
further process or from mapped files).
The app showed only the denoising figure: `memory.peak_at` counted the encoding phase only when it was larger than the
denoising at the model's native size, which for Qwen-Image 2.1 (2.8 GB of activations at 1024²) it is not.

Built in (user decision 2026-12-09, "measure again, make the plan honest"; no change to the loading): the plan reports the
encoding phase with the measured 1.5 GB (`encode_peak_gb`, registry `encode_load_gb`), 12.4 GB on 16 GB, and marks the
model as tight where that is above the budget (`tight`); the choice of the quantization stays (counting the 1.5 GB in the
choice would force a 4 bit text encoder on 16 and 24 GB, 7dl). The app shows 12.4 GB as the plan of each job and a
"Tight" tag with a notice in the import and in the installed list that also names the one-time conversion with swap.
Computed, not measured: on 24 GB the same rule gives 19.9 GB against a 19.2 GB budget (tight too).

## 7dn. Core AI: FLUX.2 [klein] 4B cut into 41 pieces, GPU against Neural Engine (2026-12-09, Mac mini M4 16 GB)

Question (continues 7dd and 7dm): 7dd cut the klein denoiser into 134 pieces (about 31 GB, 1.5x per block on the
Neural Engine). Does a coarser cut, only at the 20 input projections of the single blocks (`COARSE=single`, 41 pieces,
20 of them Neural Engine candidates), fit into 16 GB and beat the whole model? Test set as in 7dm, but converted on the
mini (20 min, peak footprint 37 GB with swap) and measured there under the lock; one call = one step at 1024², median
of three after a warm-up; difference against PyTorch MPS fp16 of the same inputs.

| klein 4B fp16, one call | input projections on | load | per call | accuracy | footprint | system used max |
| --- | --- | --- | --- | --- | --- | --- |
| one model (7dm) | GPU | 19 s | 9.91 s | rel. 0.006 | 8.0 GB (7dd) | - |
| 41 pieces | GPU | 22 s | 73.72 s | rel. 0.008 | 19.6 GB | 16.4 GB (swapping) |
| 41 pieces | Neural Engine | 12 s | 70.50 s | rel. 0.008 | 19.8 GB | 16.6 GB (swapping) |

Results:
- The coarse cut does not fit into 16 GB: 19.6 GB footprint (the 7.2 GB weights plus buffers of every piece), the
  system swaps and one step takes 70-74 s, seven times the whole model.
- The Neural Engine share gains 4 % (70.5 against 73.7 s); the 1.5x per block of 7dd is lost in the swapping.
- Accuracy stays right (rel. 0.008), so the cut itself works; memory is the wall. Cutting is ruled out on 16 GB;
  Z-Image (12 GB fp16, larger) was therefore not converted.

SDXL "CPU" run of 7dm checked with powermetrics (`ane_power,gpu_power,cpu_power`, 1 s samples, mini, same model):

| Window | per call | CPU | GPU | Neural Engine |
| --- | --- | --- | --- | --- |
| idle | - | 0.45 W | 0.10 W | 0 W |
| SDXL UNet, unit CPU (103 samples) | 5.96 s | 7.10 W | 0.05 W | 0 W (max 0) |
| SDXL UNet, unit GPU (46 samples) | 3.69 s | 0.45 W | 17.36 W | 0 W (max 0) |

- The "CPU" run really runs on the CPU alone; the Neural Engine draws nothing in any window. Why the M4 CPU is this
  fast (matrix units) is not measured. Per step it used about 42 J against about 64 J on the GPU (power times time,
  CPU and GPU rails only), but it is 1.6x slower; no use for the app.

## 7dm. Core AI: int8 for FLUX.2 [klein] 4B and the SDXL UNet, GPU against Neural Engine (2026-12-08, Mac mini M4 16 GB)

Question (continues 7dd): Does int8 (coreai-opt 0.5.0, weight-only `w8` or weights and activations `w8a8`) make the
klein denoiser faster or put it on the Neural Engine, and does another family (SDXL, a UNet with convolutions) go to
the Neural Engine as one Core AI model? Test set as in 7dd: coreai-torch 0.4.4, coreai-core 1.0.0, torch 2.13.0,
converted on the M2, measured on the mini under the lock with `USE_OS_COREAI=1`; one call = one step, median of three
after a warm-up; difference against PyTorch MPS fp16 of the same inputs (random latents, real weights).

| Model, one call | preferred unit | load | per call | accuracy | footprint |
| --- | --- | --- | --- | --- | --- |
| klein 4B fp16, 1024² (7dd model) | GPU | 19 s | 9.91 s | rel. 0.006 | 8.0 GB (7dd) |
| klein 4B `w8` (3.6 GB file) | GPU | 19 s | 14.01 s | corr 0.9992 | 4.9 GB |
| klein 4B `w8` | Neural Engine | 17 s | 14.01 s | same | 5.3 GB |
| klein 4B `w8a8` (one calibration batch) | GPU / Neural Engine | 214-225 s | 10.07 / 10.06 s | **corr 0.03, unusable** | 10.3 GB |
| SDXL UNet fp16 (Juggernaut XL v7), 1024², batch 2 (CFG) | GPU | 215 s | 3.71 s | corr 1.00000 | 5.5 GB, system max 12.1 GB |
| SDXL UNet fp16 | Neural Engine | 220 s | 3.70 s | same | 5.5 GB |
| SDXL UNet fp16 | CPU | 32 s | 5.97 s | corr 0.99996 | 6.3 GB |

Results:
- "Neural Engine preferred" gives the same time and the same numbers as the GPU in every case: neither the klein
  transformer (fp16, w8, w8a8) nor the SDXL UNet goes to the Neural Engine as one model.
- int8 weights make klein slower (14.0 against 9.9 s, dequantizing on the GPU) and save memory (file 3.6 against 8 GB).
  A third-party conversion on an M4 Max shows the same direction (fp16 10.9 s, int8 11.6 s per picture,
  huggingface.co/mlboydaisuke/FLUX.2-klein-4B-CoreAI). w8a8 with one calibration batch is wrong (correlation 0.03) and
  not faster; not pursued.
- SDXL on Core AI: 3.71 s per step against Diffusers 3.85 s (7ba), 1.04x. The "CPU" run (5.97 s) is suspiciously fast
  for the CPU alone and differs more (0.07); whether Core AI used the Neural Engine there is not measured
  (powermetrics needs sudo).
- Against the app today: klein on MLX 4 bit 11.1 s/step (7dk) against Core AI fp16 9.9 s (1.12x, but 8 GB of weights
  against about 2.3 GB). Nothing here meets the user's rule (same quality, same RAM, faster) on 16 GB.

## 7dp. LTX-2.3 at 1080p: the Metal buffer limit and lazy AdaLN (0.11.12, 2026-12-11/14, Mac mini M4 16 GB and MacBook Pro M2 24 GB)

The user's report: LTX-2.3, 20 s, 1664 × 1088, 24 fps on the M2 (24 GB) stopped at the start of stage 2 with
`[metal::malloc] 15902834688 > 14302248960`. ltx-2-mlx streams the blocks and then computes the AdaLN values per token in
float32 (9 × 4096 × 4 = 147,456 bytes); at 107,848 tokens (61 × 34 × 52) that is exactly the buffer named. MLX's
`max_buffer_length` is 55.5 % of the RAM (M2 14.3 GB, mini 9.53 GB, both read with `mx.device_info`).

Variant L1: lazy AdaLN (`_ADALN_DEDUPE`/`_LAZY`) also under streaming, with the eager block instead of the compiled one
(the compiled block does not take the carrier, so streaming switched it off). Probe `probe.py` through the engine's own
`ltx23.run`, q4 weights, Gemma 3 12B 4 bit, one process per case.

Mac mini M4 16 GB (2026-12-11, 1 + 1 steps, under the queue lock):

| Case | Variant | Time | Peak | Swap added | Result |
|---|---|---|---|---|---|
| 768 × 512 | base / L1 | – | – | – | same latent hash (c807263d…) |
| 1920 × 1088, 10 s | base | 3167 s | 16.54 GB | +1.77 GB | runs |
| 1920 × 1088, 10 s | L1 | 3197 s | 15.72 GB | +2.31 GB | runs, same latent hash (20db0bd0…) |
| 1920 × 1088, 12 s | L1 | 4228 s (stage 1 352 s, stage 2 3368 s) | 18.54 GB | +4.39 GB | runs; base would need an 11.1 GB buffer (> 9.5 GB) |
| tiling 2 × 1 (L4) | – | +40 % time | – | – | dropped |
| sparse attention (L3) | – | no difference | – | – | dropped |

MacBook Pro M2 24 GB (2026-12-11 and 2026-12-14):

| Case | Variant | Time | Peak | Swap added | Result |
|---|---|---|---|---|---|
| 1664 × 1088, 17 s, 1 + 1 steps | L2 (no streaming) | stage 1 612 s | – | +8.7 GB | stopped in stage 2 by the probe's swap guard: unusable on 24 GB |
| 1664 × 1088, 20 s, 1 + 1 steps | L1 | stage 1 782 s | – | +8.3 GB | stopped at the start of stage 2 by the probe's swap guard (limit 8 GB) |
| 1664 × 1088, 10 s, full steps (8 + 3) | L1 | 10,715 s (stage 1 2351 s = 288–313 s/step, stage 2 3 × 2567–2653 s, decoding 463 s) | 15.01 GB | +1.3 GB | runs to the end |

The 2026-12-14 M2 runs did not start from a quiet Mac: 5.6 GB of swap were in use at the start (other programs open,
no restart for 30 days), 6.7 GB at the end. So the 20 s stop says nothing yet about the buffer limit with L1; it was
swap, not `metal::malloc`.

Conclusion: L1 gives the same pictures, the same time and lifts the buffer limit (the mini rendered 12 s at 1920 × 1088,
which the base variant refuses). What then bounds the length on 24 GB is swap in stage 2, not the Metal buffer.

With a start picture (2026-12-17, Mac mini, 704 × 704, 2 s, 1 + 1 steps, the engine's code before and after L1 in the
same probe): the same latent hash (a5fb694c…) and the same peak (8.08 GB). The frame-0 tokens carry their own timestep,
so the AdaLN rows hold 2 distinct values; the dedupe takes them (padded to 256 rows; with 2 rows MLX's matmul was not
bit-identical and the check declined, as designed). Times 155 s before, 123 s after, measured one after the other; the
second run probably started with warm file caches, so the difference does not show that L1 is faster. In the test app
(0.11.12 test build), the same case with full steps took 340–350 s per video (finished, no error, swap 1.4 GB).

## 7dq. Qwen-Image 2.1 GGUF Q4_K_M on 16 GB: first and second job (0.11.13, 2026-12-17, Mac mini M4 16 GB)

Question (follows the observation of the G1 live test, 0.11.12): the first job of the GGUF model reported "macOS read
5 GB back from the swap during 2 steps". Is that every job, or only the first one, which quantizes the text encoder once?

Setup (2026-12-17 17:41-17:52): Mac mini M4, 16 GB, under the shared test queue lock, no okAI job, the user's VulKara not
running; 81 % memory free before. The 0.11.13 test build (osc/release-next 3f16582) from the mounted DMG with its own test
profile; unsloth/Qwen-Image-2.1-GGUF `qwen-image-2.1-Q4_K_M.gguf` imported fresh into it (215 s, base parts from the
cache). Two text jobs one after the other through the app queue: 512², 8 steps, seed 7, the model's default guidance.
Swap read back from `vm_stat` Swapins (16 KB pages) before and after each job. Driver `~/vk_test/qwen.mjs`.

| Job | Time | Read back from swap | Swap used after | Note in the log |
| --- | ---: | ---: | ---: | --- |
| 1 (quantizes and caches the text encoder, 30.6 s) | 323 s | 6.1 GB | 2.1 GB | "macOS read 4 GB back from the swap during 2 steps" |
| 2 (from the cache) | 154 s | 0.05 GB | 2.1 GB | none |

Result: the swap reads belong to the first job only, while the one-time quantization holds the full text encoder; the
second job runs from the quantized cache without swapping, in under half the time of the first. (The G1 live test's
first job took 164 s on 0.11.12; why this first job took twice as long was not measured.) The note itself is right about the swap, but its reason ("other programs hold the
memory") does not fit this case: here the job's own one-time conversion caused it.

## 7dr. LTX-2.5 on 16 GB: feasibility run (0.11.15, 2026-12-20, Mac mini M4 16 GB)

Question (plan of 0.11.15): does LTX-2.5 from `dgrauet/ltx-2.5-mlx-q4` run on 16 GB with the unchanged LTX-2.3 route
(`ltx23.run`, low-memory streaming, `staged_encode`), now that the text encoder is the pack's own Gemma 4 (file
10.56 GB)? Pass = peak ≤ 13 GB and swap growth ≤ 2 GB at 704×704, 2 s; otherwise LTX-2.5 is offered from 24 GB only.

Setup (2026-12-20 14:51-14:56): Mac mini M4, 16 GB, under the shared test queue lock, no okAI job, no VulKara app
running; 36 % memory free at the lowest point, 0.96 GB swap used before. The pack's distilled files only (24 files,
30.24 GB, sizes and sha256 checked against Hugging Face) on FangX. Engine code of 0.11.14 unchanged, called with
`gemma_dir=None` (ltx-2-mlx b82b97e loads Gemma 4 from the pack). 704×704, 2 s, 24 fps (49 frames), seed 7, prompt
"a fox trots through snow, crunching footsteps". Sampler: physical footprint of the process every second
(`proc_pid_rusage`), `mx.get_peak_memory`, swap from `sysctl vm.swapusage`, Swapins from `vm_stat`.

| Phase | Time |
| --- | ---: |
| Load and encode the prompt, first step (warm-up) | 30.4 s |
| Stage 1, 8 steps at 352×352 (euler-ancestral) | 17.0 s per step |
| Upscale ×2 and stage 2, 3 steps at 704×704 | 42.2 s per step |
| Decode video and sound | 23.6 s |
| **Whole job** | **318.6 s** |

| Peak footprint | MLX peak | Swap before / after | Swap growth (max) | Read back from swap |
| ---: | ---: | ---: | ---: | ---: |
| 9.01 GB (while making the video) | 9.28 GB | 0.96 / 1.18 GB | 0.23 GB | 264 pages (~4 MB) |

Result: **passed**. The MP4 has 49 frames (h264) and AAC sound; the frames show the prompt. `staged_encode` worked with
the Gemma 4 encoder of the pack without a change. The status texts still name "Gemma 3 12B" and "LTX-2.3" (fixed texts
of the 2.3 route, to be changed in the build). Open: why the peak stays below the size of the text encoder file was not
examined.

### Length series: 2 to 20 s, 704×704 and 768×512, and "Automatic" (2026-12-20/21, Mac mini M4 16 GB)

Question (plan of 0.11.15, task 8): does the 20 s maximum of LTX-2.3 also hold for LTX-2.5 on 16 GB, at both sizes the
Video page offers up to 720p? Same limits as the feasibility run: peak ≤ 13 GB and swap growth ≤ 2 GB at every length.

Setup: Mac mini M4, 16 GB, under the shared test queue lock, no VulKara app and no other job running; 84-86 % memory
free and 1.4-1.6 GB of 3 GB swap used before each run. ltx-2-mlx b82b97e, the q4 pack `dgrauet/ltx-2.5-mlx-q4`, the
engine's `ltx23.run` as in the build, text to video with sound, 24 fps, seed 7, distilled 8 + 3 steps, the fox prompt
"a fox trots through snow, crunching footsteps"; one process per run, same sampler as above. Loading and encoding the
prompt took about 27 s in every run before the first step.

| Size | Length | Frames | Whole job | Stage 1 per step | Stage 2 per step | Decode | Peak footprint | Swap growth | Read back from swap (pages) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 704×704 | 2 s | 49 | 319 s | 17.5 s | 42 s | 23 s | 9.44 GB | 0 | 176 |
| 768×512 | 2 s | 49 | 305 s | 16.6 s | 61 s, then 33 s | 15 s | 9.11 GB | 0 | 388 |
| 704×704 | 5 s | 121 | 588 s | 24.9 s | 101 s | 54 s | 9.27 GB | 0 | 379 |
| 768×512 | 5 s | 121 | 468 s | 21.0 s | 78 s | 36 s | 9.52 GB | 0 | 240 |
| 704×704 | 10 s | 241 | 1274 s | 47.9 s | 250 s | 108 s | 9.43 GB | 0 | 1885 |
| 768×512 | 10 s | 241 | 942 s | 40.7 s | 173 s | 71 s | 9.72 GB | 0 | 936 |
| 704×704 | 20 s | 481 | 3125 s | 102.0 s | 687 s | 212 s | 9.29 GB | 0 | 4398 |
| 768×512 | 20 s | 481 | 2123 s | 75.8 s | 448 s | 139 s | 9.48 GB | 0 | 1617 |

The MLX peak stayed 9.28 GB in every run; only the footprint of the process grows a little. Free memory went down to
32-51 % during the runs. What grows with the length is the time, above all stage 2 (704×704: 42 s per step at 2 s,
687 s at 20 s). 768×512 is about 32 % faster than 704×704 at 20 s (2123 against 3125 s). At 768×512 the times are close
to those of LTX-2.3 in 7cy (10 s 933 s, 20 s 2079 s; other runs, same Mac).

"Automatic" (the model chooses the length, 704×704, clamp 20 s):

| Prompt | Chosen length | Frames | Whole job | Peak footprint | Swap growth |
|---|---:|---:|---:|---:|---:|
| soap bubbles | 3.7 s | 89 | 457 s | 9.31 GB | 0 |
| cooking | 4.0 s | 97 | 493 s | 9.22 GB | 0.72 GB |
| café dialogue | 5.7 s | 137 | 687 s | 9.16 GB | 0 |

The 20 s clamp never engaged. The cooking prompt was a rerun on 2026-12-21: the first try stopped after 30 s with the
Metal error "GPU Timeout Error (kIOGPUCommandBufferCallbackErrorTimeout)" while encoding the prompt (in `staged_encode`,
at the `mx.eval` of the connector's `text_embedding_projection`); the rerun with identical settings passed. Cause open.

Earlier app test on the same Mac (0.11.15 test build): text to video 2 s 330 s / 9.07 GB; Automatic 5.375 s 565 s /
9.81 GB; start picture to video 2 s 325 s / 10.26 GB; LTX-2.3 2 s 395 s / 8.49 GB.

Observations: at 704×704, 20 s the fox prompt gave a person with a fox head (the prompt misread); at 768×512 a real fox,
with a scene cut at about 6-7 s. The sound of the fox prompt was very quiet (mean about -54 to -62 dB), that of the
dialogue prompt loud (-23.5 dB): the loudness depends on the prompt.

Result: the limits held at every length and both sizes (peak at most 9.72 GB, swap growth at most 0.72 GB), so the
20 s maximum stays for LTX-2.5 on 16 GB. 1080p stays locked for LTX-2.5 until it is measured on the M2 with 24 GB.

## 7ds. Security update of 0.11.16 before and after: every Diffusers and ComfyUI family (2026-12-24, Mac mini M4 16 GB)

Question (security release 0.11.16): do transformers 5.27.1, huggingface-hub 2.8.0 and diffusers 0.43.0 (before:
5.18.0, 1.33.0, 0.41.0) change the pictures, the speed or the memory of the families that run on the Diffusers and
ComfyUI runtimes?

Setup: Mac mini M4, 16 GB, under the shared test queue lock. Before = the 0.11.15 test build on the installed runtimes
(diffusers 0.41.0); after = the 0.11.16 test build on freshly installed runtimes in a separate runtimes folder
(diffusers 0.43.0); the same model folders. One text job per model through the app queue with the maker's settings from
the model's `model.json` (steps, guidance, sampler, negative prompt), 1024² (SD 1.5: 512²), seed 7, the fox prompt,
step caching off. Time = start to saved picture; s/step and peak (footprint) as the queue reports them.

| Model | before: s | after: s | before: s/step | after: s/step | before: peak | after: peak | picture |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| DreamShaper 8 (SD 1.5, 25 steps) | 21 | 25 | 0.51 | 0.51 | 3.8 GB | 3.8 GB | bit-identical |
| RealVisXL V5.0 (SDXL, 30, DPM++ SDE Karras) | 249 | 246 | 7.55 | 7.55 | 8.9 GB | 8.8 GB | other (see below) |
| SD 3.5 Medium (40) | 439 ¹ | 331 | 7.96 | 7.95 | 9.9 GB ¹ | 7.6 GB | bit-identical |
| FLUX.1 [schnell] Q4 (4) | 244 ¹ | 242 ¹ | 29.27 | 29.28 | 11.8 GB | 11.6 GB | bit-identical |
| FLUX.2 [klein] 4B (4) | 60 | 60 | 10.95 | 10.95 | 6.9 GB | 6.9 GB | bit-identical |
| Z-Image Turbo (9) | 181 | 183 | 17.20 | 17.20 | 11.9 GB | 11.9 GB | bit-identical |
| Qwen-Image 2.1 (40) | 1044 ¹ | 904 | 21.41 | 21.42 | 12.3 GB ¹ | 10.0 GB | bit-identical |
| Chroma (GonzaLomo, 11, streamed) | 724 | 637 | 55.69 | 55.91 | 9.7 GB | 8.7 GB | bit-identical |
| Anima Turbo (ComfyUI, 10) | 100 | 97 | 5.85 | 5.84 | 7.0 GB | 7.9 GB | bit-identical |
| NetaYume Lumina v4 (ComfyUI, 45) | 670 | 665 | 13.83 | 13.82 | 9.7 GB | 9.1 GB | bit-identical |
| Ming-Image 0.2 int8 (ComfyUI, 12) | 411 | 409 | 21.30 | 21.29 | 10.2 GB | 10.2 GB | bit-identical |
| MOSS-Image 8-step DMD (ComfyUI, 8) | 204 | 203 | 18.40 | 18.41 | 9.0 GB | 8.9 GB | bit-identical |

¹ The run rebuilt the quantized text encoder ("quantized cache of text_encoder… is outdated, rebuilding"): its key
holds the versions of transformers and diffusers (`quant_cache.py`), so after an update the first picture of such a
model writes it once again (about 1-1.5 min more, a higher peak).

LTX-2.3 (MLX, unchanged) as a check on 0.11.16: 2 s, 704×704, 387 s, peak 7.95 GB (0.11.15: 375 s, 7.97 GB).

Result: 11 of 12 pictures bit-identical and the same speed per step; the differences in time and peak come from the
one-time rebuild and the SSD stream. RealVisXL differed because DPM++ SDE was not reproducible at all: diffusers'
`DPMSolverSDEScheduler` draws its noise from a Brownian tree seeded with `noise_sampler_seed`, which VulKara did not set,
so even two runs on the same version gave different pictures. Since 0.11.16 the scheduler gets the picture's seed; two
runs on 0.11.16 then gave bit-identical pictures (250-255 s, 7.53 s/step). Found in the same test: diffusers 0.43
offers its First Block Cache for FLUX.2, which fails there ("Tensor - list"); step caching leaves FLUX.2 alone.

## 7dt. Text encoders in 8 bit: Quanto against torchao (2026-12-26, Mac mini M4 16 GB)

Question (0.11.17, `plans/QUANTO_BEFUND_01117.md`): optimum-quanto, which VulKara uses for the text encoders in 8 and 4
bit, has had no release since 0.2.7 (2025-03-06). Is torchao's int8 weight-only quantization a replacement on MPS?

Setup: under the shared test queue lock, no VulKara app and no other job running, 82 % memory free before. The Diffusers
runtime (torch 2.14.1, transformers 5.27.1, optimum-quanto 0.2.7); torchao 0.18.0 in a probe folder beside it, not in
the runtime. One process per run. bf16 weights, loaded with transformers; Quanto as VulKara does it
(`transformers.QuantoConfig(weights="int8")`, then moved to MPS); torchao `quantize_(model, Int8WeightOnlyConfig())`
either on MPS or on the CPU before moving. One prompt (the fox in the snow), T5 padded to 256 tokens, Qwen3 to 128; three
encodes, the first one warm-up. Peak = Metal driver memory sampled every 0.2 s; RAM = the process's largest resident set.
Similarity = cosine of the output against bf16 (T5: last hidden state; Qwen3: second to last, as Z-Image uses it).

| Encoder | Way | Load | Encode (2nd/3rd) | GPU peak | RAM peak | Cosine to bf16 |
|---|---|---:|---:|---:|---:|---:|
| T5-XXL (FLUX.1) | bf16 | 15.8 s | 0.75 s | 9.76 GB | 0.44 GB | 1 |
| T5-XXL | Quanto int8 | 49.5 s | 1.32 s | 6.54 GB | 11.85 GB | 0.99674 |
| T5-XXL | torchao int8 on MPS | 24.8 s | 1.65-2.1 s | 15.06 GB | 0.53 GB | **0.13957 (broken)** |
| T5-XXL | torchao int8 on the CPU, then MPS | 34.9 s | 1.63 s | 5.42 GB | 12.86 GB | 0.99701 |
| Qwen3 4B (Z-Image) | bf16 | 13.7 s | 0.33 s | 8.41 GB | 0.54 GB | 1 |
| Qwen3 4B | Quanto int8 | 21.2 s | 0.90 s | 5.22 GB | 11.76 GB | 0.99690 |
| Qwen3 4B | torchao int8 on MPS | 17.9 s | 1.02 s | 12.71 GB | 0.66 GB | 0.99671 |
| Qwen3 4B | torchao int8 on the CPU, then MPS | 27.9 s | 1.01 s | 5.23 GB | 12.85 GB | 0.99671 |

Swap: 1.06 GB used before the first run, 2.8-3.1 GB during the series (the CPU quantization holds the bf16 weights in
RAM, Quanto too).

Result: torchao quantized **on MPS** is no replacement: the peak is higher than bf16 (both copies held), and T5's output
is wrong. Quantized **on the CPU** and then moved it matches Quanto: the same similarity (T5 slightly closer), the same
GPU peak (T5 1.1 GB lower), loading 30 % faster for T5 and 30 % slower for Qwen3, encoding 23 % (T5) and 12 % (Qwen3)
slower. Both 8-bit ways encode 1.8-3.1 times slower than bf16. Open before a switch: torchao's tensors in VulKara's
quantized cache (`quant_cache.py` keeps Quanto's map and requantizes), 4 bit (int4 weight-only on MPS), the other text
encoders (Gemma) and a picture per family.

Qwen2.5-VL 7B (the text encoder of Qwen-Image, `Qwen/Qwen-Image` `text_encoder`, Apache-2.0, 16.6 GB in bf16; downloaded
for this into a probe folder, same day): bf16 does not fit on MPS on 16 GB, so the reference ran in bf16 on the processor
(50 s for the prompt); the output is the last hidden state. The full model class loads its vision part too.

| Way | Load | Encode (2nd/3rd) | GPU peak | RAM peak | Cosine to bf16 |
|---|---:|---:|---:|---:|---:|
| bf16 on the CPU (reference) | - | 50.1 s | - | 11.63 GB | 1 |
| Quanto int8 | 67.3 s | 1.62 s | 11.50 GB | 7.95 GB | 0.99607 |
| torchao int8 on the CPU, then MPS | 73.3 s | 1.93-3.01 s | 12.19 GB | 11.29 GB | **0.97416** |

For Qwen2.5-VL torchao is clearly further from bf16 than Quanto (relative error 0.23 against 0.09) and needs 0.7 GB
more on the GPU: there it is no replacement as it stands.

## 7du. LTX videos: the time left in the app, before and after 0.11.17 (2026-12-26, Mac mini M4 16 GB)

Question (0.11.17): does the time left the queue shows for an LTX video now fit? The queue computes it from the
engine's progress (`queue.ts`: the average time per percent since the first report, times what is left). Up to 0.11.16
the engine counted all 8 + 3 steps as equally long; the second stage and the decode grow with the length (7dr).

Setup: test build of 0.11.17 from a mounted DMG, own profile, under the shared test queue lock, no other job; the queue
read every 5 s through the app. Prompt "a red fox walks through fresh snow in a pine forest, morning light, quiet wind",
seed 7. A timeline of the engine's reports (`ltx23.run` called directly, every report and every new denoising loop
stamped) showed why counting reports goes wrong: LTX-2.5's ancestral loop breaks off at its last step (8 + 3 reports, one
before each step), LTX-2.3's deterministic loop runs out (one more report at the end of each loop). In 0.11.17 each report
says how many steps of its own loop are done, a stage-2 step counts 2 + frames/100 stage-1 steps, the decode 2, and the
decode reports its share instead of leaving the last time left standing.

LTX-2.5, 704×704, 5 s (121 frames), whole job 631 s, peak 9.22 GB:

| Moment | Shown | Real | Off |
|---|---:|---:|---:|
| first estimate (step 2 of stage 1) | 816 s | 526 s | +55 % |
| middle of stage 1 | 479 s | 441 s | +9 % |
| end of stage 1 | 346 s | 366 s | -5 % |
| after stage-2 step 1 | 255 s | 266 s | -4 % |
| after stage-2 step 2 | 159 s | 161 s | -1 % |
| decode starts | 62 s | 61 s | +2 % |

The same clip counted as equal steps (the way up to 0.11.16, from the same run's times) would have shown about 88 s left
at the end of stage 1 where 366 s were left (-76 %). The first estimate is high because the first step includes the
warm-up.

LTX-2.3, 768×512, 2 s (49 frames), whole job 305 s, peak 8.87 GB: shown +27 % to +57 % through stage 1 (180 s shown at
its end, 115 s real), +52 % and +67 % after the stage-2 steps, 32 s instead of 15 s when the decode starts. Here the
second stage and the decode cost less against stage 1 than the LTX-2.5 weights assume (a stage-2 step 1.8 stage-1 steps,
the decode 0.8); the time left is too long rather than too short (up to 0.11.16 about 55 s at the end of stage 1 where
120 s were left). Weights of its own for LTX-2.3 need a length series like 7dr.

Both videos: H.264 with AAC sound, the right number of frames, the fox walks in the snow.

## 7dv. LTX-2.3: the time left, a length series of its own (2026-12-28, Mac mini M4 16 GB)

Question (0.11.18): which weights does LTX-2.3 need for the time left? 7du showed that LTX-2.5's (a stage-2 step 2 +
frames/100 stage-1 steps, the decode 2) make the time left too long for LTX-2.3.

Setup: `ltx23.run` called directly (LTX-2.3 MLX 4 bit, Gemma 3 12B 4 bit), every progress report and every new
denoising loop stamped, one run after the other under the shared test queue lock, no other job. Prompt "a red fox walks
through fresh snow in a pine forest, morning light, quiet wind", seed 7. Swap stayed at 1.5 GB through all runs.

| Size, length | Frames | Whole job | Stage-1 step | Stage-2 step (stage-1 steps) | Decode (stage-1 steps) |
|---|---:|---:|---:|---:|---:|
| 704×704, 2 s | 49 | 341 s | 19.3 s | 42.3 s (2.19) | 22.6 s (1.17) |
| 704×704, 5 s | 121 | 630 s | 25.0 s | 100.7 s (4.03) | 51.6 s (2.06) |
| 704×704, 10 s | 241 | 1289 s | 47.8 s | 247.4 s (5.17) | 103.6 s (2.17) |
| 768×512, 2 s | 49 | 299 s | 18.5 s | 33.0 s (1.79) | 15.1 s (0.82) |
| 768×512, 5 s | 121 | 486 s | 22.5 s | 77.6 s (3.44) | 34.7 s (1.54) |
| 768×512, 10 s | 241 | 915 s | 37.2 s | 170.1 s (4.58) | 68.6 s (1.84) |

Both shares grow with the length and with the picture, and on frames × megapixels (T) all six runs lie on one log curve:
a stage-2 step 1.8·ln T − 3.6 stage-1 steps, the decode 0.7·ln T − 1.1 (each at least 1). Replayed through the queue's
estimate (`queue.ts`: the average time per percent since the first report) from the middle of stage 1 on, LTX-2.5's
weights were off by up to +62 % (704×704, 2 s) and +110 % (768×512, 2 s); the new ones stay within ±13 %, the last
report of the 768×512 2 s clip +21 % (about 3 s). The curve is fitted to these runs, so the check below uses a size the
series did not measure.

App run (test build of 0.11.18 from a mounted DMG, own profile, the queue read every 5 s), 720p 16:9, 4 s (1280×704,
97 frames), whole job 911 s. The time left when each report came:

| Moment | Shown | Real | Off |
|---|---:|---:|---:|
| step 4 of stage 1 (its middle) | 885 s | 696 s | +27 % |
| step 5 | 793 s | 661 s | +20 % |
| step 6 | 724 s | 626 s | +16 % |
| end of stage 1 | 625 s | 551 s | +13 % |
| after stage-2 step 1 | 424 s | 391 s | +8 % |
| after stage-2 step 2 | 247 s | 226 s | +9 % |
| decode starts | 77 s | 65 s | +18 % |

Measured here: a stage-1 step about 35 s, a stage-2 step 163 s (4.66 stage-1 steps, the curve says 4.45), the decode 65 s
(1.86, the curve 2.03). The weights fit; the +27 % in the middle of stage 1 comes from the first step gap (about 50 s,
warm-up), which the queue's average includes, the same effect as the +55 % first estimate in 7du. LTX-2.5's weights
would have shown about −31 % at the end of stage 1 here. Leaving the warm-up out of the queue's estimate is a later
item (it changes every engine's time left).

## 7dw. The time left without a slow first step, all engines (2026-12-29, Mac mini M4 16 GB)

Question (0.11.19): 7du and 7dv showed the time left too long early in an LTX video, because the queue's estimate
(`queue.ts`: the average time per percent since the first progress report) keeps a slow first step gap. Is that so for
every engine, and does counting from the second report help?

Setup: test build of 0.11.18 from a mounted DMG, own profile, one job per model one after the other under the shared
test queue lock, no other job; the page read the queue every 250 ms and stamped every progress change. Prompt "a red fox
sitting in fresh snow in a pine forest, morning light, detailed fur" (videos: "a red fox walks through fresh snow in a
pine forest, morning light, quiet wind"), seed 7, pictures 1024×1024 (DreamShaper 512×512) with 20 steps, videos
704×704. Both estimates replayed from the same stamps: *old* counts from the first report, *new* gives the same first
value and from the third report on counts from the second. Off = shown minus real time left, of the real time left.

| Model (engine) | Whole job | Gaps between the first reports | Off, old | Off, new |
|---|---:|---|---|---|
| RealVisXL V5.0 (Diffusers) | 180 s | 3.8 s each | −5 … −9 % to the middle | same |
| DreamShaper 8 (Diffusers) | 16 s | 0.5–0.8 s | +12 % at 15 %, then −1 … −12 % | +34 % at 15 %, then same |
| FLUX.2 [klein] 4B (Diffusers) | 233 s | 11 s each | −2 … −4 % | same |
| FLUX.3 [klein] 6 bit (MLX) | 283 s | 13 s each | −1 … −4 % | same |
| Anima Turbo (ComfyUI) | 151 s | 5.8 s each | −7 … −13 % | same |
| Z-Image Turbo (Diffusers) | 360 s | 17 s each | 0 … −3 % | same |
| LTX-2.3 MLX 4 bit, 4 s | 581 s | 23 s, **47 s**, 33 s, 23 s | +51 / +28 / +16 / +9 % (steps 3–6) | +23 / +3 / −4 / −8 % |
| LTX-2.5 MLX 4 bit, 2 s | 321 s | 18 s each | +9 … +13 % in stage 1 | same |

No picture model has a slow first step: the load before the first report is not counted today either. DreamShaper's
+34 % is one report 0.5 s after the last, about one poll's resolution. In this LTX-2.3 run the second stage-1 step took
twice as long as the others (it ran right after Z-Image; not checked why); counting from the second report brings the
time left within ±10 % from 20 % on instead of from 35 %. LTX-2.5 showed no slow step in this run.

Since 0.11.19 the queue counts so (`etaStart` in `queue.ts`); the seconds per step and the load time still count from the
first report, so benchmark numbers stay comparable. Check with the 0.11.19 test build, the same LTX-2.3 job: whole job
515 s, every stage-1 step 22.6–23.1 s (no slow step this time); shown time left −5 / −8 / −8 / −9 / −9 / −10 / −11 %
in stage 1, −7 % and −8 % after the stage-2 steps, −17 % when the decode starts — the new estimate as replayed (1–2
points more than the old one without a slow step).

Seen on the way, not changed: pictures end with the decode and saving after the 100 % report (RealVisXL about 8 s), so
the last reports show too little (−20 % at 77 %, −60 % at 95 %); LTX-2.3 jumps to +30 % (new +20 %) when stage 2
starts; a 2 s LTX-2.5 clip shows +11 … +24 %.

## 7dx. LTX-2.5 at 1080p on 24 GB (2026-12-29/30, MacBook Pro M2 24 GB)

The Mac mini has 16 GB, so this one was measured on the M2 (the user's one-off exception to "every test on the mini").
VulKara and large programs closed, no restart, swap 1.2 GB at the start. Probe through the engine's own `ltx23.run`
(arch `ltx25`, ltx-2.5-mlx-q4 copied to the internal SSD), 1920 × 1088, 24 fps, prompt "a red fox walks through fresh
snow in a pine forest, morning light, quiet wind", seed 7, one process per run, one after another. Guard: a run stops
when swap grows more than 8 GB over its start, or after 90 min (1 + 1 steps) or 3.5 h (full steps). With 1 + 1 steps the
memory is that of the length (7dp), so they find the limit fast; the full run gives time and picture.

| Run | Stage 1 | Stage 2 | Decoding | Whole job | MLX peak | Swap growth | Result |
|---|---:|---:|---:|---:|---:|---:|---|
| 5 s, 121 frames, 1 + 1 steps | 148 s (8,160 tokens) | 1,041 s (32,640) | 259 s | 1,493 s | 15.96 GB | +2.8 GB | runs |
| 10 s, 241 frames, 1 + 1 steps | 364 s (15,810) | 3,263 s (63,240) | 528 s | 4,203 s | 16.24 GB | +2.4 GB | runs |
| 20 s, 481 frames, 1 + 1 steps | 1,006 s | not done after 72 min (124,440) | – | stopped at 90 min | – | up to +6.9 GB | stopped by the time guard; no Metal error |
| **5 s, 121 frames, full steps (8 + 3)** | 8 × ~148 s | 3 × ~1,000 s | 243 s | **4,475 s (75 min)** | 15.96 GB | none | runs |

The memory held at every length (no `metal::malloc`, the lazy AdaLN of 7dp carries over to LTX-2.5); what grows is the
time: a stage-2 step takes about three times as long at twice the length. Projected with full steps (not measured):
10 s about 3.7 h, 20 s over 10 h. Seen (first, middle and last frame, the middle one at full size): the same fox
throughout, four legs and tail, sharp fur, trees and snow; AAC sound track at -24 dB mean.

Result: since 0.11.19 LTX-2.5 takes 1080p on Macs from 24 GB, at most 10 s there (`maxVideoSecondsFor` in
`video_limits.ts`, `LTX25_1080P_MAX_SECONDS` in `ltx23.py`, also for Automatic); 720p stays at 20 s.

## 7dy. Develop: the sharp detail picture when zoomed in (2026-12-31, Mac mini M4 16 GB)

App test of the 0.11.20 test build (00540d1) over CDP, Canon EOS RP CR3 (6240 × 4160) with the camera's own values,
window at 1600 × 1100 and device scale 1, preview frame 804 × 536 px. The detail picture is asked for 350 ms after the
view stops changing (zoom, move, slider); the times are from the change to the loaded picture, polled every 100 ms, so
they include those 350 ms. Mini queue: free before and after.

| Change at 338 % | Detail picture shown after | Size |
| --- | ---: | --- |
| move (one wheel notch) | 408 ms | 804 × 536 |
| slider changed by 5 steps | 510 ms | 804 × 536 |

So the helper decodes the visible part of the RAW in about 60–160 ms on top of the wait. On a 1× screen the detail
comes only past 2.5 × (the frame's long side × zoom must exceed the 2000-pixel preview); a Retina screen (2×) gets it
from about 125 % at this frame size (computed, not measured). A part of the photo smaller than the frame comes at its
own full resolution, not enlarged (seen: a cropped photo gave 700 × 406 for an 804 × 466 frame).
