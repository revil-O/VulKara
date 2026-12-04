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
  'Downloading RealESRGAN (64 MB)', 'Downloading model.safetensors', 'Checking unet.bin (one-time)', 'Copying',
  'Copying a.bin', 'Reading LoRA Tattoo', 'Taking vae.safetensors from FLUX.1-dev', 'Version v2 · newest', 'Verifying 55%',
  'Encoding 1 picture', 'Encoding 12 pictures', 'Base model in 4 bit, 12 pictures', 'Loading SDXL and encoding the pictures',
  'Starting ComfyUI', 'Converting FP8 to GGUF 3%', 'Converting the model file to a folder (one-time)', 'Loading the model',
  'Extended with FLUX.2 [klein] 4B and its outpaint LoRA',
  'ObjectClear kept the object: filled again without it',
  'Downloading SeedVR2 (7.3 GB, one-time) 40%', 'Downloading the Z-Image Turbo training adapter (0.3 GB, one-time) 12%', 'Upscaling (SeedVR2)', 'Decoding (SeedVR2)',
  'The result is 2048 × 1536: SeedVR2 makes at most 2048 pixels on the longer side',
  'Faces not refined: no network',
  'The photo was left as it is: it has no clear converging verticals, or straightening them would have cut off too much.',
  'The photo was left as it is: it has no clear horizon or verticals to level by.', 'Horizon levelled by 3.7°.',
  'The photo was left as it is: it is level already.',
  'The photo was left as it is: it has no long straight lines to measure the distortion by; set the strength by hand.',
  'Lens distortion corrected (strength 40).', 'Edges cropped: too much empty area to fill',
  'Edges cropped: the filling model is not available (no network)',
  'This Mac has less memory than the text encoder needs: reading the prompt may use the swap and take longer, the picture itself runs as usual',
  'Outpaint LoRA not available: extended with FLUX.2 [klein] 9B',
  'FLUX.2 [klein] 9B extends less well; without LoRAs of its own, an installed FLUX.2 [klein] 4B would extend',
]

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
    expect(engineText('de', 'This Mac has less memory than the text encoder needs: reading the prompt may use the swap and take longer, the picture itself runs as usual')).toMatch(/^Dieser Mac/)
  })
})
