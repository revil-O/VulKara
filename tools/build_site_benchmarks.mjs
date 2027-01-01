// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The benchmarks page of the website (site/benchmarks/, written by tools/build_site_pages.mjs): the measurements of
// docs/MEASUREMENTS.md as charts. The figures below are copied from there by hand (section in `ref`); a new
// measurement goes into MEASUREMENTS.md first, then here. The charts are plain HTML and CSS (no script needed), a
// tooltip comes from site/bench.js, and every chart has its table.

import { createHash } from 'node:crypto'

const MEASURED = 'Apple M2, 24 GB'

// before → after, per step and the engine's peak (MEASUREMENTS 7m, 7n, 7o, 7ab, 7ac, 7ad, 7ae, 7ag, 7ai; gb left out where not measured)
const CHANGES = [
  { ref: '7n', model: 'SD 1.5 (epiCPhotoGasm), 512 px', runtime: 'Diffusers', step: [1.55, 0.72], gb: [7.3, 3.7], why: 'attention heads padded to a size the fused kernel takes' },
  { ref: '7n', model: 'SD 1.5 (epiCPhotoGasm), 1024 px', runtime: 'Diffusers', step: [9.4, 4.8], gb: [9.8, 5.0], why: 'padded heads, no attention slicing' },
  { ref: '7n', model: 'SDXL (JuggernautXL), 2048 px', runtime: 'Diffusers', step: [111, 28], gb: [17.4, 12.1], why: 'no attention slicing on MPS' },
  { ref: '7n', model: 'SDXL (JuggernautXL), 1024 px', runtime: 'Diffusers', step: [4.9, 5.0], gb: [9.0, 8.8], why: 'unchanged: its heads were fused already' },
  { ref: '7m', model: 'FLUX.1 dev, 1024 px', runtime: 'MLX, 4 bit', step: [175, 46], gb: [18.1, 13.0], why: 'decoded in tiles when the free memory is short' },
  { ref: '7m', model: 'Krea 2 Turbo, 1024 px', runtime: 'MLX, 4 bit', step: [212.5, 81.5], gb: [18.2, 16.1], range: ['211–214', '78–85', '18.2', '15.6–16.6'], why: 'decoded in tiles when the free memory is short' },
  { ref: '7o', model: 'Wan 2.2 I2V 14B, 832×480, 1 s', runtime: 'ComfyUI, Q4_K', step: [210.5, 148.3], gb: [12.7, 12.9], why: 'PyTorch attention instead of sub-quadratic' },
  { ref: '7o', model: 'NetaYume v4 (Lumina 2), 1024 px', runtime: 'ComfyUI', step: [32.45, 28.7], gb: [15.85, 14.7], range: ['31.9–33.0', '28.7', '15.5–16.2', '14.1–15.3'], why: 'PyTorch attention instead of sub-quadratic' },
  { ref: '7o', model: 'Pony V7 Q8_0 (AuraFlow), 1024 px', runtime: 'ComfyUI, GGUF', step: [46.05, 46.7], gb: [15.35, 13.0], range: ['46.0–46.1', '46.7', '14.8–15.9', '12.3–13.7'], why: 'PyTorch attention instead of sub-quadratic' },
  { ref: '7o', model: 'Anima-Turbo, 1024 px', runtime: 'ComfyUI', step: [12.1, 11.8], gb: [10.0, 10.0], why: 'PyTorch attention instead of sub-quadratic' },
  { ref: '7ae', model: 'NetaYume v4 (Lumina 2), 16 GB (8 GB wired)', runtime: 'ComfyUI', step: [30.6, 28.3], gb: [10.6, 8.7], why: 'the text encoder dropped after encoding' },
  { ref: '7ae', model: 'Pony V7 Q8_0, 16 GB (8 GB wired)', runtime: 'ComfyUI, GGUF', step: [64.7, 46.9], gb: [6.6, 9.7], why: 'whole in memory without its text encoder instead of LOW_VRAM' },
  { ref: '7ad', model: 'FLUX.2 [klein] 9B streamed, 16 GB plan, the plan counts its blocks', runtime: 'Diffusers', step: [50.4, 54.3], gb: [14.3, 10.6], why: 'blocks in flight counted at their size: 2 instead of 9 blocks kept' },
  { ref: '7ac', model: 'FLUX.2 [klein] 9B streamed, 16 GB plan, busy GPU', runtime: 'Diffusers', step: [67.0, 50.4], gb: [19.6, 14.3], why: 'at most two streamed blocks wait on the GPU' },
  { ref: '7ag', model: 'MOSS-Image (int8 file), 1024 px, CFG 3', runtime: 'ComfyUI', step: [72.8, 48.9], why: 'float16 instead of bfloat16, also for its int8 layers' },
  { ref: '7ai', model: 'Fibo 2.0 Edit Turbo (int8 file), edit at 1024 px', runtime: 'ComfyUI', step: [110.7, 69.3], why: 'float16 instead of bfloat16, the same picture (PSNR 47 dB)' },
  { ref: '7ab', model: 'MiaoMiao RealSkin (Anima), 1024×1536, CFG 5', runtime: 'ComfyUI', step: [123.5, 92.3], range: ['117–130', '92.3'], why: 'float16 instead of bfloat16, which MPS computes at half the speed' },
  { ref: '7ab', model: 'MiaoMiao RealSkin (Anima), 512×768, CFG 5', runtime: 'ComfyUI', step: [21.2, 18.1], why: 'float16 instead of bfloat16' },
  { ref: '7bb', model: 'AuraFlow v0.3, 1024 px, 24 GB', runtime: 'Diffusers', step: [79.3, 46.3], gb: [18.7, 12.8], range: ['77.6–81.0', '46.3'], why: '16 bit only with 2 GB of room under the budget: 8 bit instead of weights read again every step' },
  { ref: '7bc', model: 'Z-Image Turbo, 1024 px, Mac mini M4 16 GB', runtime: 'MLX, 8 bit', step: [121.5, 17.8], gb: [24.8, 12.0], range: ['117–126', '17.8', '23.9–25.6', '12.0'], why: 'the weights read part by part after loading, not all at once in the first step' },
  { ref: '7bc', model: 'FLUX.2 [klein] 4B, 1024 px, Mac mini M4 16 GB', runtime: 'MLX, 4 bit', step: [16.5, 11.3], gb: [11.4, 7.0], range: ['16.3–16.7', '11.3'], why: 'the weights read part by part after loading' },
  { ref: '7be', model: 'FLUX.1 dev, 1024 px, Mac mini M4 16 GB, 28 steps → Turbo-Alpha 8 steps (s per picture)', runtime: 'Diffusers, 4 bit', step: [664, 258], gb: [9.6, 9.6], why: 'a step-distilling LoRA: 8 steps at 1.34 times the time each' },
  { ref: '7be', model: 'FLUX.1 dev, 768 px, Mac mini M4 16 GB', runtime: 'Diffusers', step: [34.4, 18.9], gb: [10.1, 9.95], why: 'transformer in 4 bit in memory instead of 16 bit streamed from the SSD' },
  { ref: '7be', model: 'FLUX.2 [klein] 9B, 768 px, Mac mini M4 16 GB', runtime: 'Diffusers', step: [22.3, 17.0], gb: [10.7, 9.0], why: 'transformer in 4 bit in memory instead of 16 bit streamed from the SSD' },
  { ref: '7bf', model: 'Inpainting, remove (empty prompt), FLUX.1 dev, 1024 px, Mac mini M4 16 GB (s per picture)', runtime: 'Diffusers, 4 bit', step: [832, 491], gb: [10.8, 11.5], why: 'LaMa fills the part first, the model refines 40 % of the steps; nothing invented there any more' },
  { ref: '7bd', model: 'Krea 2 Turbo, 1024 px, Mac mini M4 16 GB (MLX peak)', runtime: 'MLX, 4 bit', step: [41.3, 43.8], gb: [14.3, 11.3], why: 'the picture decoded in 256 px tiles instead of 512' },
  { ref: '7bd', model: 'Qwen-Image 2.1, 1024 px, Mac mini M4 16 GB', runtime: 'Diffusers, 8 bit', step: [42.4, 43.9], gb: [18.7, 12.3], range: ['42.2–42.5', '43.9', '18.6–20.2', '12.2–12.4'], why: 'the staged text encoder let go after encoding, the one-time quantization in a process of its own' },
  { ref: '7bt', model: 'NetaYume v4 (Lumina 2), 1024 px, Mac mini M4 16 GB, pictures 2–5 (s per picture)', runtime: 'ComfyUI', step: [679, 684], gb: [10.51, 9.22], range: ['677–680', '683–684', '10.51', '9.18–9.22'], why: 'the text encoder freed before the sampler (VulKaraEncodeAndFree), the same picture' },
  { ref: '7bt', model: 'FLUX.2 [klein] 4B, first picture, Mac mini M4 16 GB (s per picture)', runtime: 'MLX, 4 bit', step: [76, 62], gb: [6.85, 6.91], why: 'its 4 bit copy saved once next to it: 4.2 instead of 14.9 GB read' },
  { ref: '7bt', model: 'ERNIE-Image Turbo, first picture, Mac mini M4 16 GB (s per picture)', runtime: 'MLX, 4 bit', step: [273, 252], gb: [10.11, 8.97], why: 'its 4 bit copy saved once: 6.2 instead of 21.6 GB read, no swap' },
  { ref: '7bu', model: 'Z-Image Turbo, first picture, Mac mini M4 16 GB (s per picture)', runtime: 'MLX, 8 bit', step: [214, 180.5], gb: [12.03, 8.97], why: 'its 8 bit copy saved once, and a prompt encoded before does not read the text encoder' },
  { ref: '7bv', model: 'SD 3.5 Medium, new prompt per picture, Mac mini M4 16 GB (s per picture)', runtime: 'Diffusers, 8 bit', step: [365, 361], gb: [11.1, 10.2], range: ['364–375', '359–373', '11.08–11.12', '9.72–10.77'], why: 'its GGUF copy read as views of the file instead of a copy of every tensor' },
  { ref: '7bx', model: 'Fibo 2.0 Edit Turbo, edit at 1024 px, Mac mini M4 16 GB (s per picture)', runtime: 'MLX, 8 bit', step: [254, 263], gb: [13.55, 11.03], range: ['253–258', '254–274', '13.53–13.56', '11.02–11.05'], why: 'the transformer read after the text encoder and the picture to edit, the same pictures' },
]

// the memory plan against the engine's measured peak, 1024 px (MEASUREMENTS 7m): [model, runtime, used, planned]
const PLAN = [
  ['Z-Image Turbo', 'MLX, 8 bit', 16.8, 14.9],
  ['FLUX.2 [klein] 4B', 'MLX, 8 bit', 13.3, 12.5],
  ['FLUX.2 [klein] 9B', 'MLX, 4 bit', 14.3, 14.5],
  ['Krea 2 Turbo', 'MLX, 4 bit', 18.2, 14.7],
  ['ERNIE-Image Turbo', 'MLX, 4 bit', 13.7, 11.2],
  ['FLUX 3 Image Klein', 'MLX, 6 bit', 13.1, 12.5],
  ['FLUX.1 dev', 'MLX, 4 bit', 18.1, 13.9],
  ['JuggernautXL v7', 'Diffusers, 16 bit', 8.8, 9.4],
  ['epiCPhotoGasm (SD 1.5)', 'Diffusers, 16 bit', 8.8, 3.9],
  ['SD3.5 Medium', 'Diffusers', 14.0, 14.7],
  ['Chroma1 Flash', 'Diffusers, 8 bit', 11.9, 15.5],
  ['Qwen-Image 2.1', 'Diffusers, streamed', 15.7, 13.0],
  ['AuraFlow v0.3', 'Diffusers, 8 bit', 14.6, 13.3],
]

// the plans brought to the measurements (MEASUREMENTS 7p, 7ag, 7ai, 7aj, 7an; used = 7n for SD 1.5, the middle of 7o's range for ComfyUI)
const PLAN_AFTER = [
  ['epiCPhotoGasm (SD 1.5), 512 px', 'Diffusers, 16 bit', 3.7, 3.6],
  ['epiCPhotoGasm (SD 1.5), 1024 px', 'Diffusers, 16 bit', 5.0, 5.0],
  ['FLUX.2 [klein] 4B, 1024 px', 'Diffusers, 8 bit (16 GB plan)', 9.5, 9.4],
  ['Juggernaut XL (SDXL), 1024 px', 'Diffusers, 16 bit', 9.4, 8.8],
  ['Juggernaut XL + ControlNet Union, 1024 px', 'Diffusers, 16 bit: the ControlNet counted (7as; 9.4 planned before)', 12.65, 12.2],
  ['Juggernaut XL + ControlNet Union, 1024 px, 16 GB plan', 'Diffusers, ControlNet in 8 bit: refused before', 11.5, 11.6],
  ['Anima-Turbo', 'ComfyUI', 10.0, 9.1],
  ['NetaYume v4 (Lumina 2)', 'ComfyUI', 14.7, 14.1],
  ['Pony V7 Q8_0 (AuraFlow)', 'ComfyUI, GGUF', 13.0, 13.9],
  ['Qwen-Image 2.1, streamed (16 GB plan)', 'Diffusers, kept blocks counted (7w)', 12.1, 11.8],
  ['MOSS-Image, 16 GB (8 GB wired)', 'ComfyUI, int8; encoder and model apart (7ag)', 8.4, 9.2],
  ['NetaYume v4 (Lumina 2), 16 GB (8 GB wired)', 'ComfyUI; encoder and model apart (7ae, 7ag)', 8.7, 8.9],
  ['Fibo 2.0 Edit Turbo, edit', 'ComfyUI, int8; its activations counted (7ai)', 14.8, 14.6],
  ['Fibo 2.0 Edit Turbo, edit, 16 GB (8 GB wired)', 'MLX, 8 bit; text encoder dropped first (7aj)', 11.0, 11.5],
  ['Fibo 2.0 Dev, edit', 'ComfyUI, int8; guidance, two passes per step (7an)', 15.0, 14.6],
  ['Ideogram 4, 768 px', 'MLX, 4 bit · 94–100 s/step (7bb)', 17.0, 17.2],
  ['Qwen-Image 2.1, 1024 px', 'Diffusers, streamed · 3.1 GB above its plan (7bb)', 17.5, 14.4],
  ['Krea 2 Turbo, 768 px', 'MLX, 4 bit · 2.2 GB above its plan (7bb)', 15.6, 13.4],
  ['AuraFlow v0.3, 1024 px, 24 GB plan', 'Diffusers, 16 bit · 72 s/step, the 8 bit plan of 16 GB does 44 (7bb)', 18.7, 18.7],
  ['AuraFlow v0.3, 1024 px, 24 GB, 2 GB margin for 16 bit', 'Diffusers, 8 bit · 46 s/step (7bb)', 12.8, 13.3],
  ['FLUX 3 Image Klein, 768 px, with the upsampler', 'MLX, 6 bit · the upsampler adds 2.8 GB (7bb)', 14.7, 12.5],
  ['NetaYume v4 (Lumina 2), 768 px', 'ComfyUI (7bb)', 15.3, 14.1],
]

// 0.7.11 on the Mac mini M4, 16 GB, 1024 px (MEASUREMENTS 7af, 7ah)
const PLAN_M4 = [
  ['CyberRealistic Pony v18 (SDXL)', 'Diffusers, 16 bit · 3.8 s/step', 8.8, 9.4],
  ['NetaYume v4 (Lumina 2)', 'ComfyUI · 13.8 s/step', 10.8, 11.6],
  ['MiaoMiao RealSkin (Anima)', 'ComfyUI, float16 · 11.7 s/step', 7.0, 9.1],
  ['FLUX.2 [klein] 9B', 'Diffusers, streamed · 26.4 s/step', 10.5, 11.5],
  ['MOSS-Image (test build)', 'ComfyUI, int8 · 37.0 s/step', 9.1, 9.2],
  ['ERNIE-Image Turbo (test build 2026-11-02)', 'MLX, 4 bit · 28.0 s/step', 8.7, 11.2],
  ['Juggernaut XL v7 (SDXL, test build 2026-11-02)', 'Diffusers, 16 bit · 3.85 s/step', 8.9, 9.4],
  ['Fibo 2.0 Edit Turbo, 768 px (test build 2026-11-02)', 'MLX, 8 bit · 28.5 s/step, 6.3 GB short: 18.9 GB read back from the swap', 10.2, 10.8],
  ['Juggernaut XL v7 + ControlNet Canny (test build 2026-11-03)', 'Diffusers, 16 bit · 5.97 s/step (7bc)', 11.6, 11.5],
  ['Fibo 2.0 Edit Turbo + anime LoRA (test build 2026-11-03)', 'MLX, 8 bit · 29.6 s/step (7bc)', 11.7, 11.5],
  ['ERNIE-Image Turbo with the enhancer (test build 2026-11-03)', 'MLX, 4 bit · 29.2 s/step (7bc)', 9.5, 11.2],
  ['FLUX.2 [klein] 4B (test build 2026-11-03)', 'MLX, 4 bit · 16.3 s/step (7bc)', 11.4, 9.9],
  ['GonzaLomo Chroma, 768 px (test build 2026-11-03)', 'Diffusers, streamed · 38.8 s/step (7bc)', 12.4, 11.5],
  ['FLUX.1 Fill [dev], new prompt (test build 2026-11-05)', 'Diffusers, 4 bit GGUF · 254 s per picture, 8 steps (7bf)', 10.9, 10.0],
  ['Fibo 2.0 Edit Turbo, masked edit (test build 2026-11-05)', 'MLX, 8 bit · 250 s; the picture goes along as context tokens (7bg)', 13.5, 14.4],
  ['Fibo 2.0 Edit Turbo, edit on a quiet Mac (test build 2026-11-06, before 7bx)', 'MLX, 8 bit · 252 s; the picture to edit encoded whole, as its VAE needs (7bq)', 13.53, 14.4],
  ['Restore, repair with the consistency LoRA, klein 4B', 'Diffusers · 116–130 s (7bh)', 11.7, 12.9],
  ['Restore, repair, klein 9B', 'Diffusers · 238 s; the reference tokens counted, 9.8 planned before (7bh)', 12.5, 12.6],
  ['Image to image, Keep the picture, klein 4B', 'Diffusers · 108 s (7bi)', 10.1, 12.9],
  ['Z-Image Turbo, Electron 44.10.2 and new runtimes', 'Diffusers · 191 s (7bj)', 12.0, 11.9],
  ['FLUX 3 Image Klein, new runtimes', 'MLX, 8 bit · 74 s (7bj)', 10.6, 10.0],
  ['FLUX.1 [schnell] 8 bit, streamed, new runtimes', 'Diffusers · 248 s, 98–106 GB read per picture (7bj)', 15.9, 12.0],
  ['Anima Turbo, ComfyUI 0.44.0', 'ComfyUI · 103 s (7bj)', 8.8, 9.1],
  ['MOSS-Image 8-step DMD, ComfyUI 0.44.0', 'ComfyUI · 209 s (7bj)', 9.1, 9.2],
  ['NetaYume v4, ComfyUI 0.44.0, 20 steps', 'ComfyUI · 322 s; planned 11.6 in 0.7.11 (7bj)', 10.7, 8.9],
  ['FLUX.2 [klein] 9B, 768 px, GGUF copy instead of Quanto', 'Diffusers, 4 bit · 17.6 s/step (7bl)', 9.0, 9.8],
  ['FLUX.1 dev + Turbo-Alpha, GGUF copy instead of Quanto', 'Diffusers, 4 bit · 30.2 s/step (7bl)', 10.9, 10.9],
  ['SD 3.5 Medium, GGUF copy', 'Diffusers, 8 bit · 8.0 s/step (7bl)', 4.8, 10.4],
  ['Qwen-Image 2.1, GGUF copy instead of Quanto', 'Diffusers, 8 bit · 21.5 s/step, guidance 1 (7bl)', 12.3, 11.9],
  ['Juggernaut XL + ControlNet Canny, ControlNet by optimum-quanto', 'Diffusers · 6.0 s/step (7bl)', 11.2, 11.5],
  ['DreamShaper 8, 512 px, pictures 2–5 (Phase 3)', 'Diffusers, 16 bit · 14 s (7bs)', 3.79, 3.6],
  ['Juggernaut XL v7, pictures 2–5 (Phase 3)', 'Diffusers, 16 bit · 140 s (7bs)', 8.76, 9.4],
  ['SD 3.5 Medium, pictures 2–5 (Phase 3)', 'Diffusers, 8 bit · 327 s (7bs)', 5.94, 10.4],
  ['FLUX 3 Image Klein, pictures 2–5 (Phase 3)', 'MLX, 8 bit · 217 s (7bs)', 10.63, 10.0],
  ['FLUX.1 [schnell] Q8, streamed, pictures 2–5 (Phase 3)', 'Diffusers · 122 s (7bs)', 8.93, 12.0],
  ['GonzaLomo Chroma, streamed, pictures 2–5 (Phase 3)', 'Diffusers · 1617 s (7bs)', 9.32, 11.5],
  ['FLUX.2 [klein] 4B, pictures 2–5 (Phase 3, after)', 'MLX, 4 bit · 51 s (7bt)', 6.91, 9.9],
  ['ERNIE-Image Turbo, pictures 2–5 (Phase 3, after)', 'MLX, 4 bit · 238 s (7bt)', 8.98, 11.2],
  ['Anima Turbo, pictures 2–5 (Phase 3, after)', 'ComfyUI · 64–87 s (7bt)', 10.02, 9.1],
  ['NetaYume v4, pictures 2–5 (Phase 3, after)', 'ComfyUI · 683 s (7bt)', 9.22, 8.9],
  ['Z-Image Turbo, first picture (Phase 3, after)', 'MLX, 8 bit · 180 s (7bu)', 8.97, 11.9],
  ['FLUX.2 [klein] 9B, same prompt (Phase 3, after)', 'Diffusers · 116 s (7bt)', 9.04, 9.8],
  ['FLUX.2 [klein] 9B, new prompt per picture', 'Diffusers · 158–170 s; the 8 bit text encoder alone takes 11 GB (7bv, 7bw)', 12.42, 9.8],
  ['Fibo 2.0 Edit Turbo, edit (Phase 3, after)', 'MLX, 8 bit · 254–274 s (7bx)', 11.03, 14.4],
  ['AI Canvas Extend, FLUX.2 [klein] 4B + outpaint LoRA', 'Diffusers · 104–126 s per picture (7cg)', 10.2, 11.6],
]

// the recommended list of 0.10.0: the models kept, each with its last five-picture series on the Mac mini M4 16 GB,
// the highest peak of pictures 2–5 against the plan (MEASUREMENTS 7cq, 7cr)
const RECOMMENDED = [
  ['SD 1.5, 512 px', 'Diffusers · 14 s (7cr)', 3.79, 3.6],
  ['Dreamlike Diffusion 1.0, 512 px', 'Diffusers · 14 s (7cr)', 3.67, 3.6],
  ['Arcane Diffusion, 512 px', 'Diffusers · 14 s (7cr)', 3.78, 3.6],
  ['Mo-Di Diffusion, 512 px', 'Diffusers · 14 s (7cr)', 3.78, 3.6],
  ['GhostMix v2, 512 px', 'Diffusers · 15 s (7cr)', 3.78, 3.6],
  ['CyberRealistic Final, 512 px', 'Diffusers · 32 s (7cr)', 3.78, 3.6],
  ['Realistic Vision 5.1, 512 px', 'Diffusers · 14 s; 32 bit saved in 16 bit once (7cr)', 3.79, 3.6],
  ['Counterfeit V2.5, 512 px', 'Diffusers · 11 s; saved in 16 bit (7cr)', 3.67, 3.6],
  ['DucHaiten AIart, 512 px', 'Diffusers · 14 s; saved in 16 bit (7cr)', 3.79, 3.6],
  ['ReV Animated 1.2.2, 512 px', 'Diffusers · 14 s; saved in 16 bit (7cr)', 3.80, 3.6],
  ['SD 2.1, 768 px', 'Diffusers · 14 s; plan corrected from 4.1 GB (7cr)', 5.79, 5.8],
  ['SDXL Base 1.0', 'Diffusers · 121 s (7cr)', 8.78, 9.4],
  ['SDXL Turbo, 512 px', 'Diffusers · 2 s (7cr)', 8.75, 8.28],
  ['DreamShaper XL v2 Turbo', 'Diffusers · 27–28 s (7cr)', 8.78, 9.4],
  ['Animagine XL 4.0', 'Diffusers · 114 s (7cq)', 8.78, 9.4],
  ['RealVisXL V5.0', 'Diffusers · 235 s; DPM++ SDE takes two passes per step (7cq)', 8.79, 9.4],
  ['NoobAI-XL 1.1', 'Diffusers · 102 s (7cq)', 8.77, 9.4],
  ['Juggernaut XL v9', 'Diffusers · 141 s (7cq)', 8.78, 9.4],
  ['CyberRealistic Pony v18', 'Diffusers · 231 s; file turned into a folder (7cr)', 8.86, 9.4],
  ['JANKU Illustrious XL', 'Diffusers · 120 s; as a folder (7cr)', 8.81, 9.4],
  ['Retrordinary', 'Diffusers · 150 s; as a folder (7cr)', 8.84, 9.4],
  ['LUSTIFY apexV8', 'Diffusers · 123 s; as a folder (7cr)', 8.81, 9.4],
  ['MoP Mix fustercluck', "Diffusers · 26 s with the maker's LCM; as a folder (7cr)", 8.81, 9.4],
  ['SD 3.5 Medium', 'Diffusers, 8 bit · 325 s (7cr)', 5.31, 10.4],
  ['SD 3.5 Large, streamed', 'Diffusers · 574–601 s; streamed instead of 8 bit on 16 GB (7cr)', 10.62, 11.3],
  ['FLUX.1 [schnell] Q4', 'Diffusers, GGUF · 121–136 s; swap once after the import only (7cr)', 9.86, 10.6],
  ['FLUX.2 [klein] 9B', 'Diffusers · 114 s (7cr)', 10.03, 9.8],
  ['FLUX 3 Image Klein, MLX 6 bit', 'MLX · 220 s (7cr)', 9.40, 8.7],
  ['Chroma1 Flash, streamed', 'Diffusers · 320–323 s; never 4 bit any more (7cr)', 7.59, 11.5],
  ['GonzaLomo Chroma, streamed', 'Diffusers · 1908 s (7cr)', 8.01, 11.5],
  ['MOSS-Image 8-step DMD', 'ComfyUI · 208 s (7cr)', 8.69, 9.2],
  ['MOSS-Image', 'ComfyUI · 1955 s, 50 steps (7cr)', 8.42, 9.2],
  ['Inpainting: SD 1.5 Inpainting, 512 px', 'Diffusers · 16 s (7cr)', 3.81, 3.6],
  ['Inpainting: SDXL Inpainting 0.1', 'Diffusers · 82 s (7cr)', 8.87, 9.4],
  ['Inpainting: FLUX.1 Fill Q4', 'Diffusers, GGUF · 712 s (7cr)', 10.05, 10.0],
]

// work done once and kept, and a stop that waited (MEASUREMENTS 7r, 7s, 7t, 7u, 7x, 7y, 7z): before, after, unit
const ONCE = [
  { ref: '7s', what: 'Qwen-Image 2.1, whole picture', sub: '16 GB plan: text encoder quantized to 4 bit, then from the quantized cache', a: 10971, b: 221, unit: 's' },
  { ref: '7s', what: 'Qwen-Image 2.1, memory at most', sub: 'the same two pictures', a: 14.5, b: 11.8, unit: 'GB' },
  { ref: '7t', what: 'Qwen-Image 2.1, prompt from the prompt cache', sub: 'memory at most; the text encoder is not loaded, same picture to the pixel', a: 14.5, b: 12.1, unit: 'GB' },
  { ref: '7t', what: 'Qwen-Image 2.1, a prompt used before, after a restart', sub: 'whole picture: text encoder from its 4 bit copy, then the prompt from the prompt cache', a: 4264, b: 1711, unit: 's' },
  { ref: '7u', what: 'Qwen-Image 2.1, text encoder for a new prompt', sub: 'its 4 bit copy moved to the GPU and the prompt encoded: TinyGemm repacked per layer, then the plain packing', a: 2586, b: 28.9, unit: 's' },
  { ref: '7z', what: 'Qwen-Image 2.1, read from the SSD per picture', sub: 'transformer streamed in 16 bit, then in stages: text encoder alone, then the transformer whole in 8 bit (about as fast)', a: 382, b: 20, unit: 'GB' },
  { ref: '7z', what: 'Qwen-Image 2.1 in stages, memory at most', sub: 'prompt from the prompt cache: streamed (16 bit) against the transformer whole in 8 bit', a: 12.1, b: 9.9, unit: 'GB' },
  { ref: '7au', what: 'Chroma1 Flash in 8 bit, whole against in stages', sub: 'seconds per step, 1024 px, 12 steps: the text encoder resident (memory kept free 4 GB) against loaded per new prompt (8 GB); same picture to the pixel; 16 bit streamed: 35–63 s, 180–200 GB read', a: 52.8, b: 42.6, unit: 's' },
  { ref: '7au', what: 'Chroma1 Flash in 8 bit, memory at most', sub: 'the same two routes', a: 17.4, b: 11.1, unit: 'GB' },
  { ref: '7at', what: 'FLUX.1 [dev] streamed, memory while preparing', sub: '16 GB budget, M2 (float16): loaded whole to check the cache, then built empty from the cache (rest.safetensors)', a: 23.5, b: 11.0, unit: 'GB' },
  { ref: '7at', what: 'FLUX.1 [dev] streamed, preparation', sub: 'the same two runs: the first writes the cache', a: 100.2, b: 8.1, unit: 's' },
  { ref: '7ar', what: 'Chroma1 Flash, cancelled while loading', sub: '16 GB plan, Diffusers: from the cancel to the end of the job; the load now stops between two tensors', a: 61.6, b: 0.8, unit: 's' },
  { ref: '7ap', what: 'FLUX.2 [klein] 9B streamed, held after the picture', sub: '16 GB plan: the two blocks read ahead for a further pass dropped after the last step; read per picture 65.3 → 64.1 GB', a: 9.6, b: 8.6, unit: 'GB' },
  { ref: '7x', what: 'Z-Image Turbo (MLX), a prompt used before', sub: '16 GB plan, 512 px, after another prompt: the model loaded again, then its encodings from the prompt cache', a: 98.7, b: 64.4, unit: 's' },
  { ref: '7y', what: 'Engines without a job', sub: 'Z-Image Turbo (MLX) loaded: memory held after the picture, then freed after the idle time', a: 7.5, b: 1.1, unit: 'GB' },
  { ref: '7bm', what: 'FLUX.1 [schnell] 8 bit GGUF, whole picture', sub: 'Mac mini M4 16 GB, 1024 px, 4 steps: 16 bit streamed from the SSD (the app today, 7bj) against a 4 bit copy written once and held in memory (probe)', a: 248, b: 112, unit: 's' },
  { ref: '7bm', what: 'FLUX.1 [schnell] 8 bit GGUF, read per picture', sub: 'the same two routes', a: 98, b: 6.7, unit: 'GB' },
  { ref: '7bp', what: 'FLUX.1 [schnell] 8 bit GGUF, unpacking into the stream cache', sub: 'Mac mini M4 16 GB, memory at most: the GGUF file read whole into memory, then memory-mapped; the bfloat16 check timed once and kept, so the cache is not unpacked again', a: 14.2, b: 4.9, unit: 'GB' },
  { ref: '7ca', what: 'ObjectClear (Remove, With shadows), GPU memory at most', sub: 'Mac mini M4 16 GB, 11 pictures: the whole pipeline at once, then the fixed prompt kept as embeddings and the parts read in turn; the results the same to the pixel', a: 10.24, b: 8.38, unit: 'GB' },
  { ref: '7cc', what: 'ObjectClear, picture changed outside the painted mask', sub: '11 photos, mean: beyond the mask only where its fill is lighter (a removed shadow), never on another face', a: 14.3, b: 6.5, unit: '%' },
  { ref: '7cc', what: 'ObjectClear, the same on architecture', sub: '28 pictures of buildings and streets, mean', a: 11.7, b: 6.0, unit: '%' },
  { ref: '7cd', what: 'ObjectClear, a person beside the removed one', sub: 'picture changed beyond twice the mask growth: people found by Apple Vision protected', a: 0.36, b: 0.11, unit: '%' },
  { ref: '7cj', what: 'ObjectClear, an unpainted person beside the object', sub: 'Mac mini M4 16 GB: her area changed with the soft edge (0.9.0) against without it; not taken: a hard seam and a light patch remain', a: 63.6, b: 18.4, unit: '%' },
  { ref: '7ck', what: 'SDXL, prompt K/V once per picture', sub: 'Mac mini M4 16 GB, Juggernaut XL v7, 20 steps: bit-equal but only 0.9 % faster, under the 5 % asked; not built in', a: 76.77, b: 76.06, unit: 's' },
  { ref: '7cl', what: 'SeedVR2-3B, upscale to 2048 px, memory at most', sub: "Mac mini M4 16 GB, 8 bit: plain against mflux's low-ram saver, bit-equal, about 7 % more time", a: 15.52, b: 11.29, unit: 'GB' },
  { ref: '7cn', what: 'LoRA training, FLUX.2 [klein] 4B, memory at most', sub: "Mac mini M4 16 GB, 4 bit base: MLX's buffer cache bounded to 2 GB, the same 15 s per step, no swap added", a: 11.49, b: 8.37, unit: 'GB' },
  { ref: '7cp', what: 'LTX-2.3, 2 s video with sound, memory at most', sub: "Mac mini M4 16 GB: ltx-2-mlx as it is against the app's path (Gemma freed after encoding, transformer streamed)", a: 14.36, b: 8.0, unit: 'GB' },
  { ref: '7cr', what: 'SDXL single files, swap added while loading', sub: 'Mac mini M4 16 GB, the mean of the series: the file as it is against turned into a Diffusers folder once; time, memory and pictures the same', a: 2.06, b: 1.53, unit: 'GB' },
  { ref: '7cr', what: 'SD 3.5 Large, swap added (second load)', sub: 'Mac mini M4 16 GB: transformer 8 bit in memory against streamed in 16 bit (574–601 s against 594–595 s per picture)', a: 4.98, b: 1.03, unit: 'GB' },
  { ref: '7cr', what: 'Chroma1 Flash, per picture', sub: 'Mac mini M4 16 GB, pictures 2–5: transformer quantized to 4 bit at the load (coarse coloured noise) against streamed in 16 bit (clean)', a: 344, b: 323, unit: 's' },
  { ref: '7cr', what: 'MoP Mix fustercluck (DMD), per picture', sub: "Mac mini M4 16 GB: VulKara's 30 steps and CFG 6 against the maker's LCM and 11 steps, which also look right", a: 120, b: 26, unit: 's' },
  { ref: '7r', what: 'Stop while SSD streaming is prepared', sub: 'Chroma1 Flash, stopped at 21 %: seconds until the job ended', a: 84.9, b: 0, unit: 's' },
]

// attention alone on MPS, ComfyUI's functions, 5 runs (MEASUREMENTS 7o): [case, sub-quadratic ms, PyTorch ms, note]
const ATTENTION = [
  ['SD 1.5 at 512 px', '2 × 8 heads × 40, 4096 tokens', 108, 32, 'padded to 64'],
  ['SD 1.5 at 1024 px', '2 × 8 × 40, 16384', 2337, 494, 'padded to 64'],
  ['SDXL at 1024 px', '2 × 10 × 64, 4096', 118, 39, ''],
  ['SDXL at 2048 px', '2 × 10 × 64, 16384', 2396, 624, ''],
  ['FLUX at 1024 px', '1 × 24 × 128, 4608', 239, 122, ''],
  ['AuraFlow at 1024 px', '2 × 12 × 256, 4352', 283, 344, 'slower: head size 256'],
]

// the same model on ComfyUI and on MLX, 1024 px on the M2 (MEASUREMENTS 7ag, 7ai, 7aj, 7ak, 7al, 7am, 7an): [label, s/step, engine GB]
const RUNTIMES = [
  ['MOSS-Image, ComfyUI (int8, float16)', 47.7, 9.9],
  ['MOSS-Image, MLX (8 bit)', 53.5, 14.6],
  ['MOSS-Image, MLX (4 bit)', 54.2, 8.2],
  ['Fibo 2.0 edit, ComfyUI (int8, float16)', 74.9, 14.8],
  ['Fibo 2.0 edit, MLX (8 bit)', 96.4, 11.1],
  ['Fibo 2.0 edit of two pictures, ComfyUI', 125.7, 16.2],
  ['Fibo 2.0 edit of two pictures, MLX', 166.2, 11.6],
  ['Fibo 2.0 edit, 4 pictures, ComfyUI', 284.4, 19.2],
  ['Fibo 2.0 edit, 4 pictures, MLX', 337.2, 13.0],
  ['Fibo 2.0 Dev text to image, ComfyUI (guidance 5)', 72.0, 13.4],
  ['Fibo 2.0 Dev edit, ComfyUI (guidance 5)', 147.3, 15.0],
]

// the denoiser quantized with Quanto or written once as GGUF, Mac mini M4 16 GB, 1024 px (MEASUREMENTS 7bk):
// [label, s/step, peak GB, dB to 16 bit, load s]
const QUANT = [
  ['FLUX.2 [klein] 4B, Quanto 8 bit', 11.2, 13.9, 29.8, 26.1],
  ['FLUX.2 [klein] 4B, GGUF Q8_0', 11.4, 13.5, 36.2, 7.4],
  ['FLUX.2 [klein] 4B, Quanto 4 bit', 12.0, 10.4, 20.1, 24.9],
  ['FLUX.2 [klein] 4B, GGUF Q4_0', 12.5, 9.6, 22.0, 3.7],
  ['Z-Image Turbo, Quanto 8 bit', 19.3, 13.7, 31.8, 89.9],
  ['Z-Image Turbo, GGUF Q8_0', 19.2, 12.5, 25.3, 13.2],
  ['Z-Image Turbo, Quanto 4 bit', 20.3, 11.4, 22.9, 91.4],
  ['Z-Image Turbo, GGUF Q4_0', 21.0, 10.2, 21.5, 6.7],
]

// picture to prompt, Mac mini M4 16 GB, 16 bit, three pictures (MEASUREMENTS 7bn): [model, s per picture, peak GB]
const CAPTION = [
  ['Florence-2 base (MIT, 0.46 GB)', 3.7, 2.2],
  ['Florence-2 large (MIT, 1.55 GB)', 3.1, 4.2],
  ['Qwen3-VL 2B (Apache-2.0, 4.26 GB)', 9.4, 7.7],
]

// the tools of 0.9.0 on the Mac mini M4 16 GB: [label, sub, s per picture, GB at most, ref]
const TOOLS = [
  ['Remove, LaMa (Fast)', '28 pictures, CPU', 1.5, 1.2, '7cb'],
  ['Remove, RORem (Thorough)', '28 pictures, 512 px, 20 steps', 26.9, 10.4, '7cb'],
  ['Remove, ObjectClear (With shadows)', '28 pictures', 32.0, 8.6, '7cb'],
  ['Remove, Auto: ObjectClear kept the object, filled again', 'RORem after ObjectClear, 16 % mask', 66, 8.8, '7ci'],
  ['Upscale ×4 to 2048 px, Real-ESRGAN x4plus', '512 px tile', 3.5, 4.5, '7ce'],
  ['Upscale ×4 to 2048 px, SwinIR-M (Enhance)', '512 px tile', 11.2, 7.2, '7ce'],
  ['Upscale ×4 to 2048 px, 4xBHI_dat2_real (Natural)', '384 px tile', 32.0, 6.2, '7ce'],
  ['Picture to prompt, Qwen3-VL 2B, 16 bit', 'up to 300 tokens', 11.7, 5.3, '7br'],
  ['Picture to prompt, Qwen3-VL 2B, 8 bit (not taken)', 'optimum-quanto int8', 63.7, 5.58, '7br'],
  ['Text to image + Refine faces, SD 1.5, 4 faces', '23 s without', 70.8, 4.9, '7cf'],
  ['Text to image + Refine faces, SDXL, 3 faces', '137 s without', 340.8, 10.2, '7cf'],
  ['AI Canvas Extend, klein 4B, prefill and inpaint (before)', 'smeared bars stayed in 4 of 10', 126, 9.5, '7cg'],
  ['AI Canvas Extend, klein 4B + outpaint LoRA (0.9.0)', 'all 10 without seams', 126, 10.2, '7cg'],
  ['AI Canvas Extend, Juggernaut XL v7', '', 145, 10.2, '7cg'],
  ['AI Canvas Extend, klein 9B, reference as it is', 'bars stayed in 7 of 10', 259, 11.7, '7ch'],
  ['AI Canvas Extend, klein 9B, reference blanked under the mask (0.9.0)', '', 214, 11.9, '7ch'],
  ['Upscale ×4 to 1024 px, SeedVR2-3B (Detailed)', '8 bit, low-ram saver, 36–38 s', 38.1, 11.24, '7cl'],
  ['Upscale ×4 to 2048 px, SeedVR2-3B (Detailed)', '8 bit, low-ram saver; 132 s in the app', 127.0, 11.29, '7cl'],
  ['Creative upscale, SDXL tiles + Tile ControlNet (not built)', '9 tiles of 1024 px, strength 0.45', 574, 11.2, '7co'],
  ['Remove background, Apple Vision (fast)', '15 pictures, median', 0.15, 0.06, '7cm'],
  ['Remove background, BiRefNet lite (Standard)', 'ONNX fp16 on the CPU', 5.67, 9.94, '7cm'],
  ['Video, LTX-2.3, 2 s with sound, 896 × 512', 'MLX in the app, 6 runs 305–333 s', 333, 9.1, '7cp'],
  ['Video, LTX-2.3, 5 s with sound, 896 × 512', 'MLX in the app', 581, 9.6, '7cp'],
  ['Video, LTX-2.3, 5 s with sound, 1280 × 704', 'MLX in the app, the example clip (seed 7)', 1141, 11.6, '7cp'],
]

// the fused kernel by head size, 2 × 8 heads, 4096 tokens (MEASUREMENTS 7n): [label, ms, extra GB]
const HEADS = [
  ['head size 64 (fused)', 31, 0],
  ['head size 40 (not fused)', 193, 3.0],
  ['head size 40 padded to 64', 31, 0.03],
]

// seams between the VAE tiles of Qwen-Image, one latent decoded in tiles against whole (MEASUREMENTS 7v):
// [tiles, when, strongest column 0–255, mean, GB, s]
const SEAMS = [
  ['256 px, 64 px overlap', 'before', 4.4, 1.19, 1.1, 20],
  ['256 px, 128 px overlap, new blend', '16 GB plans', 2.0, 0.79, 1.15, 40],
  ['512 px, 128 px overlap, new blend', 'where the plan has room', 0.96, 0.42, 3.3, 18],
]

// a checkpoint loaded cold from the USB SSD and from the internal SSD (MEASUREMENTS 7ao): [label, order of reading, USB s, internal s]
const LOADS = [
  ['JuggernautXL, 6.46 GB', 'file order', 17.6, 9.9],
  ['RedCraft Krea 2, 12.24 GB', 'file order', 32.1, 22.0],
  ['mopMix, 6.46 GB', 'random order', 12.9, 9.7],
]

// Wan 2.2 I2V 14B, ComfyUI LOW_VRAM, 832 × 480, 4 steps, one clip per length (MEASUREMENTS 7ay): [seconds, frames, s/step, whole s, GB at most, GB read]
const VIDEO = [
  [1, 13, 140.3, 486, 7.3, 27],
  [2, 29, 293.9, 959, 8.3, 32],
  [3, 45, 1071.2, 3134, 8.9, 49],
  [5, 77, 2155.0, 6601, 10.0, 58],
]

// the memory note: NetaYume v4 on ComfyUI, 1024 px, 3 steps, memory wired so that it is short (MEASUREMENTS 7az): [wired GB, short GB, s/step, whole s, swap read GB]
const SHORT = [
  [0, 5.7, 29.1, 135, 0.1],
  [7.5, 9.6, 29.3, 137, 1.4],
  [12, 11.1, 412.0, 1221, 244.9],
]

// the Intel-Mac build: SD 1.5 on the CPU, MacBook Pro 2017 (Core i5-7360U, 8 GB), 512 px, 20 steps (MEASUREMENTS 7cs):
// [run, plan, s/step, s per picture, swap GB after or null]
const INTEL = [
  ['Plain diffusers script, float32', 'in memory', 23.4, 467, 3.9],
  ['App, 4 GB reserve (as on Apple chips)', 'streamed from the SSD', 39.6, 856, null],
  ['App, reserve set to 1 GB', 'in memory', 15.1, 426, 3.4],
  ['App, CPU reserve of 1 GB (default)', 'in memory', 17.3, 494, 3.2],
]

// a FLUX.1 [dev] fine-tune (GGUF Q8_0) beside a running virtual machine, M2 24 GB, 1024 px, 2 steps (MEASUREMENTS 7ct):
// [run, s/step, s for 2 steps, GB read, GB at most, GB back from the swap]
const VM = [
  ['Virtual machine running', 81.6, 478, 49.2, 18.7, 59],
  ['Virtual machine quit', 47.4, 189, 24.3, 16.1, 18],
]

// removing an object, Mac mini M4 16 GB, the eleven cases of 7bz (MEASUREMENTS 7cu):
// [way, note, cases, removed, s per picture (from, to), GB at most]
const REMOVE = [
  ['LaMa', 'Inpainting → Remove', 11, 11, 1.9, 9.5, 7.9],
  ['RORem', 'Inpainting → Remove', 11, 11, 26.4, 32.8, 10.0],
  ['FLUX.2 [klein] 4B + fal remove LoRA', '4 steps (distilled)', 11, 0, 77.7, 119.0, 11.9],
  ['FLUX.2 [klein] Base 4B + fal remove LoRA', '50 steps, guidance 4', 3, 3, 1658, 2585, 10.0],
  ['FLUX.2 [klein] Base 4B + fal remove LoRA', '20 steps, guidance 4', 3, 2, 664, 1037, 10.0],
]

// faces, Mac mini M4 16 GB, six AI portraits made old, Restore's face step (MEASUREMENTS 7cv):
// [model, strength, mean face PSNR, mean face SSIM, cases closest to the truth, s per face]
const FACES = [
  ['CodeFormer', 0.6, 27.17, 0.707, 5, 0.37],
  ['RestoreFormer++', 0.6, 26.77, 0.698, 1, 0.35],
  ['CodeFormer', 1.0, 26.24, 0.681, 5, 0.37],
  ['RestoreFormer++', 1.0, 25.50, 0.658, 1, 0.35],
]

// upscalers on five JPEG photos, 512 px to 2048 px, Mac mini M4 16 GB (MEASUREMENTS 7cw):
// [model, licence, s per 512² tile, GB Metal, s per photo (from, to), seen]
const UPSCALE = [
  ['Real-ESRGAN x4plus', 'BSD-3-Clause, in VulKara', 3.70, 4.45, 3.7, 3.7, 'smooth'],
  ['4x-UltraSharp', 'CC BY-NC-SA 4.0', 3.55, 4.46, 3.5, 3.5, 'sharp, waxy faces on JPEG'],
  ['4xBHI_dat2_real', 'in VulKara', 15.22, 11.45, 32.0, 34.8, 'the most natural'],
  ['4xNomos2_hq_dat2', 'CC BY 4.0', 14.56, 11.45, 32.0, 32.2, 'stripes on JPEG, clean on PNG'],
]

// Depth Anything V2 for depth control pictures, Mac mini M4 16 GB (MEASUREMENTS 7cx):
// [model, licence, s to load, s per picture (from, to), GB Metal]
const DEPTH = [
  ['Small', 'Apache-2.0, the default', 0.5, 0.06, 0.23, 1.29],
  ['Base', 'CC BY-NC 4.0, since 0.11.1', 0.8, 0.16, 0.22, 1.50],
  ['Large', 'CC BY-NC 4.0, not offered', 2.1, 0.50, 0.67, 3.33],
]

// Scans page, Mac mini M4 16 GB (MEASUREMENTS 7cz): [scan, size, photos, s to find, s to cut out, GB peak]
const SCANS = [
  ['A4 300 dpi, 8 bit', '2480 × 3508', 3, 0.14, 0.18, 0.22],
  ['A4 600 dpi, 16 bit', '4960 × 7016', 2, 0.94, 1.32, 0.77],
]

// Upright on a Mac mini M4 16 GB (MEASUREMENTS 7db): [photo, size, result, s]
const UPRIGHT = [
  ['Church, slight lean', '1600 × 1065', 'straightened', 0.13],
  ['Timber façade, strong lean', '1920 × 2880', 'straightened, capped at 25°', 0.85],
  ['Glass façade straight up', '1920 × 1080', 'left as it is', 0.12],
]

// LTX-2.3 with sound on a Mac mini M4 16 GB (MEASUREMENTS 7cy): [case, size, frames, s, GB peak, swap]
const LTX = [
  ['5 s, 30 fps', '768 × 512', 153, 571, 9.10, 'flat'],
  ['10 s, 24 fps', '768 × 512', 241, 933, 9.10, 'flat'],
  ['20 s, 24 fps', '768 × 512', 481, 2079, 9.11, 'flat'],
  ['5 s, 720p, 24 fps', '1280 × 704', 121, 1091, 10.95, 'flat'],
  ['5 s, 1080p, 24 fps', '1920 × 1088', 121, 3362, 15.96, '+1.5 GB'],
]

// the site's Content-Security-Policy allows no inline styles: every position becomes a class in charts.css
let RULES = []
const at = (css) => { RULES.push(css); return 'p' + (RULES.length - 1) }

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const fmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toString()
const pct = (v, max) => (Math.max(0, Math.min(1, v / max)) * 100).toFixed(2)

/** A clean axis maximum and its ticks. */
function axis(max, count = 4) {
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)
  const top = Math.ceil(max / step) * step
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => +(i * step).toFixed(6)) }
}

const legend = (a, b) => `<p class="legend"><span><i class="k a"></i>${a}</span><span><i class="k b"></i>${b}</span></p>`
const ticksRow = (ax, unit, label = 'dot-label') => `
        <div class="bx-row bx-axis" aria-hidden="true"><span class="${label}"></span><span class="bx-track">${ax.ticks.map((t) => `<span class="tick ${at(`left:${pct(t, ax.top)}%`)}">${t}${unit}</span>`).join('')}</span><span></span></div>`
const grid = (ax) => ax.ticks.map((t) => `<span class="grid ${at(`left:${pct(t, ax.top)}%`)}"></span>`).join('')

/** A dumbbell row: two values on one axis, a line between them; the tooltip carries both. */
function dumbbell({ label, sub, a, b, ax, tip, value }) {
  const [lo, hi] = a < b ? [a, b] : [b, a]
  return `
        <div class="bx-row" data-tip="${esc(tip)}" tabindex="0">
          <span class="dot-label">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>
          <span class="bx-track">${grid(ax)}<span class="bar-link ${at(`left:${pct(lo, ax.top)}%;width:${(pct(hi, ax.top) - pct(lo, ax.top)).toFixed(2)}%`)}"></span><span class="bd a ${at(`left:${pct(a, ax.top)}%`)}"></span><span class="bd b ${at(`left:${pct(b, ax.top)}%`)}"></span></span>
          <span class="bx-value">${value}</span>
        </div>`
}

/** Two thin bars, before and after, scaled to the larger one (the tiles' microspark). */
function spark(a, b) {
  const max = Math.max(a, b)
  const w = (v) => (4 + (v / max) * 96).toFixed(1)
  return `<svg class="spark" viewBox="0 0 104 22" aria-hidden="true" focusable="false"><rect class="a" x="0" y="2" height="7" rx="3.5" width="${w(a)}"/><rect class="b" x="0" y="13" height="7" rx="3.5" width="${w(b)}"/></svg>`
}

const table = (head, rows) => `
      <details class="bx-table"><summary>Table</summary>
        <table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>
${rows.map((r) => `          <tr>${r.map((c, i) => `<td${i ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('\n')}
        </tbody></table>
      </details>`

function tiles() {
  const pick = (model) => CHANGES.find((c) => c.model.startsWith(model))
  const items = [
    [pick('SD 1.5 (epiCPhotoGasm), 512'), 'step', '× faster', 'SD 1.5 at 512 px', 's per step'],
    [pick('SDXL (JuggernautXL), 2048'), 'step', '× faster', 'SDXL at 2048 px', 's per step'],
    [pick('SD 1.5 (epiCPhotoGasm), 512'), 'gb', '% less memory', 'SD 1.5 at 512 px', 'GB'],
    [pick('Wan 2.2'), 'step', '% less per step', 'Wan 2.2 video', 's per step'],
  ]
  return items.map(([c, k, unit, label, u]) => {
    const [a, b] = c[k]
    const big = unit.startsWith('×') ? fmt(a / b, 1) : Math.round((1 - b / a) * 100)
    return `
      <div class="tile" data-tip="${esc(`${label}: ${fmt(a, 2)} → ${fmt(b, 2)} ${u} (${c.runtime})`)}" tabindex="0">
        <p class="big">${big}<span>${unit}</span></p>
        <p class="what">${esc(label)}</p>
        ${spark(a, b)}
        <p class="vals"><span>${fmt(a, 2)}</span> → <span>${fmt(b, 2)}</span> ${u}</p>
      </div>`
  }).join('')
}

function speedChart() {
  // seconds per step as a share of before: one axis for models from 0.7 to 200 s
  const ax = { top: 110, ticks: [0, 25, 50, 75, 100] }
  const rows = CHANGES.map((c) => {
    const [a, b] = c.step
    const r = c.range
    const v = `${r ? r[0] : fmt(a, 2)} → ${r ? r[1] : fmt(b, 2)} s`
    return dumbbell({ label: c.model, sub: c.runtime, a: 100, b: (b / a) * 100, ax, value: v,
      tip: `${c.model} (${c.runtime}): ${v} per step, ${Math.round((b / a) * 100)} % of before. ${cap(c.why)}. MEASUREMENTS ${c.ref}` })
  }).join('')
  return `
    <section class="chart" id="speed">
      <h2>Time per step, before and after</h2>
      <p class="sub">Seconds per step as a share of before (before = 100 %), so models from under a second to minutes share one axis. The seconds are on the right.</p>
      ${legend('before', 'after')}
      <div class="bx">${ticksRow(ax, ' %')}${rows}
      </div>${table(['Model', 'Runtime', 'Before s/step', 'After s/step', 'After / before', 'Why'], CHANGES.map((c) => [esc(c.model), esc(c.runtime), c.range?.[0] ?? fmt(c.step[0], 2), c.range?.[1] ?? fmt(c.step[1], 2), Math.round((c.step[1] / c.step[0]) * 100) + ' %', esc(c.why)]))}
    </section>`
}

function memoryChart() {
  const measured = CHANGES.filter((c) => c.gb)
  const ax = axis(Math.max(...measured.flatMap((c) => c.gb)), 4)
  const rows = measured.map((c) => {
    const [a, b] = c.gb
    const r = c.range
    const v = `${r ? r[2] : fmt(a)} → ${r ? r[3] : fmt(b)} GB`
    return dumbbell({ label: c.model, sub: c.runtime, a, b, ax, value: v, tip: `${c.model} (${c.runtime}): engine at most ${v}. ${cap(c.why)}. MEASUREMENTS ${c.ref}` })
  }).join('')
  return `
    <section class="chart" id="memory">
      <h2>Memory at most, before and after</h2>
      <p class="sub">The engine's peak footprint during the picture (macOS, with what the GPU holds), in GB.</p>
      ${legend('before', 'after')}
      <div class="bx">${ticksRow(ax, '')}${rows}
      </div>${table(['Model', 'Runtime', 'Before GB', 'After GB'], measured.map((c) => [esc(c.model), esc(c.runtime), c.range?.[2] ?? fmt(c.gb[0]), c.range?.[3] ?? fmt(c.gb[1])]))}
    </section>`
}

function planChart(id, title, sub, data, ref) {
  const ax = axis(Math.max(...data.flatMap((p) => [p[2], p[3]])), 4)
  const rows = data.map(([model, rt, used, plan]) => {
    const d = used - plan
    const v = fmt(Math.abs(d)) === '0' ? '±0 GB' : `${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))} GB`
    return dumbbell({ label: model, sub: rt, a: plan, b: used, ax, value: v, tip: `${model} (${rt}): planned ${fmt(plan)} GB, used ${fmt(used)} GB (${v}). MEASUREMENTS ${ref}` })
  }).join('')
  return `
    <section class="chart" id="${id}">
      <h2>${title}</h2>
      <p class="sub">${sub}</p>
      ${legend('planned', 'measured')}
      <div class="bx">${ticksRow(ax, '')}${rows}
      </div>${table(['Model', 'Runtime', 'Planned GB', 'Measured GB', 'Difference'], data.map(([m, rt, u, p]) => [esc(m), esc(rt), fmt(p), fmt(u), (u - p >= 0 ? '+' : '−') + fmt(Math.abs(u - p))]))}
    </section>`
}

function onceTable() {
  const rows = ONCE.map((o) => {
    const f = (v) => fmt(v, v < 1 ? 2 : 1)
    const max = Math.max(o.a, o.b)
    const bar = (v, cls) => `<span class="mbar ${cls} ${at(`width:${pct(v, max)}%`)}"></span>`
    const less = o.a ? Math.round((1 - o.b / o.a) * 100) : 0
    return `
          <tr data-tip="${esc(`${o.what}: ${f(o.a)} → ${f(o.b)} ${o.unit}. MEASUREMENTS ${o.ref}`)}" tabindex="0">
            <td>${esc(o.what)}<small>${esc(o.sub)}</small></td>
            <td class="bars">${bar(o.a, 'a')}${bar(o.b, 'b')}</td>
            <td class="num">${f(o.a)} ${o.unit}</td><td class="num">${f(o.b)} ${o.unit}</td>
            <td class="num">−${less} %</td>
          </tr>`
  }).join('')
  return `
    <section class="chart" id="once">
      <h2>Done once, then kept</h2>
      <p class="sub">What a cache or a fix saves on a 16 GB plan (memory kept free 12 GB on the 24 GB Mac). Each row's bars share its own scale. Also measured: an FP8 model on a Mac short of memory stopped at its first step (MPS cannot compute FP8); it now runs in 16 bit (Anima-Turbo, 4.9 GB, MEASUREMENTS 7q). Not built in: MLX's wired limit (68 % of the RAM or its recommended working set) was not faster in all three MLX models tried (MEASUREMENTS 7aa).</p>
      ${legend('before', 'after')}
      <table class="micro">
        <thead><tr><th>Case</th><th>per row</th><th class="num">before</th><th class="num">after</th><th class="num">less</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function attentionTable() {
  const rows = ATTENTION.map(([name, shape, sub, sdpa, note]) => {
    const max = Math.max(sub, sdpa)
    const bar = (v, cls) => `<span class="mbar ${cls} ${at(`width:${pct(v, max)}%`)}"></span>`
    const ratio = sub / sdpa
    return `
          <tr data-tip="${esc(`${name}: sub-quadratic ${sub} ms, PyTorch ${sdpa} ms${note ? ' (' + note + ')' : ''}`)}" tabindex="0">
            <td>${esc(name)}<small>${esc(shape)}</small></td>
            <td class="bars">${bar(sub, 'a')}${bar(sdpa, 'b')}</td>
            <td class="num">${sub} ms</td><td class="num">${sdpa} ms</td>
            <td class="num ${ratio < 1 ? 'worse' : ''}">${ratio >= 1 ? fmt(ratio, 1) + '×' : '−' + Math.round((1 - ratio) * 100) + ' %'}</td>
          </tr>`
  }).join('')
  return `
    <section class="chart" id="attention">
      <h2>Attention alone: ComfyUI's two functions</h2>
      <p class="sub">One attention call per case on the GPU (MPS), 5 runs. Each row's bars share its own scale. Sub-quadratic was ComfyUI's choice on the Mac; PyTorch's fused attention is used now.</p>
      ${legend('sub-quadratic', 'PyTorch (SDPA)')}
      <table class="micro">
        <thead><tr><th>Case</th><th>per row</th><th class="num">sub-quad.</th><th class="num">PyTorch</th><th class="num">faster</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function headsChart() {
  const ax = axis(Math.max(...HEADS.map((h) => h[1])), 4)
  const rows = HEADS.map(([label, ms, gb]) => `
        <div class="bx-row" data-tip="${esc(`${label}: ${ms} ms, ${gb} GB extra`)}" tabindex="0">
          <span class="dot-label">${esc(label)}</span>
          <span class="bx-track">${grid(ax)}<span class="hbar ${at(`width:${pct(ms, ax.top)}%`)}"></span></span>
          <span class="bx-value">${ms} ms · +${gb} GB</span>
        </div>`).join('')
  return `
    <section class="chart" id="heads">
      <h2>Why SD 1.5 was slow: head sizes on MPS</h2>
      <p class="sub">PyTorch's attention on Apple GPUs runs fused only for some head sizes; for the others it holds the whole attention matrix (extra GB). SD 1.5 has heads of 40. Padded with zeros to 64 it gives the same result.</p>
      <div class="bx">${ticksRow(ax, ' ms')}${rows}
      </div>${table(['Case', 'ms', 'extra GB'], HEADS.map(([l, ms, gb]) => [esc(l), ms, gb]))}
    </section>`
}

function runtimesChart() {
  const ax = axis(Math.max(...RUNTIMES.map((r) => r[1])), 4)
  const rows = RUNTIMES.map(([label, step, gb]) => `
        <div class="bx-row" data-tip="${esc(`${label}: ${fmt(step)} s per step, ${fmt(gb)} GB at most. MEASUREMENTS 7ak`)}" tabindex="0">
          <span class="dot-label">${esc(label)}</span>
          <span class="bx-track">${grid(ax)}<span class="hbar ${at(`width:${pct(step, ax.top)}%`)}"></span></span>
          <span class="bx-value">${fmt(step)} s · ${fmt(gb)} GB</span>
        </div>`).join('')
  return `
    <section class="chart" id="runtimes">
      <h2>One model, two runtimes</h2>
      <p class="sub">MOSS-Image and Fibo 2.0 on ComfyUI and on MLX (mflux 0.24), 1024 px on an M2 with 24 GB. ComfyUI is quicker per step on the M2; MLX holds less where its text encoder is dropped first, so Fibo 2.0 runs on 16 GB Macs with it. Fibo 2.0 Dev (ComfyUI only) computes two passes per step for its guidance.</p>
      <div class="bx">${ticksRow(ax, ' s')}${rows}
      </div>${table(['Model and runtime', 's/step', 'Engine GB'], RUNTIMES.map(([l, step, gb]) => [esc(l), fmt(step), fmt(gb)]))}
    </section>`
}

function quantChart() {
  const ax = axis(Math.max(...QUANT.map((r) => r[2])), 4)
  const rows = QUANT.map(([label, step, gb, db, load]) => `
        <div class="bx-row" data-tip="${esc(`${label}: ${fmt(gb)} GB at most, ${fmt(step)} s per step, ${fmt(db)} dB to 16 bit, loaded in ${fmt(load)} s. MEASUREMENTS 7bk`)}" tabindex="0">
          <span class="dot-label">${esc(label)}</span>
          <span class="bx-track">${grid(ax)}<span class="hbar ${at(`width:${pct(gb, ax.top)}%`)}"></span></span>
          <span class="bx-value">${fmt(gb)} GB · ${fmt(step)} s · ${fmt(db)} dB</span>
        </div>`).join('')
  return `
    <section class="chart" id="quant">
      <h2>Quanto or GGUF for the denoiser</h2>
      <p class="sub">Diffusers will drop its Quanto backend with version 1.0; GGUF, written once, is the candidate without a new package. Mac mini M4 with 16 GB, 1024 px, everything held on the GPU (the peaks compare only with each other). The bar is the memory at most; dB is how close the picture is to 16 bit (Z-Image's 16 bit picture from the M2: on 16 GB it swapped). GGUF takes 0.4–1.3 GB less and loads in seconds, is as fast at 8 bit and 3–4 % slower at 4 bit; its pictures are closer for klein, further for Z-Image.</p>
      <div class="bx">${ticksRow(ax, ' GB')}${rows}
      </div>${table(['Model and quantization', 's/step', 'GB at most', 'dB to 16 bit', 'load s'], QUANT.map(([l, step, gb, db, load]) => [esc(l), fmt(step), fmt(gb), fmt(db), fmt(load)]))}
    </section>`
}

function captionChart() {
  const ax = axis(Math.max(...CAPTION.map((r) => r[2])), 4)
  const rows = CAPTION.map(([label, sec, gb]) => `
        <div class="bx-row" data-tip="${esc(`${label}: ${fmt(gb)} GB at most, up to ${fmt(sec)} s per picture. MEASUREMENTS 7bn`)}" tabindex="0">
          <span class="dot-label">${esc(label)}</span>
          <span class="bx-track">${grid(ax)}<span class="hbar ${at(`width:${pct(gb, ax.top)}%`)}"></span></span>
          <span class="bx-value">${fmt(gb)} GB · ${fmt(sec)} s</span>
        </div>`).join('')
  return `
    <section class="chart" id="caption">
      <h2>Picture to prompt</h2>
      <p class="sub">Candidates for a prompt from a picture, Mac mini M4 with 16 GB, 16 bit, the longest of three pictures. The bar is the memory at most. Both Florence-2 sizes saw a third woman between two and put a pattern on the wrong clothes; Qwen3-VL 2B got the people and clothes right and wrote prompt-like text with light, colours and camera.</p>
      <div class="bx">${ticksRow(ax, ' GB')}${rows}
      </div>${table(['Model', 's per picture', 'GB at most'], CAPTION.map(([l, sec, gb]) => [esc(l), fmt(sec), fmt(gb)]))}
    </section>`
}

function toolsChart() {
  const fmt2 = (v) => fmt(v, v < 1 ? 2 : 1)
  const ax = axis(Math.max(...TOOLS.map((r) => r[2])), 4)
  const rows = TOOLS.map(([label, sub, sec, gb, ref]) => `
        <div class="bx-row" data-tip="${esc(`${label}: up to ${fmt2(sec)} s per picture, ${fmt2(gb)} GB at most. MEASUREMENTS ${ref}`)}" tabindex="0">
          <span class="dot-label">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>
          <span class="bx-track">${grid(ax)}<span class="hbar ${at(`width:${pct(sec, ax.top)}%`)}"></span></span>
          <span class="bx-value">${fmt2(sec)} s · ${fmt2(gb)} GB</span>
        </div>`).join('')
  return `
    <section class="chart" id="tools">
      <h2>Remove, upscale, refine faces, extend, cut out, video: on a 16 GB Mac</h2>
      <p class="sub">The tools of 0.9.0, and from SeedVR2 on those of 0.10.0, on a Mac mini M4 with 16 GB, through the app's engine, one job per picture (the mean or the slowest picture). The bar is the time per picture, the memory is the job's peak. ObjectClear removed shadows with the object where LaMa and RORem left a dark patch, and invented things in about 6 of 28 architecture pictures; DAT2 kept the most natural texture. klein Base 4B with the LoRA (50 steps) was as good as the distilled one but took 42–43 minutes per picture.</p>
      <div class="bx">${ticksRow(ax, ' s')}${rows}
      </div>${table(['Tool', 's per picture', 'GB at most', 'MEASUREMENTS'], TOOLS.map(([l, sub, sec, gb, ref]) => [esc(l + (sub ? ` (${sub})` : '')), fmt2(sec), fmt2(gb), ref]))}
    </section>`
}

function seamsChart() {
  const ax = axis(Math.max(...SEAMS.map((r) => r[2])), 4)
  const rows = SEAMS.map(([tiles, when, col, mean, gb, sec]) => `
        <div class="bx-row" data-tip="${esc(`${tiles} (${when}): strongest column ${fmt(col, 2)}, mean ${fmt(mean, 2)}, ${fmt(gb)} GB, ${sec} s. MEASUREMENTS 7v`)}" tabindex="0">
          <span class="dot-label">${esc(tiles)}<small>${esc(when)}</small></span>
          <span class="bx-track">${grid(ax)}<span class="hbar ${at(`width:${pct(col, ax.top)}%`)}"></span></span>
          <span class="bx-value">${fmt(col, 2)} · ${fmt(gb)} GB</span>
        </div>`).join('')
  return `
    <section class="chart" id="seams">
      <h2>Seams between VAE tiles (Qwen-Image)</h2>
      <p class="sub">Qwen-Image's VAE decodes 1024 px in tiles; where they meet, plain areas showed faint streaks. The bar is the strongest column's difference to decoding whole (0–255); decoding whole needs 13.2 GB. In the real 16 GB run: 0.3 GB and 33 s more per picture, the streaks gone. Decoding is not the peak there (MEASUREMENTS 7w): sampled 9.7 GB at its start, then 7.6 GB, against up to 11.6 GB in the steps.</p>
      <div class="bx">${ticksRow(ax, '')}${rows}
      </div>${table(['Tiles', 'Used', 'Strongest column', 'Mean', 'GB', 's'], SEAMS.map(([t, w, c, m, gb, sec]) => [esc(t), esc(w), fmt(c, 2), fmt(m, 2), fmt(gb, 2), sec]))}
    </section>`
}

function loadsChart() {
  const ax = axis(Math.max(...LOADS.map((r) => r[2])), 4)
  const rows = LOADS.map(([label, order, usb, inside]) => dumbbell({
    label, sub: order, a: usb, b: inside, ax, value: `${fmt(usb)} → ${fmt(inside)} s`,
    tip: `${label}, ${order}: ${fmt(usb)} s from the USB SSD, ${fmt(inside)} s from the internal SSD. MEASUREMENTS 7ao`,
  })).join('')
  return `
    <section class="chart" id="loads">
      <h2>Loading from a USB SSD or the internal SSD</h2>
      <p class="sub">A checkpoint read cold through its mapped file, one run each on an M2 with 24 GB. Plain reading is 0.81 GB/s over USB and 2.74 GB/s internally, yet mapped reading stays near 0.6 GB/s even internally. A copy on the internal SSD saves 3 to 10 s per cold load.</p>
      ${legend('USB SSD', 'internal SSD')}
      <div class="bx">${ticksRow(ax, ' s')}${rows}
      </div>${table(['Checkpoint', 'Order', 'USB s', 'Internal s'], LOADS.map(([l, o, u, i]) => [esc(l), esc(o), fmt(u), fmt(i)]))}
    </section>`
}

function videoChart() {
  const max = Math.max(...VIDEO.map((r) => r[3]))
  const rows = VIDEO.map(([sec, frames, step, whole, gb, read]) => `
          <tr data-tip="${esc(`${sec} s (${frames} frames): ${fmt(step)} s per step, ${whole} s for the clip, ${fmt(gb)} GB at most, ${read} GB read. MEASUREMENTS 7ay`)}" tabindex="0">
            <td>${sec} s<small>${frames} frames, ${fmt(whole / 60)} min</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(whole, max)}%`)}"></span></td>
            <td class="num">${fmt(step)}</td><td class="num">${whole}</td><td class="num">${fmt(gb)}</td><td class="num">${read}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="video">
      <h2>Video: clips of one to five seconds</h2>
      <p class="sub">Wan 2.2 I2V 14B (Q4_K GGUF, both experts read from the SSD per step, the text encoder dropped after the prompt), 832 × 480, 4 steps, one clip per length on the M2 with 24 GB. The bars are the whole time of the clip. Memory grows little with the length; the time per step grows faster than the frames, as the attention over the frames grows with the square of the tokens. On the 16 GB simulation (12 GB kept free, 8 GB wired) the one-second clip took 205.6 s per step and 11.6 min at 6.0 GB, reading 65 GB; the five-second clip drove the swap to 21 GB and the app's GPU process ended after 7 minutes, so Wan 2.2 14B stays a 24 GB model.</p>
      <table class="micro">
        <thead><tr><th>Clip</th><th>whole time</th><th class="num">s/step</th><th class="num">whole s</th><th class="num">GB at most</th><th class="num">GB read</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function shortTable() {
  const max = Math.max(...SHORT.map((r) => r[2]))
  const rows = SHORT.map(([wired, short, step, whole, swap]) => `
          <tr data-tip="${esc(`${short} GB short (${wired} GB wired): ${fmt(step)} s per step, ${whole} s for the picture, ${fmt(swap)} GB read back from the swap. MEASUREMENTS 7az`)}" tabindex="0">
            <td>${fmt(short)} GB short<small>${wired} GB wired</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(step, max)}%`)}"></span></td>
            <td class="num">${fmt(step)}</td><td class="num">${whole}</td><td class="num">${fmt(swap)}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="short">
      <h2>When less memory is free than the plan needs</h2>
      <p class="sub">NetaYume v4 (Lumina 2) on ComfyUI, 1024 px, 3 steps, planned 14.1 GB, on the M2 with 24 GB. Memory wired with mlock so that other programs could not give it up; "short" is the plan less what was free when the picture started. Up to 9.6 GB short the picture stays as fast (macOS moves idle programs to the swap); at 11.1 GB short it took 14 times as long and read 245 GB back from the swap. The bars are the seconds per step.</p>
      <table class="micro">
        <thead><tr><th>Shortage</th><th>per step</th><th class="num">s/step</th><th class="num">whole s</th><th class="num">GB from the swap</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function intelTable() {
  const max = Math.max(...INTEL.map((r) => r[2]))
  const rows = INTEL.map(([label, plan, step, whole, swap]) => `
          <tr data-tip="${esc(`${label}: ${plan}, ${fmt(step)} s per step, ${whole} s for the picture${swap === null ? '' : `, ${fmt(swap)} GB in the swap after`}. MEASUREMENTS 7cs`)}" tabindex="0">
            <td>${esc(label)}<small>${esc(plan)}</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(step, max)}%`)}"></span></td>
            <td class="num">${fmt(step)}</td><td class="num">${whole}</td><td class="num">${swap === null ? '–' : fmt(swap)}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="intel">
      <h2>The Intel-Mac build on the processor</h2>
      <p class="sub">SD 1.5 with the build for Intel Macs (PyTorch 2.2.2 on the CPU, no GPU) on a MacBook Pro 2017 with an Intel Core i5-7360U and 8 GB, 512 px, 20 steps, the same picture in every run. Streaming took 2.6 times as long as holding the model and letting macOS swap: the 4 GB reserve is meant for the GPU's share of unified memory, which an Intel Mac does not have, so without a GPU the plan keeps 1 GB free. An Apple chip takes 0.72–1.55 s per step for the same model, 10 to 20 times faster. The bars are the seconds per step. OpenVINO was tried as a faster CPU path (2026-11-27): its Hugging Face pipeline needs PyTorch 2.4 or newer and does not load on Intel Macs, whose PyTorch ends at 2.2.2; PyTorch itself made 14.7 s per step in the same session.</p>
      <table class="micro">
        <thead><tr><th>Run</th><th>per step</th><th class="num">s/step</th><th class="num">s per picture</th><th class="num">GB in the swap</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function removeTable() {
  const rows = REMOVE.map(([way, note, cases, removed, from, to, peak]) => `
          <tr data-tip="${esc(`${way} (${note}): ${removed} of ${cases} objects removed, ${fmt(from)}–${fmt(to)} s per picture, at most ${fmt(peak)} GB. MEASUREMENTS 7cu`)}" tabindex="0">
            <td>${esc(way)}<small>${esc(note)}</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(removed, cases)}%`)}"></span></td>
            <td class="num">${fmt(from)}–${fmt(to)}</td><td class="num">${fmt(peak)}</td><td class="num">${removed} / ${cases}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="remove">
      <h2>Removing an object: LaMa, RORem and FLUX.2 [klein] with fal's remove LoRA</h2>
      <p class="sub">The eleven photos and masks of the earlier comparison on a Mac mini M4 with 16 GB, in the app; klein worked on a crop with the object in a red frame, as the LoRA's model card shows. On the 4-step klein 4B the LoRA only took the frame away; on the undistilled FLUX.2 [klein] Base 4B, which fal runs it on, it removed the objects cleanly, but at half an hour a picture against half a minute for RORem, which removed them as well. VulKara keeps LaMa and RORem. The LoRA file on Hugging Face is cut short; only its ComfyUI copy loads. The bars are the share of objects removed.</p>
      <table class="micro">
        <thead><tr><th>Way</th><th>removed</th><th class="num">s per picture</th><th class="num">GB at most</th><th class="num">removed</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function facesTable() {
  const max = Math.max(...FACES.map((r) => r[2]))
  const rows = FACES.map(([model, strength, psnr, ssim, best, sec]) => `
          <tr data-tip="${esc(`${model} at strength ${Math.round(strength * 100)} %: face PSNR ${fmt(psnr)} dB, SSIM ${ssim.toFixed(3)}, closest to the truth in ${best} of 6 cases, ${fmt(sec)} s per face. MEASUREMENTS 7cv`)}" tabindex="0">
            <td>${esc(model)}<small>strength ${Math.round(strength * 100)} %</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(psnr, max)}%`)}"></span></td>
            <td class="num">${fmt(psnr)}</td><td class="num">${ssim.toFixed(3)}</td><td class="num">${best} / 6</td><td class="num">${fmt(sec)}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="faces">
      <h2>Faces: CodeFormer against RestoreFormer++</h2>
      <p class="sub">Six portraits made with FLUX.2 [klein] 4B as the truth, made old (three times smaller, softened, grain, JPEG, every other one grey) and restored by Restore's face step on a Mac mini M4 with 16 GB, the faces compared with the truth. Neither model invents anything. CodeFormer is sharper and closer by the numbers but smooths older skin; RestoreFormer++ is softer and keeps more of the lines of older faces. Since 0.11.0 Restore offers both. The bars are the mean face PSNR (dB).</p>
      <table class="micro">
        <thead><tr><th>Model</th><th>face PSNR</th><th class="num">dB</th><th class="num">SSIM</th><th class="num">closest</th><th class="num">s per face</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function upscaleTable() {
  const max = Math.max(...UPSCALE.map((r) => r[5]))
  const rows = UPSCALE.map(([model, licence, tile, metal, from, to, seen]) => `
          <tr data-tip="${esc(`${model} (${licence}): ${fmt(tile)} s per 512 px tile, ${fmt(metal)} GB, ${fmt(from)}–${fmt(to)} s per photo; ${seen}. MEASUREMENTS 7cw`)}" tabindex="0">
            <td>${esc(model)}<small>${esc(licence)}; ${esc(seen)}</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(to, max)}%`)}"></span></td>
            <td class="num">${fmt(metal)}</td><td class="num">${from === to ? fmt(from) : `${fmt(from)}–${fmt(to)}`}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="upscale">
      <h2>Upscalers: 4x-UltraSharp and 4xNomos2 against VulKara's two</h2>
      <p class="sub">Five web photos (512 px, JPEG quality 60) enlarged to 2048 px on a Mac mini M4 with 16 GB, through the photo tools with the same tiling. 4x-UltraSharp is as fast as Real-ESRGAN and sharper on cars and façades, but turns faces on JPEG pictures into waxy masks. 4xNomos2 paints stripes on JPEG's 8 px grid (its author's own ONNX file does too: it is made for clean originals) and is clean on PNG. Neither was added; Real-ESRGAN and 4xBHI_dat2 stay. The bars are the seconds per photo.</p>
      <table class="micro">
        <thead><tr><th>Model</th><th>per photo</th><th class="num">GB</th><th class="num">s per photo</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function depthTable() {
  const max = Math.max(...DEPTH.map((r) => r[5]))
  const rows = DEPTH.map(([model, licence, load, from, to, metal]) => `
          <tr data-tip="${esc(`Depth Anything V2 ${model} (${licence}): loads in ${fmt(load)} s, ${fmt(from, 2)}–${fmt(to, 2)} s per picture, ${fmt(metal, 2)} GB. MEASUREMENTS 7cx`)}" tabindex="0">
            <td>${esc(model)}<small>${esc(licence)}</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(metal, max)}%`)}"></span></td>
            <td class="num">${fmt(load)}</td><td class="num">${fmt(metal, 2)}</td><td class="num">${fmt(from, 2)}–${fmt(to, 2)}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="depth">
      <h2>Depth maps: Depth Anything V2 Small, Base and Large</h2>
      <p class="sub">The depth map of a control picture made from a photo, five photos on a Mac mini M4 with 16 GB. All three place people, cars and buildings right; Base and Large draw single strands of hair, plants and thin poles where Small rounds them off. Since 0.11.1 a Depth control made from a photo can use Base (downloaded once, 390 MB, non-commercial licence); Small stays the default. The bars are the memory (GB).</p>
      <table class="micro">
        <thead><tr><th>Model</th><th>memory</th><th class="num">s to load</th><th class="num">GB</th><th class="num">s per picture</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function scansTable() {
  const max = Math.max(...SCANS.map((r) => r[3] + r[4]))
  const rows = SCANS.map(([label, size, photos, find, cut, peak]) => `
          <tr data-tip="${esc(`${label} (${size}), ${photos} photos: found in ${fmt(find, 2)} s, cut out and saved in ${fmt(cut, 2)} s, at most ${fmt(peak, 2)} GB. MEASUREMENTS 7cz`)}" tabindex="0">
            <td>${esc(label)}<small>${esc(size)}, ${photos} photos</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(find + cut, max)}%`)}"></span></td>
            <td class="num">${fmt(find, 2)}</td><td class="num">${fmt(cut, 2)}</td><td class="num">${fmt(peak, 2)}</td><td class="num">${fmt(find + cut, 2)}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="scans">
      <h2>Scans: photos cut out of a flatbed scan</h2>
      <p class="sub">The Scans page (0.11.3) finds the photos on a scan by the colour of the scanner lid, without a model, cuts off a white paper border, straightens each photo and saves it as PNG with the scan's bit depth and DPI. Mac mini M4 with 16 GB, a fresh process per run. Even a 600 dpi scan with 16 bits per colour takes about two seconds and less than 1 GB. On a 2017 Intel MacBook Pro the 300 dpi scan takes 9–13 s in the app, the engine started for each call. The bars are the seconds for both steps.</p>
      <table class="micro">
        <thead><tr><th>Scan</th><th>time</th><th class="num">s to find</th><th class="num">s to cut out</th><th class="num">GB</th><th class="num">s in all</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function uprightTable() {
  const max = Math.max(...UPRIGHT.map((r) => r[3]))
  const rows = UPRIGHT.map(([label, size, result, sec]) => `
          <tr data-tip="${esc(`${label} (${size}): ${result} in ${fmt(sec, 2)} s. MEASUREMENTS 7db`)}" tabindex="0">
            <td>${esc(label)}<small>${esc(result)}</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(sec, max)}%`)}"></span></td>
            <td class="num">${esc(size)}</td><td class="num">${fmt(size.split(' × ').reduce((a, b) => a * b, 1) / 1e6, 1)}</td><td class="num">${fmt(sec, 2)}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="upright">
      <h2>Upright: converging verticals straightened</h2>
      <p class="sub">The Enhance tool Upright (0.11.4) straightens the verticals of buildings without a model, on a Mac mini M4 with 16 GB. It takes well under a second and at most 0.5 GB; a photo taken almost straight up, or without clear verticals, stays as it is. The bars are the seconds.</p>
      <table class="micro">
        <thead><tr><th>Photo</th><th>time</th><th class="num">size</th><th class="num">MP</th><th class="num">s</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function ltxTable() {
  const max = Math.max(...LTX.map((r) => r[3]))
  const rows = LTX.map(([label, size, frames, sec, peak, swap]) => `
          <tr data-tip="${esc(`LTX-2.3, ${label} (${size}, ${frames} frames): ${Math.round(sec / 60)} min, at most ${fmt(peak)} GB, swap ${swap}. MEASUREMENTS 7cy`)}" tabindex="0">
            <td>${esc(label)}<small>${esc(size)}, ${frames} frames</small></td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(sec, max)}%`)}"></span></td>
            <td class="num">${fmt(peak)}</td><td class="num">${esc(swap)}</td><td class="num">${Math.round(sec / 60)}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="ltx">
      <h2>LTX-2.3: longer clips, larger sizes, 30 fps</h2>
      <p class="sub">LTX-2.3 with sound (MLX, 4 bit) on a Mac mini M4 with 16 GB, the fox prompt, from the start to the saved video. The length does not raise the memory, only the time; 30 fps is a quarter more frames at the same memory. 720p fits easily; 1080p filled the 16 GB, swapped and took 56 minutes for 5 seconds. Since 0.11.1 LTX-2.3 makes up to 20 seconds at 24 or 30 fps, and 1080p on Macs with 24 GB or more. The bars are the minutes.</p>
      <table class="micro">
        <thead><tr><th>Clip</th><th>time</th><th class="num">GB at most</th><th class="num">swap</th><th class="num">min</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

function vmTable() {
  const max = Math.max(...VM.map((r) => r[1]))
  const rows = VM.map(([label, step, whole, read, peak, swap]) => `
          <tr data-tip="${esc(`${label}: ${fmt(step)} s per step, ${whole} s for 2 steps, ${fmt(read)} GB read, ${fmt(peak)} GB at most, about ${swap} GB back from the swap. MEASUREMENTS 7ct`)}" tabindex="0">
            <td>${esc(label)}</td>
            <td class="bars"><span class="mbar b ${at(`width:${pct(step, max)}%`)}"></span></td>
            <td class="num">${fmt(step)}</td><td class="num">${whole}</td><td class="num">${fmt(read)}</td><td class="num">${swap}</td>
          </tr>`).join('')
  return `
    <section class="chart" id="vm">
      <h2>Beside a running virtual machine</h2>
      <p class="sub">A FLUX.1 [dev] fine-tune as GGUF Q8_0 (12.7 GB) on the M2 with 24 GB, 1024 px, 2 steps, planned 18.2 GB, beside a virtual machine holding about 16 GB. A running machine is not idle: it takes its memory back at once, and the GPU waits for the swap, busy for a few seconds and then idle for over 30. Quitting it made each step 1.7 times as fast; other programs still held memory, so 47 s is not yet a quiet Mac. Since 0.11.0 a job notes when macOS reads more than 1 GB per step back from the swap. The bars are the seconds per step.</p>
      <table class="micro">
        <thead><tr><th>Run</th><th>per step</th><th class="num">s/step</th><th class="num">s for 2 steps</th><th class="num">GB read</th><th class="num">GB from the swap</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table>
    </section>`
}

// Later measurements as plain tables (MEASUREMENTS 7dc–7dy). Row: [label, note, bar value (seconds) or null, cells as written in MEASUREMENTS]
const MORE = [
  { id: 'drawthings', tip: '7dc', title: 'Draw Things against VulKara',
    sub: 'Draw Things (draw-things-cli v26.1023.0, offline) against the released VulKara 0.11.4 (MLX, 8 bit) on a Mac mini M4 with 16 GB, one after the other under the queue lock, the same prompt, seed 11, 1024 px, steps and no CFG; second (warm) run of each, total time including loading. Memory is the system maximum of wired + active + compressed (VulKara: the app itself included; app alone 6.9 GB for klein, 9.1 GB for Z-Image). In plain 8 bit Draw Things is as fast as VulKara (5 % less); the gap is its "8-bit S" format (8-bit integer compute): 1.7 times (klein) and 2.1 times (Z-Image) as fast, at the same memory. All pictures were clean. A first comparison against older numbers overstated the gap (2.4–2.7 times). The Neural Engine, measured with powermetrics run by the user: Draw Things uses it on the M4 only with its "8-bit S" models (0.70 W on average, max 2.1 W for klein; 0.66 / 1.5 W for Z-Image), together with the GPU (8.4 and 6.3 W against 16.5 and 18.2 W with plain 8 bit, where the Neural Engine stays at 0 W). How much each part brings is not separable from power alone. A repeated Z-Image "8-bit S" run took 111.7 s against 68.1 s (recording running, cold start): open. The bars are the seconds.',
    tables: [{ bar: true, heads: ['Run', 'time', 's', 'system max GB'], rows: [
      ['FLUX.2 [klein] 4B, 4 steps', 'Draw Things 8 bit', 47.1, ['47.1', '10.9']],
      ['FLUX.2 [klein] 4B, 4 steps', 'Draw Things "8-bit S"', 28.7, ['28.7', '12.0']],
      ['FLUX.2 [klein] 4B, 4 steps', 'VulKara 0.11.4 (MLX, 8 bit)', 49.4, ['49.4', '13.1']],
      ['Z-Image Turbo, 8 steps', 'Draw Things 8 bit', 135.7, ['135.7', '11.9']],
      ['Z-Image Turbo, 8 steps', 'Draw Things "8-bit S"', 68.1, ['68.1', '11.9']],
      ['Z-Image Turbo, 8 steps', 'VulKara 0.11.4 (MLX, 8 bit)', 143.4, ['143.4', '11.0']]] }] },
  { id: 'coreai', tip: '7dd', title: 'Core AI: one transformer block split between Neural Engine and GPU',
    sub: 'Apple\'s Core AI (macOS 27; coreai-torch 0.4.4, the OS runtime), a test environment apart from VulKara, on a Mac mini M4 with 16 GB. Converting the FLUX.2 [klein] 4B denoiser works unchanged, but a whole block runs on the GPU even with the Neural Engine preferred. Split into three Core AI models, the in-projection on the Neural Engine is 2.7 times as fast as on the GPU and the block as a whole 1.5 times (powermetrics, run by the user: Neural Engine 1.95 W on average, GPU 12.2 W). The whole denoiser with real weights (fp16): one Core AI model is lean and a little faster than PyTorch on the GPU, but cut into 134 models it needs 30.9 GB, swaps on 16 GB and is unusable on 16 and 24 GB; Core AI 1.0 offers no split with few pieces. Not measured: the hand-over cost between the parts in an app.',
    tables: [{ bar: false, heads: ['One klein single block (fp16, 4608 tokens, random weights)', 'time', 'difference to PyTorch'], rows: [
      ['Whole block, GPU', '(or "Neural Engine preferred": same)', null, ['381.8 ms', '0.0039']],
      ['Split, all three parts on the GPU', 'in 206 / attention 79 / out 99', null, ['383.7 ms', '0.0021']],
      ['Split, in-projection on the Neural Engine, rest GPU', 'in 78 / attention 78 / out 99', null, ['254.9 ms', '0.0022']],
      ['Split, in- and out-projection on the Neural Engine', 'out 176: slower there', null, ['331.7 ms', '0.0101']]] },
    { bar: false, heads: ['FLUX.2 [klein] 4B denoiser, 1024 px, one call (= one step)', 'process memory', 'time'], rows: [
      ['PyTorch MPS, bf16', 'diffusers, whole picture: 93 s, system max 15.4 GB', null, ['–', '11.2 s']],
      ['Core AI, one model, GPU', 'first load 131 s: specialization, then cached', null, ['8.0 GB', '9.8 s']],
      ['Core AI, cut into 134 models, all GPU', 'swaps on 16 GB', null, ['30.9 GB', '107.9 s']],
      ['Core AI, cut, input projections on the Neural Engine', 'swaps', null, ['30.8 GB', '113.3 s']]] }] },
  { id: 'develop', tip: '7de', title: 'Develop: RAW and HEIC with Core Image',
    sub: 'The Develop page (Apple Core Image, no model) in the app test on a Mac mini M4 with 16 GB, six photos of 24 to 61 megapixels from Canon, Nikon, Sony, an iPhone DNG and one HEIC. On an Intel Mac (i5-7360U, 0.11.5 release build, 2026-11-29): opening a 24-MP NEF 5.2 s; JPEG export of two photos 4.9 s; TIFF 16 bit export of six photos 27.6 s, with a slider moved every 3 s during the export: every preview waited behind the renders and none ended the export. On the Mac mini the release build opens the same NEF in 0.5 s and exports two JPEGs in 1.0 s.',
    tables: [{ bar: false, heads: ['What (Mac mini M4)', 'time', 'memory'], rows: [
      ['First preview of a 24-MP NEF', 'decoding included', null, ['about 0.3 s', '–']],
      ['Each further slider change in the helper', '', null, ['4–12 ms', '–']],
      ['Each further slider change in the app, to the new picture', '120 ms of it the deliberate debounce', null, ['about 150 ms', '–']],
      ['Export of all six as JPEG', 'sRGB, quality 92; 0.33 s per photo', null, ['2.0 s', '+0.6 GB']],
      ['Export of all six as TIFF 16 bit', 'Display P3; 0.58 s per photo', null, ['3.5 s', '+0.9 GB']]] }] },
  { id: 'ming', tip: '7df', title: 'Ming-Image 0.2 Design on a 16 GB Mac',
    sub: 'Ming-Image 0.2 Design (Comfy-Org int8 image part 6.18 GB + W4A8 text encoder 12.81 GB, and a Q4_K_S GGUF) in the app through Hardware → Benchmark, ComfyUI runtime 0.44.0, 12 steps, CFG 1, euler/simple, on a Mac mini M4 with 16 GB (test build 0.11.5), plus a MacBook Pro M2 with 24 GB. First round: the user\'s okAI-helper app kept an idle embedding server of about 4.8 GB, so int8 took 41–45 s per step; without it (second round) 21.4–21.6 s, and int8 and Q4_K_S are equally fast. Before the memory-mode fix the engine planned with the text encoder counted and ran the GGUF streamed in LOW_VRAM; after it the GGUF runs in SHARED with a plan of 8.9 GB and an engine peak of 8.2 GB. A new prompt costs about 200–230 s of reading the text encoder, which partly swaps; the same prompt again is cached. On a Mac int8 saves only memory and disk, not compute (ComfyUI dequantizes every weight on MPS); how much of a step that takes is not measured. One seed per prompt: in the poster sample the Q4_K_S misspelled the subline, int8 did not, how often is open. The M2 needs about twice the Mac mini\'s time per step; 32 and 64 GB are calculated from the plan, not measured. The bars are the seconds per step.',
    tables: [{ bar: true, heads: ['Run (seed)', 'per step', 's/step', 'total s', 'engine peak GB (plan)', 'peak system GB', 'swap added GB', 'read from disk GB'], rows: [
      ['int8, crystal ball (2147483647), first run', '1024²', 41.0, ['41.0', '719.5', '10.6 (10.4)', '14.1', '2.9', '29.5']],
      ['int8, crystal ball (0)', '1024²', 44.3, ['44.3', '734.1', '10.0 (10.4)', '14.0', '3.0', '27.8']],
      ['int8, poster "VulKara" (7)', '1024²', 45.1, ['45.1', '739.2', '10.2 (10.4)', '14.0', '2.2', '27.3']],
      ['int8, poster "VulKara" (2147483647)', '1024²', 44.4, ['44.4', '728.7', '10.0 (10.4)', '14.1', '2.0', '28.5']],
      ['Q4_K_S GGUF (streamed, LOW_VRAM: before the memory-mode fix), crystal ball (2147483647)', '1024²', 23.8, ['23.8', '513.2', '8.4 (8.9)', '13.2', '0', '25.5']],
      ['int8, image to image, strength 0.5 (11)', '1024×672', 15.2, ['15.2', '346.1', '10.5', '13.3', '2.2', '26.5']],
      ['int8, image to image, strength 0.8 (11, same prompt)', '1024×672', 15.1, ['15.1', '184.9', '9.1', '12.0', '0', '0.2']],
      ['M2 24 GB, no VM, int8, crystal ball (2147483647)', '1024²', 41.4, ['41.4', '696.2', '10.1 (10.4)', '21.1', '4.1', '36.5']],
      ['M2 24 GB, no VM, int8, poster "VulKara" (2147483647), stopped after about 6 steps', '1024²', 41.9, ['41.9', '–', '10.9 app', '20.2', '2.2', '29.6']],
      ['mini, no embedding server, int8, crystal ball (2147483647)', '1024²', 21.4, ['21.4', '425.3', '10.5 (10.4)', '13.5', '1.3', '28.3']],
      ['mini, no embedding server, int8, poster "VulKara" (2147483647)', '1024²', 21.6, ['21.6', '415.8', '10.3 (10.4)', '13.7', '1.8', '26.1']],
      ['mini, no embedding server, Q4_K_S, crystal ball (2147483647)', '1024²', 21.9, ['21.9', '416.5', '10.4 (8.9)', '13.3', '0', '25.1']],
      ['mini, no embedding server, Q4_K_S, poster "VulKara" (2147483647)', '1024²', 22.1, ['22.1', '416.1', '10.0 (8.9)', '13.5', '0', '24.1']],
      ['after the memory-mode fix, Q4_K_S (SHARED), crystal ball (2147483647)', '1024²', 21.9, ['21.9', '427.0', '8.2 (8.9)', '12.8', '0', '25.5']],
      ['after the memory-mode fix, int8 (SHARED), crystal ball (2147483647)', '1024²', 21.6, ['21.6', '416.7', '10.2 (10.4)', '13.4', '1.9', '26.2']]] }] },
  { id: 'develop-intel', tip: '7dg', title: 'Develop: helper time limits on Intel against Apple Silicon',
    sub: 'The develop helper driven the way the app drives it, every request in a freshly started helper (cold), 3 runs each, on a Mac mini M4 (16 GB) and an Intel Mac (i5-7360U, 8 GB), with a 50-MP Canon RAW (58 MB, CC0 sample) and a 50-MP HEIC made from a public-domain file. Seconds, minimum / median / maximum; the slowest RAW run is the first (cold file cache). The measured limits equal the Apple Silicon ones (30 s for Info, Preview and Auto, 120 s for export): the highest Intel value is 7.43 s (Auto) and 7.05 s (TIFF 16 bit), doubled and rounded up to 10 s; the rule only raises them for slower Intel Macs. Every cell is 3 runs on one machine (no repeat on a second Intel Mac). Not measured: memory pressure, long batches, several requests queued behind one export, a network drive.',
    tables: [{ bar: false, heads: ['Photo, operation', 'Mac mini M4 min / median / max', 'Intel i5-7360U min / median / max'], rows: [
      ['RAW 50 MP, Info', '', null, ['0.36 / 0.37 / 1.26', '1.05 / 1.06 / 5.02']],
      ['RAW 50 MP, Preview 2000 px', '', null, ['0.51 / 0.52 / 0.67', '1.66 / 1.66 / 4.93']],
      ['RAW 50 MP, Auto', '', null, ['0.60 / 0.61 / 0.69', '2.07 / 2.07 / 7.43']],
      ['RAW 50 MP, Export, full size', 'JPEG', null, ['0.60 / 0.60 / 0.61', '2.38 / 3.03 / 4.10']],
      ['HEIC 50 MP, Info', '', null, ['0.10 / 0.10 / 0.11', '0.11 / 0.12 / 0.18']],
      ['HEIC 50 MP, Preview 2000 px', '', null, ['0.14 / 0.14 / 0.15', '3.03 / 3.07 / 3.62']],
      ['HEIC 50 MP, Auto', '', null, ['0.20 / 0.20 / 0.21', '3.48 / 3.60 / 3.75']],
      ['HEIC 50 MP, Export, full size', 'JPEG', null, ['0.17 / 0.17 / 0.19', '4.03 / 4.04 / 4.27']],
      ['RAW 50 MP, Export TIFF 16 bit', '302 MB file', null, ['1.01 / 1.02 / 1.80', '3.52 / 3.88 / 7.05']],
      ['HEIC 50 MP, Export TIFF 16 bit', '322 MB file', null, ['0.60 / 0.60 / 0.66', '4.10 / 4.24 / 4.42']],
      ['RAW 50 MP, Info queued behind a TIFF 16 bit export, total', '', null, ['1.01 / 1.02 / 1.03', '3.39 / 3.40 / 3.50']],
      ['HEIC 50 MP, Info queued behind a TIFF 16 bit export, total', '', null, ['0.60 / 0.61 / 0.61', '4.24 / 4.26 / 4.27']]] }] },
  { id: 'hf-ipv6', tip: '7dh', title: 'Hugging Face download with a black-holed IPv6 route',
    sub: 'On the Mac mini M4 with 16 GB the IPv6 route is a black hole (curl -6 gets no answer within 8 s, curl -4 in 0.05 s). One download of a 9.8 MB file stored with Xet (madebyollin/taesd), a fresh cache for every run, one run per row. The time is lost in the Python requests before the transfer (each IPv6 address waits for its timeout), not in the Xet transfer: putting IPv4 first, which every engine process now does at start, removes it, and Xet stays on. Open: very large files over Xet on such a route, and the run-to-run spread. The bars are the seconds.',
    tables: [{ bar: true, heads: ['Run', 'time', 'Xet', 'IPv4 first', 's'], rows: [
      ['Xet on (default), IPv4 not first', '', 81.4, ['on', 'no', '81.4']],
      ['Xet on (default), IPv4 first', '', 1.1, ['on', 'yes', '1.1']],
      ['Xet off, IPv4 not first', '', 80.6, ['off', 'no', '80.6']],
      ['Xet off, IPv4 first', '', 0.5, ['off', 'yes', '0.5']]] }] },
  { id: 'radar-reach', tip: '7di', title: 'Model radar: how far the Hugging Face lists reach',
    sub: 'The radar looks once a week. The Hugging Face list of new text-to-image models holds every upload, LoRAs included: on 2026-12-02 its 250 newest entries (5 pages, what the radar read until 0.11.6) reached back only about 4 days, and 62 % were LoRAs. There is no filter that leaves LoRAs out. From 0.11.8 the radar reads 10 pages of that list (about 8 days) and a second list of new GGUF files. One live radar run over the same 7 days on a Mac mini M4 (IPv4 first, like the engine): 60 models instead of 53; the radar leaves LoRAs out itself.',
    tables: [{ bar: false, heads: ['Hugging Face list, 5 pages × 50', 'reaches back to', 'LoRAs among 250'], rows: [
      ['text-to-image, newest first (until 0.11.6)', '', null, ['2026-11-28 22:39', '156']],
      ['… only filter=diffusers', '', null, ['2026-11-24 07:26', '186']],
      ['… only filter=gguf', 'the new second list', null, ['2026-10-10 21:19', '22']]] },
    { bar: false, heads: ['One radar run over 7 days', 'entries', 'of them Hugging Face', 'of them GGUF'], rows: [
      ['before: 5 pages, no GGUF list', '', null, ['53', '29', '1']],
      ['after: 10 pages + GGUF list', '', null, ['60', '36', '3']]] }] },
  { id: 'perspective-2', tip: '7dj', title: 'Perspective 2: Horizon, lens distortion and edges',
    sub: 'The new Enhance tools on a 24 MP photo (6000 × 4000) on a Mac mini M4 with 16 GB, one job in the app per row, the engine already loaded. Crop cuts the empty corners away; Fill lets LaMa paint them. Fill costs most where a turn leaves long empty wedges (Horizon). On 12 MP the same tools took 5.3 s (Horizon, with the engine start) and 1.3 s (Upright); lens distortion on 8 MP took 1.3 s. Fill looked good on sky but milky on buildings at the edge, so Crop is the default.',
    tables: [{ bar: true, heads: ['Tool and edges, 24 MP', 'time', 's'], rows: [
      ['Horizon, Crop', '', 2.4, ['2.4']],
      ['Horizon, Fill (LaMa)', '', 45.9, ['45.9']],
      ['Upright, Crop', '', 2.6, ['2.6']],
      ['Upright, Fill (LaMa)', '', 6.0, ['6.0']],
      ['Lens distortion (Automatic), Crop', '', 3.2, ['3.2']],
      ['Lens distortion (Automatic), Fill', '', 3.5, ['3.5']]] }] },
  { id: 'mlx-packages', tip: '7dk', title: 'MLX 4-bit packages and Qwen-Image 2.1 over MLX',
    sub: 'Ready-made 4-bit packages for the MLX runtime on a Mac mini M4 with 16 GB, 1024 px, seed 42, in the app. Installed without Xet (with hf-xet 1.6.0 a download stood still for 26 min; without it both packages came in 2:14 min). They make pictures from text only and keep the speed per step of the runtime-quantized models (klein 4B 11.1 s, Z-Image 17.4 s); the gain is the first start: Z-Image 144.5 s against 214 s from the 16-bit repo. Qwen-Image 2.1 straight over MLX needed 29-33 GB on this Mac and swapped up to 22.5 GB; in the app it went on with Diffusers (peak 12.3 GB). Computed, not measured: the MLX plan adds the 3 GB the spike needed above it (29.33 against 26.29 GB), so over MLX Qwen-Image 2.1 needs 26.5 GB at least: it does not fit 24 or 32 GB (budget 25.6 GB) and fits from 36 GB in 4 bit with the text encoder freed after the prompt (budget 28.8 GB).',
    tables: [{ bar: true, heads: ['Package, picture in the app', 's', 'peak', 's'], rows: [
      ['FLUX.2 [klein] 4B, MLX 4 bit', 'plan 7.7 GB', 49.3, ['6.96 GB', '49.3']],
      ['Z-Image Turbo, MLX 4 bit', 'plan 7.9 GB', 144.5, ['8.34 GB', '144.5']]] },
    { bar: false, heads: ['Qwen-Image 2.1, 8 steps', 'time', 'peak'], rows: [
      ['mflux q4, 1024² (spike)', 'swap 18.41 GB after', null, ['217.5 s', '29.33 GB']],
      ['mflux q8, 1024² (spike)', 'swap 21.49 GB after', null, ['218.9 s', '32.88 GB']],
      ['Diffusers fallback, q8, 768² (app)', 'MLX refused', null, ['400.5 s', '12.3 GB']]] },
    { bar: false, heads: ['Qwen-Image 2.1 over MLX, computed not measured', 'budget', 'smallest plan'], rows: [
      ['16 GB Mac: does not fit', '', null, ['12.0 GB', '26.5 GB']],
      ['24 GB Mac: does not fit', '', null, ['19.2 GB', '26.5 GB']],
      ['32 GB Mac: does not fit', '', null, ['25.6 GB', '26.5 GB']],
      ['36 GB Mac: fits in 4 bit, text encoder freed', '', null, ['28.8 GB', '26.5 GB']]] }] },
  { id: 'large-downloads', tip: '7dl', title: 'Large downloads without Xet and the stall watchdog',
    sub: 'The 12.8 GB Ming-Image text encoder through the app\'s import code (huggingface_hub 1.33, Xet off, stall watchdog and 1 MiB chunks active) on a Mac mini M4 with 16 GB over a wired line: 209 s in total, 61.2 MB/s on average, of which about 85 s passed before the first byte (the measurement script lacked the app\'s IPv4-first setting, so the connection first hung on an IPv6 address of the CDN); the transfer itself ran at 100-107 MB/s, about 122 s, which is what to expect in the app (derived from this run). Peak memory of the process 102 MB, the watchdog (180 s without a byte, one second try) did not fire. The SHA-256 check of the whole file took 19.0 s (676 MB/s). A running download looks stalled only below about 5.8 kB/s. Hub 1.33 restarts a stalled file from zero, hub 0.36 resumes it. Qwen-Image 2.1 on Diffusers at 16 GB: the peak of 12.3 GB happens while a new prompt is encoded (the 8 bit text encoder loads), not while the picture is made (plan 10.68 GB at 768 px); the one-time quantization runs in a separate process (peaks of 6.4 and 6.9 GB, swap up by about 0.7 GB over the job). The figures for the text encoder size and the encoding cost are computed, not measured.',
    tables: [{ bar: true, heads: ['Download', 's', 'size', 's'], rows: [
      ['Ming-Image text encoder, Xet off', '12.81 GB, 61.2 MB/s', 209.2, ['12.81 GB', '209.2']],
      ['SHA-256 over the same file', '676 MB/s', 19.0, ['12.81 GB', '19.0']]] }] },
  { id: 'coreai-int8', tip: '7dm', title: 'Core AI: int8 for FLUX.2 [klein] 4B and the SDXL UNet',
    sub: 'Does int8 (coreai-opt 0.5.0, weight-only w8 or weights and activations w8a8) make the klein denoiser faster or put it on the Neural Engine, and does SDXL go to the Neural Engine as one Core AI model? Converted on the M2, measured on a Mac mini M4 with 16 GB; one call = one step at 1024², median of three after a warm-up. "Neural Engine preferred" gave the same time and the same numbers as the GPU in every case: neither model goes to the Neural Engine. int8 weights make klein slower (dequantizing on the GPU) and save memory; w8a8 with one calibration batch is unusable (correlation 0.03). SDXL on Core AI is 1.04x faster than Diffusers (3.85 s, 7ba). Nothing here gives the same quality and the same memory faster on 16 GB.',
    tables: [{ bar: true, heads: ['Model, one call', 'per call', 's', 'accuracy', 'footprint'], rows: [
      ['klein 4B fp16 (7dd model)', 'GPU', 9.91, ['9.91', 'rel. 0.006', '8.0 GB']],
      ['klein 4B w8 (3.6 GB file)', 'GPU', 14.01, ['14.01', 'corr 0.9992', '4.9 GB']],
      ['klein 4B w8', 'Neural Engine preferred', 14.01, ['14.01', 'same', '5.3 GB']],
      ['klein 4B w8a8 (one calibration batch)', 'GPU / Neural Engine', 10.07, ['10.07 / 10.06', 'corr 0.03, unusable', '10.3 GB']],
      ['SDXL UNet fp16, batch 2 (CFG)', 'GPU', 3.71, ['3.71', 'corr 1.00000', '5.5 GB']],
      ['SDXL UNet fp16', 'Neural Engine preferred', 3.70, ['3.70', 'same', '5.5 GB']],
      ['SDXL UNet fp16', 'CPU', 5.97, ['5.97', 'corr 0.99996', '6.3 GB']]] }] },
  { id: 'coreai-pieces', tip: '7dn', title: 'Core AI: FLUX.2 [klein] 4B cut into 41 pieces',
    sub: 'A coarser cut than 7dd (134 pieces): only at the 20 input projections of the single blocks, 41 pieces, 20 of them Neural Engine candidates, converted and measured on a Mac mini M4 with 16 GB; one call = one step at 1024². The cut does not fit into 16 GB: 19.6 GB footprint, the system swaps and one step takes 70-74 s, seven times the whole model. The Neural Engine share gains 4 %. Accuracy stays right (rel. 0.008); memory is the wall, so cutting is ruled out on 16 GB. A check with powermetrics showed that the SDXL "CPU" run of 7dm runs on the CPU alone (7.1 W CPU, Neural Engine 0 W), 1.6x slower than the GPU.',
    tables: [{ bar: true, heads: ['klein 4B fp16, one call', 'per call', 's', 'footprint', 'system used max'], rows: [
      ['one model (7dm)', 'GPU', 9.91, ['9.91', '8.0 GB', '-']],
      ['41 pieces', 'GPU', 73.72, ['73.72', '19.6 GB', '16.4 GB (swapping)']],
      ['41 pieces', 'Neural Engine', 70.50, ['70.50', '19.8 GB', '16.6 GB (swapping)']]] }] },
  { id: 'qwen-phases', tip: '7do', title: 'Qwen-Image 2.1 over Diffusers on 16 GB, phase by phase',
    sub: 'Which phase makes the 12.3 GB peak of a Qwen-Image 2.1 job on a Mac mini M4 with 16 GB, against the plan of 10.68 GB the app showed? The engine as the app starts it, 768², 8 steps, guidance 1.0, seed 42, three jobs in one engine process. The peak is reading a new prompt while the 8 bit text encoder loads (12.30-12.36 GB, about 1.5 GB above the plan), and macOS moves about 6.8 GB to the swap for it, back under 2 GB within 17-21 s. Denoising and decoding stay under the plan (9.8-10.0 GB). The one-time quantization runs in its own processes, about 4 minutes in all. Whole jobs: 418 s (first, quantization included), 160 s (new prompt), 109 s (same prompt). Since then the app plans the encoding phase with the measured 1.5 GB (12.4 GB on 16 GB) and marks the model as tight.',
    tables: [{ bar: true, heads: ['Job', 'whole job', 's'], rows: [
      ['1: cache empty, new prompt', 'quantize once, encode, denoise, decode', 418, ['418']],
      ['2: new prompt, cache there', 'encode, denoise, decode', 160, ['160']],
      ['3: same prompt', 'denoise, decode', 109, ['109']]] },
    { bar: false, heads: ['Phase', 'plan', 'measured'], rows: [
      ['reading a new prompt', 'computed, not shown by the app', null, ['10.9 GB', '12.30-12.36 GB']],
      ['denoising at 768²', 'the figure the app showed', null, ['10.68 GB', '9.8-10.0 GB']],
      ['decode', '', null, ['in the denoising figure', '10.0 GB']]] }] },
  { id: 'ltx-1080p', tip: '7dp', title: 'LTX-2.3 at 1080p: the Metal buffer limit and lazy AdaLN',
    sub: 'LTX-2.3 at 1664 × 1088 for 20 s stopped on a MacBook Pro M2 with 24 GB with metal::malloc 15.9 GB > 14.3 GB: streamed, ltx-2-mlx kept 9 × 4096 float32 AdaLN values per token in one Metal buffer, and MLX allows 55.5 % of the RAM in one buffer. Variant L1 keeps the AdaLN values compact also when the model is streamed (the eager block instead of the compiled one): the same latent to the bit, in the same time, without that buffer; also with a start picture (704 × 704, 2 s). On the Mac mini M4 with 16 GB it rendered 12 s at 1920 × 1088, which the old way refuses. What then bounds the length on 24 GB is swap in stage 2: the M2 runs did not start from a quiet Mac (5.6 GB of swap in use), so the stop of the 20 s run says nothing yet about the buffer limit with L1. Since 0.11.12 the app uses L1.',
    tables: [{ bar: true, heads: ['Mac mini M4 16 GB, 1 + 1 steps', 'time', 's', 'peak', 'swap added'], rows: [
      ['1920 × 1088, 10 s', 'before', 3167, ['3167', '16.54 GB', '+1.77 GB']],
      ['1920 × 1088, 10 s', 'L1, same latent', 3197, ['3197', '15.72 GB', '+2.31 GB']],
      ['1920 × 1088, 12 s', 'L1 (before: needs an 11.1 GB buffer)', 4228, ['4228', '18.54 GB', '+4.39 GB']],
      ['704 × 704, 2 s, start picture', 'before', 155.1, ['155.1', '8.08 GB', '0']],
      ['704 × 704, 2 s, start picture', 'L1, same latent', 123.4, ['123.4', '8.08 GB', '0']]] },
    { bar: false, heads: ['MacBook Pro M2 24 GB', 'time', 'result'], rows: [
      ['1664 × 1088, 17 s, 1 + 1 steps, without streaming', '', null, ['stage 1 612 s', 'stopped in stage 2 by the swap guard (+8.7 GB)']],
      ['1664 × 1088, 20 s, 1 + 1 steps, L1', '', null, ['stage 1 782 s', 'stopped at stage 2 by the swap guard (+8.3 GB)']],
      ['1664 × 1088, 10 s, full steps (8 + 3), L1', 'peak 15.01 GB, swap +1.3 GB', null, ['10,715 s', 'runs to the end']]] }] },
  { id: 'qwen-gguf-swap', tip: '7dq', title: 'Qwen-Image 2.1 GGUF on 16 GB: the first job swaps, the second does not',
    sub: 'Qwen-Image 2.1 GGUF Q4_K_M (unsloth) on a Mac mini M4 with 16 GB, in the 0.11.13 test build, two text jobs one after the other through the app queue: 512², 8 steps, seed 7, the model\'s default guidance. Swap read back from vm_stat. The first job quantizes and caches the text encoder once (30.6 s) and reads 6.1 GB back from the swap; the second runs from the cache without swapping, in under half the time. Since 0.11.13 the note on such swap reads names this one-time conversion instead of other programs.',
    tables: [{ bar: true, heads: ['Job', 'note', 's', 'read back from swap'], rows: [
      ['1: quantizes and caches the text encoder', 'swap note', 323, ['323', '6.1 GB']],
      ['2: from the cache', 'no note', 154, ['154', '0.05 GB']]] }] },
  { id: 'ltx25-16gb', tip: '7dr', title: 'LTX-2.5 on 16 GB: 2 to 20 seconds',
    sub: 'LTX-2.5 with sound (MLX, the 4-bit pack dgrauet/ltx-2.5-mlx-q4, ltx-2-mlx b82b97e) on a Mac mini M4 with 16 GB, text to video, 24 fps, seed 7, distilled 8 + 3 steps, the fox prompt, one run per row from the start to the saved video. The memory stays at about 9.1-9.7 GB at every length (MLX peak 9.28 GB) and the swap did not grow; what grows is the time, above all the second stage. 768 × 512 is about 32 % faster than 704 × 704 at 20 s. With Automatic the model chose 3.7 to 5.7 s for three prompts (457-687 s). So LTX-2.5 makes up to 20 seconds on 16 GB like LTX-2.3; 1080p stays locked until it is measured on 24 GB. The bars are the seconds.',
    tables: [{ bar: true, heads: ['Clip', 'time', 's', 'peak', 'swap added'], rows: [
      ['2 s, 704 × 704', '49 frames', 319, ['319', '9.44 GB', '0']],
      ['2 s, 768 × 512', '49 frames', 305, ['305', '9.11 GB', '0']],
      ['5 s, 704 × 704', '121 frames', 588, ['588', '9.27 GB', '0']],
      ['5 s, 768 × 512', '121 frames', 468, ['468', '9.52 GB', '0']],
      ['10 s, 704 × 704', '241 frames', 1274, ['1274', '9.43 GB', '0']],
      ['10 s, 768 × 512', '241 frames', 942, ['942', '9.72 GB', '0']],
      ['20 s, 704 × 704', '481 frames', 3125, ['3125', '9.29 GB', '0']],
      ['20 s, 768 × 512', '481 frames', 2123, ['2123', '9.48 GB', '0']]] }] },,
  { id: 'security-0116', tip: '7ds', title: 'Security update of 0.11.16: before and after',
    sub: 'Every family of the Diffusers and ComfyUI runtimes on a Mac mini M4 with 16 GB, before (0.11.15: diffusers 0.41.0, transformers 5.18.0) and after the security update (0.11.16: diffusers 0.43.0, transformers 5.27.1, huggingface-hub 2.8.0), one text job each with the maker\'s settings, seed 7, step caching off. 11 of 12 pictures are bit-identical and every model runs at the same speed per step; longer times before come from a one-time rebuild of the quantized text encoder. RealVisXL differed because its sampler DPM++ SDE ignored the seed, fixed in 0.11.16. The bars are the seconds per step after the update.',
    tables: [{ bar: true, heads: ['Model', 'picture', 's/step', 'before', 'peak after'], rows: [
      ['DreamShaper 8 (SD 1.5)', 'bit-identical', 0.51, ['0.51', '0.51', '3.8 GB']],
      ['RealVisXL V5.0 (SDXL)', 'DPM++ SDE, see note', 7.55, ['7.55', '7.55', '8.8 GB']],
      ['SD 3.5 Medium', 'bit-identical', 7.95, ['7.95', '7.96', '7.6 GB']],
      ['FLUX.1 [schnell] Q4', 'bit-identical', 29.28, ['29.28', '29.27', '11.6 GB']],
      ['FLUX.2 [klein] 4B', 'bit-identical', 10.95, ['10.95', '10.95', '6.9 GB']],
      ['Z-Image Turbo', 'bit-identical', 17.2, ['17.20', '17.20', '11.9 GB']],
      ['Qwen-Image 2.1', 'bit-identical', 21.42, ['21.42', '21.41', '10.0 GB']],
      ['Chroma (streamed)', 'bit-identical', 55.91, ['55.91', '55.69', '8.7 GB']],
      ['Anima Turbo (ComfyUI)', 'bit-identical', 5.84, ['5.84', '5.85', '7.9 GB']],
      ['NetaYume Lumina v4 (ComfyUI)', 'bit-identical', 13.82, ['13.82', '13.83', '9.1 GB']],
      ['Ming-Image 0.2 (ComfyUI)', 'bit-identical', 21.29, ['21.29', '21.30', '10.2 GB']],
      ['MOSS-Image (ComfyUI)', 'bit-identical', 18.41, ['18.41', '18.40', '8.9 GB']]] }] },
  { id: 'text-encoder-8bit', tip: '7dt', title: 'Text encoders in 8 bit: Quanto against torchao',
    sub: 'Three text encoders on a Mac mini M4 with 16 GB, in bf16, with optimum-quanto (as VulKara loads them) and with torchao\'s int8 weight-only quantization, one process per run. torchao quantized on the GPU holds both copies and breaks T5; quantized on the processor first it matches Quanto for T5 and Qwen3 (12-23 % slower) but is clearly further off for Qwen2.5-VL. The bars are the seconds per encode.',
    tables: [{ bar: true, heads: ['Encoder and way (cosine to bf16)', 's/encode', 's/encode', 'load', 'GPU peak'], rows: [
      ['T5-XXL, bf16', '1', 0.75, ['0.75', '15.8 s', '9.76 GB']],
      ['T5-XXL, Quanto int8', '0.99674', 1.32, ['1.32', '49.5 s', '6.54 GB']],
      ['T5-XXL, torchao on the GPU', '0.13957, broken', 1.65, ['1.65', '24.8 s', '15.06 GB']],
      ['T5-XXL, torchao on the CPU', '0.99701', 1.63, ['1.63', '34.9 s', '5.42 GB']],
      ['Qwen3 4B, bf16', '1', 0.33, ['0.33', '13.7 s', '8.41 GB']],
      ['Qwen3 4B, Quanto int8', '0.99690', 0.9, ['0.90', '21.2 s', '5.22 GB']],
      ['Qwen3 4B, torchao on the GPU', '0.99671', 1.02, ['1.02', '17.9 s', '12.71 GB']],
      ['Qwen3 4B, torchao on the CPU', '0.99671', 1.01, ['1.01', '27.9 s', '5.23 GB']],
      ['Qwen2.5-VL 7B, Quanto int8', '0.99607 (to bf16 on the CPU)', 1.62, ['1.62', '67.3 s', '11.50 GB']],
      ['Qwen2.5-VL 7B, torchao on the CPU', '0.97416, further off', 1.93, ['1.93', '73.3 s', '12.19 GB']]] }] },
  { id: 'ltx-time-left', tip: '7du', title: 'LTX videos: the time left in the app',
    sub: 'What the queue showed as time left for an LTX-2.5 video (5 s, 704 × 704) on a Mac mini M4 with 16 GB, against the time that was really left. Since 0.11.17 the engine weighs the second stage and the decode by the clip\'s length; counted as equal steps, as up to 0.11.16, it would have shown about 88 s at the end of the first stage where 366 s were left. The bars are the seconds shown.',
    tables: [{ bar: true, heads: ['Moment (off)', 'shown', 'shown', 'real'], rows: [
      ['first estimate', '+55 %', 816, ['816 s', '526 s']],
      ['middle of stage 1', '+9 %', 479, ['479 s', '441 s']],
      ['end of stage 1', '-5 %', 346, ['346 s', '366 s']],
      ['after stage-2 step 1', '-4 %', 255, ['255 s', '266 s']],
      ['after stage-2 step 2', '-1 %', 159, ['159 s', '161 s']],
      ['decode starts', '+2 %', 62, ['62 s', '61 s']]] }] },
  { id: 'ltx23-time-left', tip: '7dv', title: 'LTX-2.3 videos: a length series for the time left',
    sub: 'LTX-2.3 on a Mac mini M4 with 16 GB at two sizes and three lengths: how long one step of each stage and the decode take. The second stage and the decode grow with the length and the picture; since 0.11.18 they count by frames × megapixels. Then one 720p 4 s clip in the app (a size the series did not measure): the time left shown when each report came, against the time really left. The bars are seconds.',
    tables: [{ bar: true, heads: ['Size, length (frames)', 'whole job', 'whole job', 'stage-1 step', 'stage-2 step', 'decode'], rows: [
      ['704 × 704, 2 s', '49 frames', 341, ['341 s', '19.3 s', '42.3 s', '22.6 s']],
      ['704 × 704, 5 s', '121 frames', 630, ['630 s', '25.0 s', '100.7 s', '51.6 s']],
      ['704 × 704, 10 s', '241 frames', 1289, ['1289 s', '47.8 s', '247.4 s', '103.6 s']],
      ['768 × 512, 2 s', '49 frames', 299, ['299 s', '18.5 s', '33.0 s', '15.1 s']],
      ['768 × 512, 5 s', '121 frames', 486, ['486 s', '22.5 s', '77.6 s', '34.7 s']],
      ['768 × 512, 10 s', '241 frames', 915, ['915 s', '37.2 s', '170.1 s', '68.6 s']]] },
    { bar: true, heads: ['Moment, 720p 4 s (off)', 'shown', 'shown', 'real'], rows: [
      ['step 4 of stage 1', '+27 %, warm-up', 885, ['885 s', '696 s']],
      ['step 5', '+20 %', 793, ['793 s', '661 s']],
      ['step 6', '+16 %', 724, ['724 s', '626 s']],
      ['end of stage 1', '+13 %', 625, ['625 s', '551 s']],
      ['after stage-2 step 1', '+8 %', 424, ['424 s', '391 s']],
      ['after stage-2 step 2', '+9 %', 247, ['247 s', '226 s']],
      ['decode starts', '+18 %', 77, ['77 s', '65 s']]] }] },
  { id: 'time-left-first-step', tip: '7dw', title: 'The time left without a slow first step, all engines',
    sub: 'One job per model on a Mac mini M4 with 16 GB, every progress report stamped, both ways of counting replayed from the same stamps: from the first report (up to 0.11.18) and, from the third report on, from the second (since 0.11.19). No picture model has a slow first step; in an LTX-2.3 video the second step took twice as long, and counting from the second report brings the time left within ±10 % from a fifth of the job on. Seconds per step and load time are counted as before.',
    tables: [{ bar: true, heads: ['Model (engine), gaps between the first reports', 'whole job', 'whole job', 'off, from the first report', 'off, from the second'], rows: [
      ['RealVisXL V5.0 (Diffusers)', '3.8 s each', 180, ['180 s', '−5 … −9 %', 'same']],
      ['DreamShaper 8 (Diffusers)', '0.5–0.8 s', 16, ['16 s', '+12 % at 15 %, then −1 … −12 %', '+34 % at 15 %, then same']],
      ['FLUX.2 [klein] 4B (Diffusers)', '11 s each', 233, ['233 s', '−2 … −4 %', 'same']],
      ['FLUX.3 [klein] 6 bit (MLX)', '13 s each', 283, ['283 s', '−1 … −4 %', 'same']],
      ['Anima Turbo (ComfyUI)', '5.8 s each', 151, ['151 s', '−7 … −13 %', 'same']],
      ['Z-Image Turbo (Diffusers)', '17 s each', 360, ['360 s', '0 … −3 %', 'same']],
      ['LTX-2.3 MLX 4 bit, 704², 4 s', '23 s, 47 s, 33 s, 23 s', 581, ['581 s', '+51 / +28 / +16 / +9 %', '+23 / +3 / −4 / −8 %']],
      ['LTX-2.5 MLX 4 bit, 704², 2 s', '18 s each', 321, ['321 s', '+9 … +13 %', 'same']]] }] },
  { id: 'ltx25-1080p', tip: '7dx', title: 'LTX-2.5 at 1080p on 24 GB',
    sub: 'A MacBook Pro M2 with 24 GB, 1920 × 1088, 24 fps, one process per run. With one step per stage the memory of each length shows fast; the full run gives the time. The memory held at every length, the time grows steeply: LTX-2.5 takes 1080p from 24 GB, at most 10 s.',
    tables: [{ bar: true, heads: ['Run (steps)', 'whole job', 'whole job', 'MLX peak', 'swap growth'], rows: [
      ['5 s, 121 frames', '1 + 1 steps', 1493, ['1,493 s', '15.96 GB', '+2.8 GB']],
      ['10 s, 241 frames', '1 + 1 steps', 4203, ['4,203 s', '16.24 GB', '+2.4 GB']],
      ['20 s, 481 frames', '1 + 1 steps, stopped at 90 min', 5400, ['over 5,400 s', '–', 'up to +6.9 GB']],
      ['5 s, 121 frames', 'full steps (8 + 3)', 4475, ['4,475 s', '15.96 GB', 'none']]] }] },
  { id: 'develop-detail', tip: '7dy', title: 'Develop: the sharp detail picture when zoomed in',
    sub: 'A Mac mini M4 with 16 GB, a Canon EOS RP raw file (6240 × 4160), preview frame 804 × 536 px at device scale 1, zoomed to 338 %. The detail picture is asked for 350 ms after the view stops changing; the times run from the change to the loaded picture and include those 350 ms, so the helper decodes the visible part in about 60–160 ms. On a 1× screen the detail comes past 2.5 ×, on a Retina screen from about 125 % (computed, not measured). The bars are the milliseconds.',
    tables: [{ bar: true, heads: ['Change at 338 %', 'shown after', 'shown after', 'size'], rows: [
      ['move (one wheel notch)', '', 408, ['408 ms', '804 × 536']],
      ['slider changed by 5 steps', '', 510, ['510 ms', '804 × 536']]] }] },
]

function moreSection({ id, tip, title, sub, tables }) {
  const tbl = ({ bar, heads, rows }) => {
    const max = Math.max(...rows.map((r) => r[2] ?? 0))
    const body = rows.map(([label, note, v, cells]) => `
          <tr data-tip="${esc(`${label}${note ? ` (${note})` : ''}: ${cells.map((c, i) => `${heads[i + (bar ? 2 : 1)]} ${c}`).join(', ')}. MEASUREMENTS ${tip}`)}" tabindex="0">
            <td>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</td>${bar ? `
            <td class="bars"><span class="mbar b ${at(`width:${pct(v, max)}%`)}"></span></td>` : ''}
            ${cells.map((c) => `<td class="num">${esc(c)}</td>`).join('')}
          </tr>`).join('')
    return `
      <table class="micro">
        <thead><tr>${heads.map((h, i) => `<th${i > (bar ? 1 : 0) ? ' class="num"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${body}
        </tbody>
      </table>`
  }
  return `
    <section class="chart" id="${id}">
      <h2>${esc(title)}</h2>
      <p class="sub">${esc(sub)}</p>${tables.map(tbl).join('')}
    </section>`
}

/** The page and its charts.css (the positions of the marks). */
export function benchmarksPage({ BASE, GH, BLOB, VERSION, CSS_V, JS_V, BENCH_V }) {
  RULES = []
  const body = [speedChart(), memoryChart(),
    planChart('plan', 'The memory plan against the measurement', 'Before every picture VulKara plans the memory a model needs and picks bit size, staging or streaming from it. Here the plan against what the engine used, 1024 px; the right column is the difference. Before the fixes of the same day (decoding in tiles, padded attention).', PLAN, '7m'),
    planChart('plan-after', 'Plans brought to the measurements', 'SD 1.5 planned at its own size with fused attention, ComfyUI models with the plan of a model held whole (shown in the benchmark since 0.7.5). The ComfyUI figures are the middle of two runs. Qwen-Image 2.1 streamed: the blocks kept in memory were not counted while denoising (planned 9.1 GB before). ComfyUI on 16 GB: the text encoder and the model planned apart, as ComfyUI loads them (MOSS-Image 14 GB before, NetaYume 11.6). Fibo 2.0: the activations of an edit counted (12.1 GB planned before).', PLAN_AFTER, '7p'),
    planChart('plan-m4', 'On a 16 GB Mac: Mac mini M4', 'VulKara 0.7.11 on an Apple M4 with 16 GB (the other charts: the M2, 16 GB simulated there); from MOSS-Image on, test builds after it (MEASUREMENTS 7ah, 7ba–7bl). The plan against what the engine used, 1024 px (Fibo 768 px), with the seconds per step or per picture. Fibo 2.0 on MLX started 6.3 GB short and read 18.9 GB back from the swap: slower than on the M2 (7ba). Above their plan and open: FLUX.1 [schnell] 8 bit streamed (3.9 GB), NetaYume v4 (1.8 GB), FLUX.1 Fill (0.9 GB) (7bf, 7bj).', PLAN_M4, '7af'),
    planChart('plan-list', 'The recommended list on a 16 GB Mac', 'The models kept in the recommended list of 0.10.0, five pictures each on a Mac mini M4 with 16 GB in the app (Hardware → Benchmark, the model\'s own settings, 1024 px unless named), the highest peak of pictures 2–5 against the plan, with the time per picture. The target: at most 10 % over the plan and at most 2 GB swap added. epiCRealism XL v8, MoP Mix asap, MiaoMiao RealSkin, FLUX.1 [dev] and its Q4 missed it and left the list, Chroma1 HD too; four SD 1.5 models in 32 bit are saved in 16 bit and the SDXL single files turned into folders once, at the import or the first load (MEASUREMENTS 7cq, 7cr).', RECOMMENDED, '7cq'),
    onceTable(), toolsChart(), runtimesChart(), quantChart(), captionChart(), loadsChart(), videoChart(), shortTable(), removeTable(), facesTable(), upscaleTable(), depthTable(), ltxTable(), scansTable(), uprightTable(), ...MORE.map(moreSection), vmTable(), intelTable(), seamsChart(), headsChart(), attentionTable()].join('\n')
  const tileHtml = tiles()
  const css = RULES.map((r, i) => `.bench-page .p${i}{${r}}`).join('\n') + '\n'
  const cssV = createHash('sha256').update(css).digest('hex').slice(0, 10)
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <title>Benchmarks – VulKara</title>
  <meta name="description" content="Measured speed and memory of VulKara's runtimes on Apple Silicon: before and after, and the memory plan against the measurement.">
  <link rel="canonical" href="${BASE}benchmarks/">
  <meta name="color-scheme" content="light dark">
  <link rel="icon" href="../assets/icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="../style.css?v=${CSS_V}">
  <link rel="stylesheet" href="charts.css?v=${cssV}">
  <script src="../theme.js?v=${JS_V}"></script>
  <script src="../bench.js?v=${BENCH_V}" defer></script>
</head>
<body class="changes-page bench-page">
  <header class="cl-top">
    <div class="wrap">
      <a class="brand" href="../"><img src="../assets/icon.svg" width="26" height="26" alt="">VulKara<span class="ver">v${VERSION}</span></a>
      <span class="path">~/vulkara <b>$</b> benchmark --report</span>
      <span class="spacer"></span>
      <a class="gh" href="../results/">results</a>
      <a class="gh" href="../changes/">changes</a>
      <a class="gh" href="${BLOB}/docs/MEASUREMENTS.md" rel="noopener">MEASUREMENTS.md ↗</a>
    </div>
  </header>
  <main id="main" class="wrap">
    <div class="intro">
      <h1>Benchmarks</h1>
      <p>Speed and memory of VulKara's three runtimes (Diffusers, MLX, ComfyUI), measured with the app's own benchmark
      (Hardware → Benchmark) and engine probes. Every figure is in the measurement log with how it was taken.
      <span class="stat">${MEASURED} · seconds per step of the second picture · peaks = the engine's footprint · the Mac swapped other programs throughout, so seconds compare within a row, not across rows</span></p>
    </div>
    <div class="tiles">${tileHtml}
    </div>
${body}
  </main>
  <footer>
    <div class="wrap">
      <p class="legal"><a href="../">VulKara</a> · <a href="../changes/">Changes</a> · <a href="../impressum/">Impressum</a> · <a href="../datenschutz/">Datenschutz</a> · <a href="${GH}" rel="noopener">GitHub</a></p>
    </div>
  </footer>
</body>
</html>
`
  return { html, css }
}
