// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { translate } from '.'
import { engineText, matchEngine } from './engine'

// status lines as the engines write them (engines/diffusers, mlx, comfy, the importer and the trainers)
const LINES = [
  'Loading model', 'Loading model (MLX)', 'Loading model (MLX, 4 bit)', 'Loading text_encoder', 'Loading LoRA',
  'Quantizing transformer (one-time)', 'Quantizing ControlNet (one-time)', 'Preparing SSD streaming (one-time) 42%',
  'Model larger than memory: streaming it from the SSD (slow)', 'Preparing canny control image', 'Encoding prompt',
  'Generating', 'Decoding', 'Restoring face 2 of 3', 'LaMa not available (no module), filling simply',
  'Downloading ControlNet (2.5 GB, one-time) 12%', 'Downloading depth preprocessor (0.40 GB, one-time)',
  'Downloading RealESRGAN (64 MB)', 'Downloading model.safetensors', 'Downloading 42%', 'Reading the .ckpt file', 'Checking unet.bin (one-time)', 'Copying',
  'Copying a.bin', 'Reading LoRA Tattoo', 'Taking vae.safetensors from FLUX.1-dev', 'Version v2 · newest', 'Verifying 55%',
  'Encoding 1 picture', 'Encoding 12 pictures', 'Base model in 4 bit, 12 pictures', 'Loading SDXL and encoding the pictures',
  'Starting ComfyUI', 'Converting FP8 to GGUF 3%', 'Converting the model file to a folder (one-time)', 'Loading the model',
  'Saving the model in 16 bit (one-time)', 'Downloading base parts 40%',
  'Downloading model file 37%', 'Downloading Qwen3-VL 2B (2135 MB, one-time)', 'Looking for straight lines',
  'Writing the full caption (prompt upsampler)', 'Reading the UNet 10%', 'Reading the VAE', 'Reading the text encoders',
  'Writing the file 80%',
  'Encoding the prompt (Gemma 3 12B)', 'Encoding the prompt (Gemma 4)', 'Making the video (LTX-2.3, 768 × 512, 49 frames)',
  'Making the video (LTX-2.5, 704 × 704, 97 frames)', 'Making the video (LTX-2.5, 704 × 704, length chosen by the model)',
  'Length chosen by the model: 7.4 s',
  'Extended with FLUX.2 [klein] 4B and its outpaint LoRA',
  'ObjectClear kept the object: filled again without it',
  'Downloading SeedVR2 (7.3 GB, one-time) 40%', 'Downloading the Z-Image Turbo training adapter (0.3 GB, one-time) 12%', 'Upscaling (SeedVR2)', 'Decoding (SeedVR2)',
  'The result is 2048 × 1536: SeedVR2 makes at most 2048 pixels on the longer side',
  'Faces not refined: no network',
  'macOS read 60 GB back from the swap during 3 steps: other programs (a running virtual machine, for example) hold the memory this job needs; closing them makes the picture several times faster',
  'macOS read 60 GB back from the swap during 3 steps: this job needs more memory than the Mac has free; a smaller size or 8 or 4 bit makes it faster',
  'macOS read 4 GB back from the swap during 2 steps: the one-time conversion of this model moved memory to the swap; the next pictures are faster',
  'The photo was left as it is: it has no clear converging verticals, or straightening them would have cut off too much.',
  'The photo was left as it is: it has no clear horizon or verticals to level by.', 'Horizon levelled by 3.7°.',
  'The photo was left as it is: it is level already.',
  'The photo was left as it is: it has no long straight lines to measure the distortion by; set the strength by hand.',
  'Lens distortion corrected (strength 40).', 'Edges cropped: too much empty area to fill',
  'Edges cropped: the filling model is not available (no network)',
  'This Mac has less memory than the text encoder needs: reading the prompt may use the swap and take longer, the picture itself runs as usual',
  'Outpaint LoRA not available: extended with FLUX.2 [klein] 9B',
  'FLUX.2 [klein] 9B extends less well; without LoRAs of its own, an installed FLUX.2 [klein] 4B would extend',
  'The picture (6000 × 4000) was made smaller to 4096 × 2731 first: SwinIR takes up to 4096 pixels on the longer side.',
  'The picture (9000 × 6000) was made smaller to 4000 × 2667 first (Upscale takes up to 4000 pixels on the longer side); the result is 8000 × 5333.',
  'Face detection failed: faces were not protected', 'Person detection failed: people were not protected',
  'Step caching: 12 of 30 denoising runs reused from the step before (faster; the picture differs slightly from a full run)',
  'Prompt written by the enhancer: A quiet harbour at dawn', 'Prompt written by the upsampler: A quiet harbour at dawn',
  'Not enough memory free to decode the picture in one piece: decoded in tiles (no visible difference)',
  'Keep the picture uses a LoRA made for FLUX.2 [klein] 4B; this model edits without it',
  'Only LaMa to compare: the other methods are not downloaded (Models → Helper models)',
  'Filled by LaMa (12 % of the picture)', 'Picture 2: filled by ObjectClear (7 % of the picture)',
  'The consistency LoRA is made for FLUX.2 [klein] 4B; this model repairs without it',
  'No face was found that is large enough to restore (at least 14 pixels from the eyes to the mouth).',
]

const NEW_NOTES = 14

describe('engine status lines', () => {
  it('every known line is matched and rebuilt word for word in English', () => {
    for (const line of LINES) {
      const hit = matchEngine(line)
      expect(hit, line).toBeDefined()
      expect(translate('en', hit!.key, hit!.params) + hit!.percent).toBe(line)
    }
  })
  it('unknown lines and English stay as they are', () => {
    expect(engineText('de', 'something new 12%')).toBe('something new 12%')
    expect(engineText('en', 'Decoding')).toBe('Decoding')
  })
})

describe('engine status lines in German', () => {
  it('are translated with the decimal mark of the language', () => {
    expect(engineText('de', 'Downloading ControlNet (2.5 GB, one-time) 12%')).toMatch(/2,5 GB.* 12%$/)
    expect(engineText('de', 'Decoding')).not.toBe('Decoding')
    // the importer's bare stage while a repository downloads (0.11.9: it stayed English)
    expect(engineText('de', 'Downloading')).toBe('Wird heruntergeladen')
    expect(engineText('de', 'Downloading 42%')).toBe('Wird heruntergeladen 42%')
    // importer stages that stayed English (F8 app test 0.11.9)
    expect(engineText('de', 'Saving the model in 16 bit (one-time)')).toBe('Das Modell wird in 16 Bit gespeichert (einmalig)')
    expect(engineText('de', 'Downloading base parts 40%')).toBe('Basisteile werden heruntergeladen 40%')
    // stages that fell into the generic "Downloading {name}" or stayed English (final review 0.11.9)
    expect(engineText('de', 'Downloading model file 37%')).toBe('Modelldatei wird heruntergeladen 37%')
    expect(engineText('de', 'Downloading Qwen3-VL 2B (2135 MB, one-time)')).toBe('Qwen3-VL 2B wird heruntergeladen (2135 MB, einmalig)')
    expect(engineText('de', 'Looking for straight lines')).toBe('Gerade Linien werden gesucht')
    expect(engineText('de', 'Writing the full caption (prompt upsampler)')).toBe('Die ausführliche Beschreibung wird geschrieben (Prompt-Upsampler)')
    expect(engineText('de', 'Reading the UNet 10%')).toBe('Das UNet wird gelesen 10%')
    expect(engineText('de', 'Reading the VAE')).toBe('Das VAE wird gelesen')
    expect(engineText('de', 'Reading the text encoders')).toBe('Die Textencoder werden gelesen')
    expect(engineText('de', 'Writing the file 80%')).toBe('Die Datei wird geschrieben 80%')
    for (const line of LINES.slice(-NEW_NOTES)) {
      const de = engineText('de', line)
      expect(de, line).not.toBe(line)
      for (const n of line.match(/\d+(?:\.\d+)?|LaMa|ObjectClear|SwinIR|A quiet harbour at dawn/g) ?? []) expect(de, line).toContain(n)
    }
    const long = 'a quiet harbour at dawn, '.repeat(24).slice(0, 600)
    expect(engineText('de', 'Prompt written by the enhancer: ' + long)).toBe('Prompt vom Enhancer geschrieben: ' + long)
    expect(engineText('de', 'Prompt written by the upsampler: first line\nsecond line')).toBe('Prompt vom Upsampler geschrieben: first line\nsecond line')
    expect(engineText('de', 'Filled by LaMa (12 % of the picture)')).toBe('Mit LaMa gefüllt (12 % des Bildes)')
    expect(engineText('de', 'This Mac has less memory than the text encoder needs: reading the prompt may use the swap and take longer, the picture itself runs as usual')).toMatch(/^Dieser Mac/)
  })
})

describe('LTX status lines and notes', () => {
  it('are translated for LTX-2.3 as before and for LTX-2.5, in every language', () => {
    // LTX-2.3 word for word as before the rules took the model and the encoder as values
    const before = {
      de: ['Prompt wird gelesen (Gemma 3 12B)', 'Video wird erstellt (LTX-2.3, 768 × 512, 49 Bilder)'],
      es: ['Leyendo el prompt (Gemma 3 12B)', 'Creando el vídeo (LTX-2.3, 768 × 512, 49 fotogramas)'],
      'pt-BR': ['Lendo o prompt (Gemma 3 12B)', 'Criando o vídeo (LTX-2.3, 768 × 512, 49 quadros)'],
      'pt-PT': ['A ler o prompt (Gemma 3 12B)', 'A criar o vídeo (LTX-2.3, 768 × 512, 49 fotogramas)'],
    } as const
    for (const [lang, [encoding, making]] of Object.entries(before) as [keyof typeof before, readonly string[]][]) {
      expect(engineText(lang, 'Encoding the prompt (Gemma 3 12B)')).toBe(encoding)
      expect(engineText(lang, 'Making the video (LTX-2.3, 768 × 512, 49 frames)')).toBe(making)
    }
    expect(engineText('de', 'Encoding the prompt (Gemma 4)')).toBe('Prompt wird gelesen (Gemma 4)')
    expect(engineText('de', 'Making the video (LTX-2.5, 704 × 704, 97 frames)')).toBe('Video wird erstellt (LTX-2.5, 704 × 704, 97 Bilder)')
    expect(engineText('de', 'Length chosen by the model: 7.4 s')).toBe('Vom Modell gewählte Länge: 7,4 s')
    for (const lang of ['de', 'es', 'pt-BR', 'pt-PT'] as const) {
      for (const [line, kept] of [['Making the video (LTX-2.5, 704 × 704, length chosen by the model)', 'LTX-2.5, 704 × 704'], ['Length chosen by the model: 7.4 s', '7,4 s']]) {
        const out = engineText(lang, line)
        expect(out, lang + line).not.toBe(line)
        expect(out, lang + line).toContain(kept)
      }
    }
  })
})
