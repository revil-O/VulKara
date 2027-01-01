# VulKara user guide

**English** · [Deutsch](de/USER_GUIDE.md) · [Español](es/USER_GUIDE.md) · [Português (Brasil)](pt-BR/USER_GUIDE.md) · [Português (Portugal)](pt-PT/USER_GUIDE.md)

VulKara, *your local AI image generator with high privacy*, makes pictures and short videos and restores old photos on a
Mac with Apple silicon. Everything is computed on the Mac itself; the network is only used to download runtimes,
models and the descriptions of LoRAs, and to look for updates. This guide describes every page of the app, what each
setting does, and where the app keeps its data.

![VulKara](images/banner.jpg)

## Contents

1. [Getting started](#1-getting-started)
2. [The window](#2-the-window)
3. [Text to image](#3-text-to-image)
4. [Styles](#4-styles)
5. [Image to image](#5-image-to-image)
6. [Inpainting](#6-inpainting)
7. [AI Canvas](#7-ai-canvas)
8. [Video](#8-video)
9. [Upscale](#9-upscale), [Enhance: photo tools](#enhance-photo-tools)
10. [Restore](#10-restore), [Scans: photos from a flatbed scan](#scans-photos-from-a-flatbed-scan), [Develop: RAW and HEIC photos](#develop-raw-and-heic-photos)
11. [Pose editor](#11-pose-editor)
12. [Illusion](#12-illusion)
13. [LoRAs](#13-loras)
14. [Training](#14-training)
15. [Models](#15-models)
16. [History](#16-history)
17. [Tips & tricks](#17-tips--tricks)
18. [The large view](#18-the-large-view)
19. [Settings](#19-settings)
20. [Hardware, Logs, Changelog, Licenses, About](#20-hardware-logs-changelog-licenses-about), [Reporting a problem](#reporting-a-problem)
21. [Content rules](#21-content-rules)
22. [Where the data is](#22-where-the-data-is)
23. [Troubleshooting](#23-troubleshooting)

---

## 1. Getting started

### Installing

VulKara comes as a DMG. Open it and drag VulKara into *Applications*. The app and the DMG are signed with a Developer
ID and notarized by Apple, so macOS only asks once whether to open an app downloaded from the internet. A build that
was signed but not notarized is stopped by Gatekeeper at the first start on another Mac: open **System Settings →
Privacy & Security**, scroll to the message about VulKara and click **Open Anyway** (or Control-click the app in the
Finder and choose **Open**). This is needed only once.

With [Homebrew](https://brew.sh) VulKara can also be installed from the terminal: `brew install --cask revil-O/tap/vulkara`. Later versions then come
with `brew upgrade --cask vulkara`.

### The splash

At start a window with the forge picture appears: the rune hammer strikes the anvil, the sparks turn into glowing
pixels, and the valkyrie is forged from them. The name joins the two: Vulcan, the Roman god of the forge, and Kára, a
valkyrie of Norse legend. Below the name are the tagline, the version and the copyright; the picture is marked
with the EU icon *AI GENERATED* in its lower right corner. The app loads behind the
picture meanwhile (*Getting ready …*); once it is ready and the splash has been shown for five seconds, the
splash closes by itself and the app opens. A click (or ↩ or Space) closes it earlier, as soon as the app is
ready. The splash is a small window of its own: even with *Prefer tabs: Always* in the macOS settings it does not open
as a tab of the main window.

### The Start page

![Start page](screenshots/start.jpg)

The Start page shows three steps. Each step gets a check mark once it is done:

1. **Install a runtime** (Settings → Runtimes). A runtime is the software that runs the models. Start with
   **Diffusers (Apple GPU)**: it runs most models, and it also runs the importer, the pose detection and the content
   filter. **MLX** is faster for FLUX and Z-Image models and the only runtime for Krea 2, Ideogram 4 and FLUX 3 Image Klein. **ComfyUI** is optional
   and needed for video, upscaling and Anima, Lumina 2, Pony V7, MOSS-Image, Ming-Image and Fibo 2.0 models.
2. **Get a model** (Models → Recommended). For a first try, use *SDXL 1.0* or *DreamShaper XL v2 Turbo* on a Mac with
   16 GB of memory, or *Stable Diffusion 1.5* on one with 8 GB.
3. **Create your first picture** (Text). Describe the picture and press **Generate** or ⌘↩. The step is ticked when
   the first picture is finished (or when the history already holds one), and it stays ticked even after the history
   is emptied.

Below the steps, the page counts the installed runtimes, models and LoRAs.

The menu at the top right sets the language of the app (*System*, English, Deutsch, Español, Português (Brasil),
Português (Portugal)), the same
choice as **Settings → Appearance → Language**.

**System requirements:** macOS 14 (Sonoma) or newer on Apple silicon (M1 or newer), at least 8 GB of memory (16 GB or more for SDXL,
32 GB or more for the large FLUX models), and free space on the SSD for the runtimes (about 1–1.5 GB each) and for
the models (2–35 GB each).

**Intel Macs:** the Intel build ended with 0.11.16. The last `VulKara-0.11.16-x64.dmg` stays on the
[releases page](https://github.com/revil-O/VulKara/releases/tag/v0.11.16) but gets no more updates.

## 2. The window

| Part | What it does |
| --- | --- |
| **Navigation rail** (left) | Groups the pages, each group in a tint of its own: *Start*; *Create* (new pictures): Text, Image, Canvas, Video, Illusion; *Edit* (a picture you have): Inpaint, Enhance, Upscale, Restore, Scans, Develop; *Tools*: Pose, LoRA, Training; *Library*: Models, History, Favorites, Tips. In a window too low for them, the rail gets wider and shows the groups in two columns. The icons at the bottom open Settings, Logs, Changelog, Licenses and About. |
| **Work area** (middle) | The input of the page (prompt, picture, canvas) and, below it, the results of this page. A result whose file was deleted or moved shows as *File missing*; <img src="icons/x.svg" width="14" height="14" alt="×"> removes it from the list. |
| **Settings panel** (right) | Model, style, size and everything else that shapes the result. |
| **ⓘ** and **!** | Small orange badges whose text opens when the pointer is on them: **ⓘ** (a ring) is plain information, **!** (filled) tells that the app does something differently from the standard, e.g. values that differ from the model's suggestion or a model that runs streamed from the SSD. |
| **Job bar** (bottom) | The running job: progress, time left, seconds per step, and **Cancel**. Four chips show what the Mac is doing: the memory VulKara and its engines hold, the CPU and the GPU as level meters, and the SSD streaming caches with the room left on their disk (orange below 20 GB). A click on them opens **Hardware**. **Queue** opens the list of all jobs. |

Pages stay alive when you switch between them. A half-written prompt is still there when you come back, and so is a
canvas or a pose. Each generate page also remembers its settings after a restart.

### The queue

- Jobs run **one at a time**, in the order they were added. You can add more jobs while one is running.
- **Pictures** > 1 adds one job per picture. The seeds count up from the chosen seed, or from a random one, so every
  picture of a series can be made again.
- In the queue panel, **Cancel** stops the running job and **Remove** takes a waiting or finished job out of the list.
  **Clear finished** empties the list of finished jobs.
- When the last waiting job is done, the Mac plays a short sound. You can switch this off in Settings → Content →
  *Play a sound when the queue is finished*.
- No job starts while a LoRA is training.
- Closing the window does not stop the jobs: VulKara keeps running with its icon in the menu bar (the running job,
  its progress and how many wait; **Open VulKara**, **Monitor**, **Check for Update…**, **Settings**). **Quit VulKara** (⌘Q, or in the menu bar
  menu) ends it and its engines; with remote access on, the remote web UI stays reachable until then, and the menu
  bar menu says so. **Settings…** in the app menu has ⌘, .

## 3. Text to image

![Text to image](screenshots/text.jpg)

Describe the picture in the prompt field and press **Generate** (or ⌘↩). Results appear below the prompt as tiles. A
running job shows its progress on its tile, and a waiting job shows its place in line. Click a tile to open it in the
[large view](#18-the-large-view).

- **×** in the corner of a tile takes it out of the list (the picture stays in the history); on a running job it
  cancels it. Cancelled and failed jobs are removed the same way.
- A job tile shows the essentials. The pointer on its **ⓘ** opens all details: the full prompt, size, steps and seed,
  a note on how it was made, and the whole error of a failed job.
- An **ⓘ** on a picture opens its note the same way, for example when it was made with Diffusers instead of MLX.
- **Fast (8 steps)** (FLUX.1 [dev] and its fine-tunes, below Steps): the picture in 8 instead of 20–50 steps, with
  alimama's Turbo-Alpha LoRA, at its card's guidance 3.5; steps and guidance are set by the option. On a 16 GB Mac mini
  a 1024 px picture took 4:18 instead of 11:04 min (28 steps); the composition changes, the quality holds. The LoRA is
  downloaded once into your LoRAs with the button next to the option (694 MB, the FLUX.1 [dev] non-commercial licence).
- **Prompt upsampler** (FLUX 3 Image Klein, Text to image, next to Generate): FLUX 3 is trained on full scene
  descriptions; the upsampler, Black Forest Labs' own (4 bit, MLX), first writes one from your prompt – subject,
  setting, light, camera, colours. A prompt that already is a full description goes as written, and so does the
  prompt of an edit with a picture. It is downloaded once (5.7 GB) with the button next to the option or on the
  Models page (Helper models); it is loaded only for the prompt (about 30 s) and freed again, and the description it
  wrote becomes the picture's note.

  ![Text to image with FLUX 3: the Prompt upsampler option next to Generate](screenshots/generate_upsampler.jpg)

- **Prompt enhancer** (ERNIE-Image, Text to image, next to Generate): the same option for ERNIE-Image runs Baidu's own
  enhancer (Ministral 3 3B, 16 bit, 7.7 GB downloaded once), which rewrites a short prompt into a rich description; with
  it off the prompt goes as written. The description becomes the picture's note; on a 16 GB Mac the image model is
  unloaded while the enhancer writes. It writes English, whatever the prompt's language; about
  a minute on an M2.

- **EU AI label** (next to Generate): puts the European Commission's icon for AI content into the lower right corner
  of each picture, visibly. *AI GENERATED* for pictures made from a prompt (Text, Illusion), *AI MODIFIED* where a
  picture of yours is changed (Image, Inpaint), or the round *AI*. **Auto tone** takes the black icon on a light corner
  and the white one on a dark corner; *Dark* and *Light* fix it. Sizes small, medium and large; **Subtle** is the
  icon at 50 % transparency. A preview shows the chosen icon. It is put in once the content filter passed the picture;
  every picture carries the note in its file anyway. Not for videos.
- A labelled picture keeps a copy without the label (in the hidden folder `.unlabelled` next to it). Used as the input
  of Image, Inpaint, Enhance, Upscale or Restore, that copy is taken, so the new picture gets one label instead of the
  old one showing through. Moving a history entry with its files to the Trash moves the copy too.

  ![The label switch](screenshots/ai_label.jpg)

  ![The details of a job, opened by the pointer on its ⓘ](screenshots/job_details.jpg)

| Setting | Range | What it does |
| --- | --- | --- |
| **Model** | installed image models | The model decides most of the look. See [Switching the model](#switching-the-model) for what changes with it. |
| **Style** | 20 styles in 4 groups | Wraps the prompt in a style template, see [Styles](#4-styles). |
| **Size** | 1:1, 4:3, 3:2, 16:9, 3:4, 2:3, 9:16 | Each tile shows its proportions. The size is chosen to match the number of pixels the model was trained for. Width and height can also be chosen directly. |
| **Steps** | 1–80 | More steps give more detail, up to a point. 20–30 suits most models; turbo models need 4–8, and more only take longer. |
| **Guidance** | 0–20, in steps of 0.1 | How closely the picture follows the prompt. The ruler above the slider marks 0, 5, 10, 15 and 20. SDXL works best at 5–7, SD 1.5 at 7–9, FLUX at 3–4. |
| **Control** | None, Pose, Depth, Edges, Line art, Scribble, Tile | Guides the composition with a control picture, see below. Only shown when the model supports it. |
| **Sampler** | depends on the family | The method that removes noise step by step. *Default* is the model's own. The second list sets the noise schedule (Karras, Exponential, Beta); it is off while the sampler is *Default*. |
| **Seed** | number or empty | The same seed with the same settings gives the same picture. Empty means random; the dice button sets it back to random. |
| **Seeds** (several pictures) | Counting up or Each one random | Counting up: the pictures take the seed, then seed + 1, + 2 … Each one random: every picture its own random seed. The history keeps each picture's seed, so Generate again makes exactly that picture. |
| **Pictures** | 1–20 | How many pictures are made, each with its own seed. |
| **LoRAs** | up to 3 | Add-ons that teach the model a style, person or object, each with its own weight (−2 to 2; the − and + next to it step it by a tenth, also on a phone). Only LoRAs of the model's family are offered. |
| **Not in the picture** | text | The negative prompt: what should not appear. Only shown when the model supports one. |

### Refine faces (SD 1.5, SDXL)

SD 1.5 and SDXL often paint small faces blurred or distorted (full-body pictures, groups, streets). With **Refine
faces** on, each of the four largest faces is painted again after the picture: the part around it at the picture's
full size, with the same model, prompt and seed at **Strength** 40 % (20–60 %), and put back with a soft edge. A
face that already fills much of the picture (a portrait) stays as it is; the job's note says how many faces were
refined. The face finder (YuNet, MIT, 0.2 MB) is downloaded once; no other model is needed and the memory stays as
for the picture itself.

On a 16 GB Mac mini each face took about 10–25 s with SD 1.5 and 40–70 s with SDXL (MEASUREMENTS 7cf). In a crowd a
tiny face is painted together with its head, so a blurred passer-by may become someone else. Only for SD 1.5 and SDXL
models on the Diffusers engine, on Text to image and Image to image.

![Refine faces](screenshots/generate_face_detail.jpg)

### Switching the model

The first model of a page brings its own steps, guidance and size. After that, choosing another model keeps the
settings, so that models can be compared with the same ones:

- **Steps, guidance, seed and size** stay as they are. When they differ from what the new model suggests, an orange
  **!** appears above the sliders next to **Model defaults**: the pointer on it shows the suggestion (*This model
  suggests 4 steps and guidance 0, 1024×1024*), and the button sets it.
- **Where the suggestion comes from**: when a model's card names them, the steps, guidance, sampler, sigma schedule
  and negative prompt of its maker are read on import and become the model's own defaults; the hint then names the
  sampler too (*Its maker recommends the sampler DPM++ SDE Karras.*), and **Model defaults** sets it with the rest. A
  model whose card says nothing keeps the values VulKara holds for its family.
- **Values the model is not made for** get an orange **!** next to *Steps* or *Guidance*, with a button that sets
  the model's own value: steps more than twice what a distilled model is made for (*Made for 4 steps: more take
  longer without a better picture.*), guidance on a model that has none (FLUX.1 [schnell], a distilled FLUX.2
  [klein]), and guidance above 1 on a model made without it (SDXL Turbo, Z-Image-Turbo, Chroma1-Flash), where every
  step runs twice. On the Canvas the **!** shows next to *Steps*.
- Only a **size** the new model can not compute changes, to the nearest one it can in the same proportions (SD 1.5 goes
  up to 768 px). Back on a model that can, the size chosen before returns, unless you changed it in between.
- **Sampler**: the chosen sampler stays chosen. A model that does not have it runs with its default; an orange **!**
  next to *Sampler* says so when the pointer is on it. Switching back brings it back.
- **Only the maker's samplers**: when a model's card names the samplers its maker runs it with, the list shows only
  those, with *Default* (the recommended one) first; an (i) next to *Sampler* says so. A card that names none keeps the
  full list.
- What the new model can not take goes: LoRAs of another family and a control type it does not have. A model's own
  negative prompt is filled in only when the field is empty.
- A model the app recognised but can not run yet says so on the page before anything is sent.

### Control pictures (ControlNet)

**Control** keeps the composition of a control picture:

![A pose drawn in the Pose editor (left) and the SDXL picture made with it (right)](images/controlnet_example.jpg)


| Kind | Control picture | SD 1.5 | SDXL | SD 3.5 M | SD 3.5 L | FLUX.1 |
| --- | --- | :-: | :-: | :-: | :-: | :-: |
| Pose | a skeleton from the [Pose editor](#11-pose-editor), or a photo whose pose is detected | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | | | <img src="icons/check.svg" width="14" height="14" alt="yes"> |
| Depth | a depth map, or a photo whose depth is estimated | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> |
| Edges (Canny) | white edges on black, or a photo whose edges are traced | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> |
| Line art | a line drawing, or a photo turned into one | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | | | <img src="icons/check.svg" width="14" height="14" alt="yes"> |
| Scribble | a rough sketch, or a photo reduced to one | <img src="icons/check.svg" width="14" height="14" alt="yes"> | <img src="icons/check.svg" width="14" height="14" alt="yes"> | | | <img src="icons/check.svg" width="14" height="14" alt="yes"> |
| Tile | a picture whose content is kept while details are repainted | | <img src="icons/check.svg" width="14" height="14" alt="yes"> | | <img src="icons/check.svg" width="14" height="14" alt="yes"> | |

- Leave **It is a photo: prepare it first** on when the control picture is a normal photo. Switch it off when the
  control picture is already a skeleton, depth map or edge picture.
- **Depth model** (with Depth and a photo): *Small* (fast, the default) or *Base* (finer edges: hair, plants, thin poles; 0.2 s, downloaded once, 390 MB, non-commercial licence).
- **Weight** (0–2) sets how strictly the result follows the control picture.
- The control model is downloaded the first time it is used.

### Text and layouts (MOSS-Image)

MOSS-Image renders text (English and Chinese): write it in quotes, with line breaks where they belong. A layout fixes
where things go: the prompt is then the JSON that ComfyUI's *MOSS-Image Layout Prompt* node writes, with a caption of
the whole picture and one item per box. A box is `[top, left, bottom, right]` in pixels from the centre of the picture
(a 768 px poster runs from −384 to 384); an item is `text` (with the text to render), `object` or `character`:

```json
{"summary":{"caption":"A poster for a bakery, warm morning light, clean typography"},
 "items":[{"label":"text","caption":"headline in bold serif letters","text":"FRESH BREAD","bbox":[-340,-300,-220,300]},
          {"label":"object","caption":"a round loaf of sourdough bread on a wooden board","bbox":[-150,-250,250,250]},
          {"label":"text","caption":"small caption line","text":"baked every morning","bbox":[300,-200,360,200]}],
 "bbox_coord_space":"abs_centralized","bbox_format":"yxyx"}
```

Paste it as the prompt: the picture follows the boxes. Image to image and LoRAs work as with other models (ComfyUI
maps a LoRA's layers onto the fused model files).

### Design and text (Ming-Image)

Ming-Image 0.2 Design (inclusionAI, MIT) is made for design: posters, product pictures, UI drafts and text in pictures.
Put each word to render in quotes and say what it is (headline, subline, button) and how it looks. It runs on ComfyUI
with the maker's settings, 12 steps and guidance 1 (so no negative prompt), at 1024 px on Macs with 16 or 24 GB and at
2048 px from 32 GB. On a Mac mini M4 with 16 GB a picture at 1024 px takes about 7 minutes (about 21.5 s per step);
there its text encoder (12.8 GB) may use the swap while it reads a new prompt, which the card shows with an orange **!**
and the job notes. The same prompt again is quicker. Image to image works: at strength 0.5 it keeps the photo's layout
and changes light and season, at 0.8 it paints a new scene in the same layout. LoRAs are not offered for Ming-Image:
its LoRAs cannot be told apart from Z-Image's.

An image part you import yourself (a GGUF file, Comfy-Org's bf16 or int8 file) is recognised as Ming-Image and gets
the text encoder and VAE from Comfy-Org's repository. Ming files an earlier VulKara took for Z-Image are sorted to
Ming-Image at the next start: the text encoder and VAE are downloaded before their first picture, and the Z-Image
parts the model no longer needs go to the Trash.

## 4. Styles

![Styles](screenshots/styles.jpg)

A style surrounds the prompt with words that set the look. For some styles it also adds words to *Not in the
picture*. The picker shows a preview picture for every style. The orange-framed headers group the styles:

| Group | Styles |
| --- | --- |
| **Photo** | Enhance, Photographic, Cinematic, Analog Film, Black & White, Romantic |
| **Illustration** | Anime, Digital Art, Comic Book, Fantasy Art, Science Fiction, Line Art |
| **Stylized** | Neon Punk, Isometric, Pixel Art, Tile Texture |
| **3D & Craft** | 3D Model, Low Poly, Origami, Modeling Compound |

*No style* uses the prompt as written. The style is saved with every job, so *Use these settings* brings it back
later.

<table>
<tr>
<td><img src="images/lighthouse.jpg" alt="Cinematic"><br><sub><b>Cinematic</b>: a lighthouse on a rocky coast at golden hour</sub></td>
<td><img src="images/cabin.jpg" alt="Analog Film"><br><sub><b>Analog Film</b>: a small wooden cabin by a mountain lake</sub></td>
</tr>
<tr>
<td><img src="images/fox.jpg" alt="Digital Art"><br><sub><b>Digital Art</b>: a red fox sitting in a snowy forest</sub></td>
<td><img src="images/astronaut.jpg" alt="Fantasy Art"><br><sub><b>Fantasy Art</b>: an astronaut tending a greenhouse on the moon</sub></td>
</tr>
</table>

<sub>All made with Juggernaut XL v7, 25 steps, guidance 6.</sub>

## 5. Image to image

![Image to image](screenshots/image.jpg)

Turns an existing picture into a new one: another season, another style, a sketch turned into a painting.

- **Choose a picture**: click the field, or drop a picture file onto it (PNG, JPEG, WebP or BMP). The click opens
  the picture picker: your results from the history, newest first, with a search (prompt, model, page) and a
  *Favourites* filter; one click takes a picture. **From disk …** opens the file dialog instead.
- **Zoom into the picture** (here and on Inpaint, Enhance, Upscale and Restore, also while painting a mask or
  selecting objects): ⌘-scroll or pinch zooms towards the pointer, up to 800 %; scrolling then moves the picture,
  and so do Space-drag or the middle mouse button. The small controls in the lower right corner (they show when the
  pointer is over the picture) zoom out, zoom in and fit it again. Painting and clicking keep working while zoomed.
  On Upscale and Enhance, in Develop (not while cropping) and in the large view you can also drag a zoomed picture
  with the mouse; a click stays a click.
  **⌘+**, **⌘−** and **⌘0** zoom in, zoom out and fit the picture while the pointer is over it (⌘= works as
  well, as on a US keyboard); with the pointer elsewhere they zoom the window as before. The same works in the Develop
  preview and in the large view.
- **Change** (0.05–1): how far the result moves away from the picture. At 0.3 the colours and details change; at 0.6
  the motif changes while the composition stays; above 0.8 little of the picture remains. FLUX.2 and Qwen-Image 2.1
  models do not use this slider; they take the picture as a reference. Fibo 2.0 neither: it changes the picture as the
  prompt says (*make it a snowy night*), everything else stays. Under **More pictures** it takes up to three further
  pictures: in the prompt the picture above is <image_1>, these are <image_2> to <image_4> (*dress the person in
  <image_1> in the dress from <image_2>*). Each further picture makes the steps longer and takes more memory: with
  four pictures a step takes 3.5 to 4 times as long as with one (20 to 23 minutes per edit at 1024 px on an M2), on
  ComfyUI with about 5 GB more memory, on MLX with about 2 GB more.
- **Keep the picture (FLUX.2 [klein] 4B)**: changes only what the prompt asks for and keeps the rest: the same coast
  in a snowy night, a red coat with nothing else changed. Without it klein paints the picture anew (another coast,
  another background). A strong change of style comes out lighter (a watercolour from a photo stays close to the
  photo). It uses lrzjason's consistency LoRA at half strength (Apache-2.0, 0.4 GB, downloaded once on first use);
  off at first. About 0.3 GB more memory; 9B edits without it.
- **Prompt from picture**: writes a prompt for the chosen picture: subject, setting, light, colours, style and camera
  in one English paragraph, to change before you create. Qwen3-VL 2B (Qwen, Apache-2.0) does it on this Mac, in about
  15 s on a Mac mini M4; it is downloaded once (4.1 GB), the loaded picture model is freed for it, and the button
  waits while a job runs. A prompt already in the field is replaced only after a question. The colours of a
  black-and-white photo are its guess (it called a grey hedge dark green). Not in the remote web UI.
- The result has the proportions of the picture. For a different size, tick **Own size instead of the picture's
  proportions**.
- All other settings work as in [Text to image](#3-text-to-image).

<table>
<tr>
<td><img src="images/lighthouse.jpg" alt="before"><br><sub>Text to image</sub></td>
<td><img src="images/lighthouse_snow.jpg" alt="after"><br><sub>Image to image, change 0.6: <i>the same lighthouse in a snow storm</i></sub></td>
</tr>
</table>

## 6. Inpainting

![Inpainting](screenshots/inpaint.jpg)

Repaints one part of a picture and keeps the rest.

1. Choose the picture.
2. **Paint** over the part that is to change. **Erase** takes paint away. **Size** sets the brush (1–30 % of the
   shorter side of the picture). The arrow button undoes the last step, and the bin removes all paint. A thin
   white-and-black line around the orange shows the edge of the mask on light and dark pictures alike.
3. Describe what should appear in the painted part, or leave the prompt empty to just remove something.
4. **Change** (default 100 %): lower values keep more of what is there.

![Select subject](screenshots/inpaint_select.jpg)

**Select subject** finds the subject of the picture (a person, an animal, an object in front) with Apple Vision on
this Mac, without a download, and adds it to the mask: under a second, a few seconds the first time after a start.
**Select by click** selects what you click with SAM 2.1, the selection tool of the Enhance page (install it there
first): a click adds, ⌥-click takes away, and the selection is made again from all clicks of the row. Both add to what
is painted; **Paint** and **Erase** work on top of it as usual, and the arrow button takes back one selection or click
at a time. A picture without a clear subject (a landscape) gets a message instead; then paint the mask or select by
click. Both work while a job runs, and neither is offered in the remote web UI.

![Several subjects, one taken out](screenshots/inpaint_subjects.jpg)

With **several subjects** (bottles, plates, people standing apart) each one gets its own outline and **Select subject**
stays on: a click on a subject takes it out of the selection, another click brings it back; one taken out keeps a
dotted outline, and the arrow button takes back one such click at a time. **Paint**, **Erase** or **Select by click**
end it; **Select subject** turns it on again while the subject selection is the last step. People sitting close
together are often found as one subject; then select one of them by click. **Select by click** takes the whole thing
first (a whole person, not just the face you clicked); a click on the same spot again takes a smaller part of it (the
upper body, then the face), and once more the whole again. This works the same on the Enhance page.

![Remove](screenshots/inpaint_remove.jpg)

**Repaint | Remove**: **Remove** takes the painted object out without a prompt or a picture model; its place is filled
from the surroundings.

- **Fast**: LaMa, about a second on the CPU; best for small objects on a calm background.
- **Thorough**: RORem, a model trained to remove objects (Apache-2.0, 6.5 GB, downloaded once after a question). About
  25 s with loading and 9 GB of memory on a Mac mini with 16 GB; it frees the loaded picture model first. It paints
  plausible background into large areas.
- **Auto** (default): with ObjectClear downloaded always **With shadows**: on 28 pictures with buildings and streets LaMa and RORem left the dark shadow under cars even when the car was small (MEASUREMENTS 7cb). Without ObjectClear: LaMa below 15 % of the picture, RORem above. Without RORem, Auto fills large areas with LaMa too.
- **With shadows**: ObjectClear, a model trained to remove an object together with its shadow and reflection (7.3 GB,
  downloaded once after a question). Paint the object: a shadow on the floor or a darker reflection that touches it
  goes with it; paint a light reflection too. Beyond the painted part it only replaces what it makes lighter, such as
  a shadow. People that Apple Vision finds and that you did not paint stay as they are (up to four, mostly those in front). A person right beside the object can still be blurred: ObjectClear paints the soft edge of the painted part from its own smaller picture; use Thorough or Compare there. Now and then, mostly with a loosely painted mask, ObjectClear paints the object again instead of removing it; VulKara notices that and fills the part again as Auto does without ObjectClear (the job's note says so). Faces of other people stay as they are when the face detector of Restore is downloaded and finds them; a
  face whose eyes, nose or mouth you paint over counts as painted. About 1–1.5 min per picture including loading and about 8 GB of memory on a Mac mini with 16 GB; it frees
  the loaded picture model first. Use it when a dark patch or a mirror image stays with the other methods; for pictures
  without a shadow it brings nothing over Thorough. Its licence (S-Lab License 1.0) allows non-commercial use only.
- **Compare**: one picture with each method on this Mac (Fast, and Thorough and With shadows when downloaded), side by
  side in the results, to keep the best. Every method makes something up now and then, more often on large areas: a
  table that goes on where it ended, an object that was never there. Removing one object at a time helps too.
  **Remove again** is not offered after Compare: open the picture you keep and go on from there.

The painted part is grown by 1.5 % of the picture's longer side, its colours are matched to the surroundings and it is
blended in softly; outside it the picture stays as it is. A shadow of the object goes only when it is painted too, or
with **With shadows**. **Remove again** removes once more in the last result with the same mask, for leftovers. In the
remote web UI RORem and ObjectClear can only be downloaded on the Mac.

Models that can inpaint are SD 1.x, SD 2.x, SDXL, SD 3.5, FLUX.1, Chroma, Qwen-Image, Z-Image, FLUX.2 [klein] and Fibo
2.0. *SDXL Inpainting* (in the recommended models) is trained for it and blends new parts in cleanly, about 1½ minutes
per picture on a Mac mini with 16 GB; FLUX.2 [klein] 4B takes about 2 minutes and paints the most detail; *FLUX.1 Fill [dev]* (also recommended, needs a Hugging Face token) blends in best, about 13–14 minutes. With FLUX.1 [dev] or [schnell] the page notes that a faint outline of the painted part can stay. With an empty
prompt the painted part is removed: LaMa fills it from its surroundings first and the model only refines that
(**Change** at most 40 %), so nothing new is invented there. Fibo 2.0 repaints the painted part as the prompt says (*a small red cabin*)
and ignores **Change**; outside the mask the picture stays pixel for pixel.

## 7. AI Canvas

![AI Canvas](screenshots/canvas.jpg)

An endless surface on which pictures are painted, extended and repainted. The orange **frame** marks where the next
picture appears. What **Generate** does depends on what is inside the frame:

| In the frame | Result |
| --- | --- |
| nothing | a new picture |
| partly a picture | the empty part is filled so that it continues the picture (outpainting) |
| a picture with mask strokes | the masked part is repainted |
| a picture without mask strokes | a variation (with **Change** 0.1–0.9) |

The panel always explains which of these will happen.

**Tools and keys:**

| | |
| --- | --- |
| **Move** (V) | Drag a picture to move it. Drag a corner of the selected picture to resize it: the opposite corner stays and the proportions are kept (hold ⇧ for free proportions); its size shows below it. Drag the frame's border, or an empty part of it, to move the frame (it snaps to 8 px). Drag empty space to move the view. |
| **Fit into the frame** | Makes the selected picture as large as fits into the frame, centred, proportions kept. |
| **Frame corners** | The round handles at the frame's corners resize it freely: the opposite corner stays, the sides snap to 64 px, from 256 to 2048 px and at most twice the model's pixels (SDXL: about 2 megapixels), so a 16 GB Mac keeps up. The frame then reads *free*; a ratio button sizes it anew. |
| **Mask brush** (B) | Paint the part to repaint inside the frame. The brush size is 8–200. |
| Scroll / pinch, ⌘-scroll | Scrolling moves the view; pinching or ⌘-scrolling zooms (5 %–400 %). |
| ⌫ | Removes the selected picture. |
| ⌘Z | Undo (up to 50 steps). |
| **Show everything** | Fits the view to all pictures. |

- **Add a picture** places a picture at the frame, chosen in the picture picker (from the history or from disk).
- Below the surface, a row shows this page's queue and recent results, like the other pages: a waiting or running
  job with its progress, a finished picture to open in the large view. A finished picture also appears on the surface
  where the frame was.
- **Export PNG** saves all pictures as one PNG file.
- **Frame** sets the proportions: 1:1, 3:4, 4:3, 16:9 or 9:16, or drag the frame's corners for any size.
- Extending needs an SDXL, SD 3.5, FLUX.1, Chroma or Z-Image model, or an inpainting model. Other models are marked *(new pictures
  only)*.
- **Extending with FLUX.2 [klein] 4B** takes fal's outpaint LoRA (73 MB, downloaded the first time): the new part goes
  on with the picture's lines, light and people, also a person cut by the edge. The picture itself stays to the pixel,
  only the new part is painted; a prompt is optional and is added to the LoRA's own. About 105–125 s and 10 GB on a
  16 GB Mac mini. Very wide borders (a quarter of the picture on every side) can drift in colour. With
  FLUX.2 [klein] 9B chosen, extending runs on an installed klein 4B with the LoRA, unless LoRAs of its own are chosen
  (9B left the edge smeared in 7 of 10 test pictures); the job's note says so. With LoRAs of its own or
  without a klein 4B, 9B extends itself, without the smeared edge.

  ![Extending with FLUX.2 [klein] 4B](screenshots/canvas_extend.jpg)
- The canvas, including its pictures, view, prompt and model, is kept after a restart.

## 8. Video

![Video](screenshots/video.jpg)

Makes a short video. Two kinds of models do it (Models → Recommended):

- **LTX-2.3** (MLX runtime): a video **with sound**, from the prompt alone or from a start picture. Gemma 3 12B reads
  the prompt; it is a helper model of 8.1 GB, downloaded once with the button next to Generate (or on the Models page).
  On a Mac mini M4 with 16 GB a two-second clip at 896 × 512 took about 5 minutes, a five-second clip about 10; it
  needed 8 to 9.6 GB.
- **LTX-2.5** (MLX runtime): the newer LTX, also with sound, from the prompt or a start picture, up to 720p. Its text
  encoder (Gemma 4) comes in the package (30.2 GB), so there is no helper model; the package is gated: accept its
  licence on Hugging Face first, an access token is needed. On a Mac mini M4 with 16 GB a two-second clip took about
  5 minutes, a five-second clip 8 to 10, a 20-second clip 35 (768 × 512) to 52 minutes (704 × 704); it needed 9.1 to
  9.7 GB at every length. Licence: LTX-2.x Community License, free below USD 10 million yearly revenue.
- **Wan 2.2** (ComfyUI runtime): from a start picture, without sound. On an M2 with 24 GB a one-second clip at 480p
  took about 8 minutes, a five-second clip 110 minutes (Wan 2.2 14B, 4 steps); the engine held 7 to 10 GB.

- **Start picture**: the first frame; the video gets its proportions. Wan needs one, LTX-2.3 and LTX-2.5 also start from
  the prompt alone.
- **Prompt**: what happens, such as movement, camera, mood and, for LTX, the sound: *a red fox trots through
  fresh snow at sunrise, soft crunching footsteps and distant birdsong*.
- **Length**: 1–5 seconds, with LTX-2.3 and LTX-2.5 up to 20 seconds (on a Mac mini M4 with 16 GB 10 s took about 15 minutes, 20 s about 35 at 768 × 512; LTX-2.5 at 704 × 704 about 21 and 52; the memory stays the same).
- **Automatic** (LTX-2.5 only, off by default): the model chooses the length from the description, at most the Mac's maximum (20 s); the slider rests meanwhile. In the test it chose 3.7 to 5.7 s for three prompts, about 8 to 11 minutes each.
- **Frame rate** (LTX-2.3, LTX-2.5): 24 or 30 fps.
- **Resolution**: 480p or 720p, with LTX-2.3 or LTX-2.5 on a Mac from 24 GB also 1080p (LTX-2.5 there up to 10 s: on a MacBook Pro M2 with 24 GB, 5 s at 1080p took 75 minutes; LTX rounds the sides to steps of 64 px; on 16 GB 1080p needed all the memory and about an hour for 5 s).
- **With sound** (LTX-2.3, LTX-2.5): off makes the video without a sound track.

## 9. Upscale

![Upscale](screenshots/upscale.jpg)

Enlarges a picture 2× or 4× and adds detail, using Real-ESRGAN x4plus (64 MB, BSD-3, downloaded on first use)
through the ComfyUI runtime.

- **Enlarge**: preset tiles ×1.5, ×2, ×2.2, ×2.5, ×3, ×3.5 and ×4, and a slider in steps of 0.1 for anything between.
  The model always works at 4×; a smaller factor scales its result down afterwards (cleaner than enlarging normally).
- A picture over 2048 px on the longer side is made smaller to 2048 first; the result is still the factor chosen
  times your picture, up to four times the smaller one (the result's note says so).
- The large view of any picture has an **Upscale** button that sends the picture here.

### Enhance: photo tools

![Enhance](screenshots/enhance.jpg)

**Enhance** (under Edit) works on a photo with small models on this Mac: no prompt, no diffusion model, and every
result goes through the queue, the content filter and the history like any other. The list on the right shows each
tool with a few words and where it runs: **GPU** (the original PyTorch weights through spandrel) or **CPU** (an ONNX
model), on a violet or teal tag. Its (i) badge has the rest: the model, what it does in full, size limits and
download size, and below a line the licence, its note and the source.

| Tool | What it does | Runs on | Size · licence |
| --- | --- | --- | --- |
| **Upright** | straightens converging verticals of buildings photographed from below or above, without a model; the empty corners are cut off. **Strength** sets how far (70–90 % often looks more natural). A photo without clear verticals, or one taken almost straight up, stays as it is | CPU | built in · VulKara |
| **Horizon** | turns a tilted photo straight (horizon, shore, buildings), without a model. **Automatic** measures the tilt from the long lines of the photo; switched off, you set the **Angle** by hand (±15°, steps of 0.1°). A photo without a clear horizon or clear verticals stays as it is, and the result says so | CPU | built in · VulKara A hazy horizon (grey sky over grey sea) is often not found: then set the angle by hand. |
| **Lens distortion** | removes barrel distortion (wide-angle lenses, action cameras) and pincushion distortion, also from JPEG, HEIC and PNG, no RAW needed. **Automatic** measures it from the long straight lines of the photo; switched off, the **Strength** slider (−100 to +100; 0 = nothing, plus = barrel, minus = pincushion) sets it by hand. A photo without long straight lines stays as it is; fisheye photos are not meant for it | CPU | built in · VulKara |
| **Sharpen (NAFNet)** | removes blur from shaken or slightly out-of-focus photos | CPU | 92 MB · MIT |
| **Denoise (SCUNet)** | removes the noise of real photos (high ISO, low light) | GPU | 72 MB · Apache-2.0 |
| **Upscale ×4 (SwinIR)** | enlarges real photos four times and recreates fine detail; a picture over 2048 px on the longer side is made smaller to 2048 first (the result's note says so), so results reach at most 8192 px | GPU | 67 MB · Apache-2.0 |
| **JPEG cleanup (FBCNN)** | removes the blocks and halos of strong JPEG compression; finds the quality itself | GPU | 288 MB · Apache-2.0 |
| **Remove background (BiRefNet)** | the main subject on a transparent background, or its mask | CPU | 115 MB · MIT |
| **Select objects (SAM 2.1)** | click on what to select (⌥-click on what does not belong to it) | CPU | 155 MB · Apache-2.0 |

- **Edges** (Upright, Horizon and Lens distortion): turning or bending a photo leaves empty corners. **Crop** (the
  default) cuts them away, the photo gets a little smaller. **Fill** lets LaMa, the model of Restore, paint them from
  the picture; it works up to about 12 % empty area, with more the photo is cropped and the result says so (the same
  if the model cannot be loaded). LaMa is downloaded once (0.2 GB) when first used. **Transparent** leaves the corners
  empty (a PNG with transparent corners); the button **Fill edges with an image model** under the result then opens
  [Inpainting](#6-inpainting) with the picture and the empty corners as the mask. Transparent is offered for one
  picture, not for a batch. Fill works well on sky and similar areas; for buildings at the edge of the picture the
  filled area can look milky, there Crop or an image model is the better choice.
- **Automatic** (Horizon, Lens distortion) works picture by picture, also in a batch; an angle or strength set by hand
  applies to all pictures. What was measured is in the result's note (for example *Horizon levelled by 2.3°*).

![Enhance: Horizon, Lens distortion and Edges](screenshots/enhance_geometry.jpg)

- **Download** fetches a tool once from its publisher at a fixed, checked version (a Hugging Face commit or a GitHub
  release file with its checksum); all six are free to use, also commercially. The trash icon moves an installed
  tool to the Trash. The GPU tools need the Diffusers runtime with spandrel: an older runtime offers the update in
  Settings → Runtimes.
- **Strength** mixes the result of Sharpen, Denoise or Upscale with the original (100 % = only the tool's result).
- **JPEG quality** (JPEG cleanup): *Auto* lets the tool estimate how strongly the picture was compressed. Tiles 10–90
  and a slider set it by hand: a lower quality cleans more strongly (blocks, halos, but also fine detail), a higher
  one more gently.
- **Character** (Denoise): *Natural* keeps the photo faithful; *Sharp* uses SCUNet's GAN weights, crisper, with fine
  texture made up where the noise was. Sharp is downloaded once (72 MB) when first used.
- **Character** (Upscale ×4): *Standard* is SwinIR; *Natural (slow)* uses 4xBHI_dat2_real by Philip Hofmann
  (CC BY 4.0), which keeps the most natural texture (asphalt, brick, foliage) but takes about three times as long; on
  very noisy pictures it can turn the noise into a fine grid, there Standard is better. It is downloaded once (140 MB)
  when first used. On a 16 GB Mac mini a 512 px photo became 2048 px in about 24 s, the first download included (MEASUREMENTS 7ce).

  ![Upscale ×4 with Natural (slow)](screenshots/enhance_natural.jpg)

- *Detailed (AI, very slow)* uses SeedVR2-3B by ByteDance Seed (Apache-2.0), a diffusion model run by the MLX
  runtime: it rebuilds faces, foliage and fine structure clearly better than the other two, but it **invents detail**:
  lettering, number plates and small structures can come out other than in the photo (the **!** beside Character
  says so). Not for documents, text or evidence. It is downloaded once (7.3 GB) when first used; the picture model
  loaded before is freed while it runs. On a 16 GB Mac mini a 512 px photo became 1024 px in about 40 s and 2048 px in
  about 2 minutes, at most 11.3 GB of memory; the result is at most 2048 px on the longer side (MEASUREMENTS 7cl).

  ![Upscale ×4 with Detailed (AI, very slow)](screenshots/enhance_detailed.jpg)

- **Character** (Remove background): *Standard* is BiRefNet; *Apple Vision (fast)* uses the subject finder built into
  macOS, the same as *Select subject* in the mask brush: about 0.2 s instead of 5 s and hardly any memory instead of
  about 9 GB, nothing to download. With one clear subject both cut equally well (Apple Vision's edge is a little
  softer); with several things it keeps everything in the foreground (a whole group, the plate beside the glass) where
  BiRefNet takes the most striking one, and in a picture without a clear subject it finds nothing and says so: then
  take Standard (MEASUREMENTS 7cm).

  ![Remove background with Apple Vision (fast)](screenshots/enhance_vision.jpg)

**Several pictures at once.** *Several pictures …* in the empty picture field (or more than one picture dropped onto
it) makes a batch: the chosen pictures, or every picture of a chosen folder (not its subfolders), up to 100, appear as
a list. The settings on the right count for each; *Apply to all* puts one job per picture into the queue, and they run
one after another. *Cancel the rest* takes out those still waiting. A picture the tool can not take (Apple Vision finds
no subject) fails on its own with its message, the others go on. *Select objects* needs clicks on each picture and so
does not work in a batch. On a 16 GB Mac mini Denoise took 66 s for 12 pictures of 1024 px.

![A batch of pictures on Enhance](screenshots/enhance_batch.jpg)
- **Enlarge** (tools that enlarge, such as Upscale ×4): the same preset tiles and slider as on the Upscale page; the
  result is that many times the size of your picture.
- **Remove background**: *Transparent* gives a PNG with a transparent background, *Mask* the mask in black and white.
- **Select objects**: every click refines the selection, which shows over the picture (everything else dimmed).
  **Cut out** and **Save mask** make a picture of it; **Paint in Inpaint** opens the Inpaint page with the picture
  and the selection already painted as the mask, ready to be painted anew.
- **Import a model file**: other photo models, if their licence allows it. PyTorch weights (.pth, .safetensors) run
  on the GPU when spandrel knows the architecture (ESRGAN, SwinIR, HAT, DAT, NAFNet, SCUNet, FBCNN, SPAN, OmniSR and
  others; colour picture in and out, enlarging 1, 2, 3, 4 or 8 times); .pth files are read without running any code
  they might carry. ONNX models run on the CPU and are checked first: one picture in (1 × 3 × height × width), one
  picture out (the same size or 2, 3, 4 or 8 times larger) or a mask, values 0–1 or 0–255; models with operators of
  their own are refused. Large pictures are worked on in tiles.
- Rough times on an M2 for a 768 × 768 photo: JPEG cleanup 2 s, Denoise 4 s, Remove background 8 s,
  Sharpen 15 s, Upscale ×4 35 s; a click when selecting a few hundredths of a second.

## 10. Restore

![Restore](screenshots/restore.jpg)

![An AI-made photo made old, and restored by VulKara: dust and scratches removed, details repaired, the face restored](images/restore_example.jpg)

**Several pictures at once** works here too, as on Enhance: every picture is restored as a whole with the steps and
the note set (a painted mask and the preview belong to one picture and are left out; the faces are found in each
picture). The AI model is loaded once for the whole batch: on a 16 GB Mac mini six pictures with *Heavy damage* took
153 s for the first and about 120 s for each of the others.

![A batch of pictures on Restore](screenshots/restore_batch.jpg)

Restores old photos: colour casts, faded colours, soft and blurred pictures and faces, scratches, creases, spots, holes,
and black and white. Choose the photo (or drop it onto the field) and press **Restore** or ⌘↩. A black-and-white or
toned photo is recognised and gets *Colour a black-and-white photo* switched on.

A photo with a colour profile (Display P3, Adobe RGB, or HDR such as *Rec. 2020 PQ*, which some upscaling apps and
iPhones write) is converted to sRGB first; read without its profile it would come out flat and grey. This applies to
every page that takes a picture.

**Steps** (any combination):

| Step | How |
| --- | --- |
| **Correct colour cast and contrast** | Without a model: white balance (a red or yellow cast is neutralised; a toned black-and-white photo becomes neutral grey), levels, and local contrast on the brightness only. Light tones are compressed instead of clipped, so a white dress keeps its folds. **Strength** 20–100 % (default 80 %). |
| **Repair damage (AI)** | A FLUX.2 model edits the photo (Models → Recommended: FLUX.2 [klein]). **Steps of the model** 2–12. Without paint it repaints the whole photo: soft clothing, leaves and backgrounds get real detail, but faces may become other people's; the faces are therefore taken from the photo before the repair when *Restore faces* is on. **Consistency LoRA (FLUX.2 [klein] 4B)**, on by default: lrzjason's LoRA (Apache-2.0, 0.4 GB, downloaded once) keeps the repair closer to the photo, scratches go more thoroughly; it needs about 1.7 GB more memory. Other models repair without it. With FLUX.2 [klein] 9B a black-and-white or sepia photo gets a note: 9B tints it in the repair, 4B with the consistency LoRA keeps its colour. |
| **Remove dust and scratches** | Without a model of yours: small specks and thin scratches that stand out from calm surroundings are found and filled from what is around them (LaMa). Leaves and fabric are left alone, as are the eyes and the mouth. **Sensitivity** 0–100 % (default 50 %); a higher one finds fainter specks, now and then a small detail of the photo too (the preview shows it). |
| **Rebuild soft details (AI)** | Real-ESRGAN (the Upscale helper, 64 MB) rebuilds edges and textures of the whole photo: it is made as much smaller as it is soft (**Softness of the photo** × 1.25–3, default × 2) and four times larger again. **Strength** 20–100 %. It sharpens what the photo still shows; texture that is lost entirely (fabric, leaves) only *Repair damage (AI)* makes up. |
| **Restore faces (AI)** | CodeFormer (0.4 GB, downloaded once) restores blurred faces, taken from the photo before the AI steps. **Faithful to the photo** 50–100 % (default 90 %): lower values make up more detail. **Strength** 20–100 % (default 60 %). Faces smaller than about 14 pixels are left alone. CodeFormer's licence allows non-commercial use only. **Face model**: CodeFormer (default, sharper, more contrast, smooths older skin) or RestoreFormer++ (0.3 GB, downloaded once, Apache-2.0: softer, keeps more of the lines of older faces; Faithful does not apply to it). Both take about a third of a second per face. |
| **Colour a black-and-white photo** | DDColor (0.9 GB, downloaded once) adds colour to the brightness of the photo, so no shape or detail can change. **Colour strength** 50–150 %. |
| **Less grain, sharper details** | Without a model: the brightness is denoised and its edges sharpened, the colour only smoothed a little. **Strength** 10–100 %. |

**The faces** CodeFormer will restore are shown as rounded frames over the photo, numbered. Drag a frame onto the face
where the detection is off, or leave a face out with its **×**; **Find again** puts the frames back. The faces are found
by YuNet (a small face detector, downloaded once).

**Size of the result**: *As the photo* or *Twice the size*.

**Preview** restores only a part of the photo, quickly: what you have zoomed in on (⌘-scroll), else the largest face (or
the middle), at most 768 pixels. It is not kept in the history. Above the note field, the **compare slider** shows the
newest preview or result of the photo over the original: left of the line the change, right of it the original; drag
the line (or move it with ← → when it is focused), ⌘-scroll zooms both.

**On a Mac with 16 GB** the AI repair works too: it paints at about one megapixel in the photo's proportions and its
result is brought back to the photo's size, so a large scan needs no more memory than an ordinary FLUX.2 [klein]
picture (a 768 × 1024 photo with 12 GB kept free: 5 minutes on an M2).

**Paint the damage**: with the brush (as in Inpainting) paint over scratches, creases, spots and holes. There the AI
repairs; everywhere else the photo stays as it is. Before the AI sees the photo, the painted places are filled from
their surroundings by LaMa (a small fill model, Apache 2.0, downloaded once; without it a simpler filling is used), so
the model only has to refine them. Without paint the AI may touch the whole photo, within the allowed change.

**Guard rails** for the AI step:

- **Keep the original outside the painted damage**: the result is put together from the original and the repaired
  places.
- **Refuse results whose faces changed**: the faces of the result are compared with those of the photo.
- **Allowed change** (1–30 %, default 6 %): how much the structure of the photo may change.
- **Rules for the AI**: fixed rules that are always sent (only remove damage; keep composition, every person, face,
  expression, pose and hair, clothing, objects and writing; add, remove or invent nothing), and your **own rules**,
  e.g. *Keep the house number*. Own rules are kept for all restorations.

A repair that breaks a guard rail is refused with the reason.

**Templates** set steps, guard rails and the note for the usual kinds of old photos: *Black and white, damaged*,
*Black and white to colour*, *Colour cast (red or yellow)*, *Faded colour photo*, *Only colour it* and *Heavy damage
(creases, holes)*. Under the note field, **Save as template** keeps the current steps, guard rails and note under a
name of your own; own templates appear after the built-in ones and are deleted with their **×**.

The **note** is a three-line text field (it can be made taller at its lower right corner) for what the photo shows,
e.g. *a wedding photo from the 1950s*; it helps the AI.

### Scans: photos from a flatbed scan

![Scans](screenshots/scans.jpg)

**Scans** (under Restore in the menu) cuts the photos out of flatbed scans: the white of the scanner lid around them
goes, each photo is straightened, and several photos on one scan become one file each. Drop PNG or JPEG scans onto the
page, or choose files or a whole folder with **Load scans …**; the photos are found at once, without AI (about one
second for an A4 scan at 600 dpi).

Each photo gets a numbered frame. Drag the frame to move it, its corners and edges to resize it, and the round handle
above it to straighten it by hand. **↻** turns a photo that lay sideways or upside down by a quarter clockwise; the
arrow in the middle shows which side becomes the top. **×** removes a frame, **New frame** lets you draw one over a
photo that was missed (a light photo on a white lid can be). A white paper border of old prints is cut off with the
lid. A photo split into two frames (a light band across it): remove both and draw one; two photos less
than about a millimetre apart: draw one frame for each.

**Photographed pictures and documents.** A picture on a wall, a poster, a page on the table: **Photographed …**
(next to **Load scans …**), or a JPEG, PNG or HEIC/HEIF photo of a phone dropped onto the page, is not read as a flatbed
scan but as a photographed picture. VulKara looks for the page as a quadrilateral and cuts it out as a straight
rectangle in one step. The frame has **four corners you drag one by one**, and you switch a frame between *rectangle*
and *quadrilateral* in the app. The **Aspect ratio** sets the shape of the result: *As found* (estimated from the
quadrilateral itself), *A4*, *A5*, *Letter*, *10 × 15* or *Square*. Tip: if the photo was tilted exactly from front to
back, the estimate is uncertain; then pick a paper size. The page must stand out from its background and fill at least
about a fifth of the photo; if it is not found, set the frame by hand.

![Scans: a photographed picture](screenshots/scans_photographed.jpg)

**Export all** saves every photo as a PNG named after its scan, e.g. *Album 3 – Photo 1.png*, into the export folder
(Settings → Folders → *Export folder*, by default `~/VulKara/scans`; Develop uses the same folder). The numbers follow the photos' places on the scan,
row by row from the top. A 16-bit scan gives 16-bit photos; DPI and colour profile are kept. An existing file is
never overwritten: the new one gets (2), (3) …

**Restore them** sends all exported photos to Restore as a batch, with **Also into the export folder** switched on:
each restored photo is copied there as *… – restored.png*, next to the cut-out photo, which stays as it is. Restored
photos have 8 bits per colour.

### Develop: RAW and HEIC photos

![Develop](screenshots/develop.jpg)

**Develop** (under Scans in the menu) develops RAW photos (DNG, NEF/NRW, CR2/CR3, ARW/SRF/SR2, RAF, RW2, ORF, PEF, SRW,
3FR, IIQ, ERF, MOS, X3F) and the HEIC/HEIF photos of phones, without touching the originals: the settings of each photo
are kept in VulKara's data folder, nothing is written next to your photos. It uses Apple's Core Image on the Mac, so
there is no model and nothing to download. Which cameras work depends on the macOS version (macOS 27.2 knows 917
camera models); a camera macOS does not know is reported clearly. The page is only in the app, not in the remote web UI.

Drop photos onto the page, or choose files or a whole folder with **Load photos …** (later **Add photos**). Pick a
photo in the list and change it with the sliders; the preview follows within a fraction of a second.

**Folders and keys.** A dropped or chosen folder gives its photos, sorted by name with numbers (IMG_2 before IMG_10),
not those of its subfolders; one without photos says so. Only the photo files themselves are opened to VulKara, never the folder. With the list focused, **↑** and **↓** pick
the previous or next photo (**Home** and **End** the first and last), **Delete** removes the picked one from the list
(never from the disk; **Undo** in the note brings it back to its place, with its tick and settings) and **Space** ticks
or unticks it; while you type in a field, such as the preset name, the arrow
keys stay with the field. A crop frame you have clicked moves with the arrow keys by 1 % of the photo (**⌥** for 0.2 %);
with **⇧** the arrow keys resize it instead, also with a fixed ratio.

**The photo list.** Each row has three controls next to each other, all named with the file name: the photo itself (opens it), a box to tick it and a button to remove it from the list; the list is no listbox, so VoiceOver and other screen readers reach every control with **Tab** and read its name. The keys above work as before.

- **Auto** lets macOS suggest values; they become normal slider values you can change. **Reset** goes back to the
  camera's own values, crop and turn included.
- **Light**: *Exposure*, *Contrast*, *Highlights*, *Shadows* and *Recover highlights* (needs macOS 26 or later and a
  camera that offers it).
- **Colour**: *Temperature*, *Tint*, *Vibrance*, *Saturation*.
- **Noise and sharpness**: *Noise (brightness)*, *Noise (colour)*, *Sharpness*, *Detail* and *Moiré*, where the camera
  offers them. **Lens**: *Lens correction*, only where the photo supports it.
- **Crop and turn**: a ratio (or *Free*), a quarter turn clockwise, and *Straighten*; the darker part is cut off.
- **Zoom**: ⌘-scroll, pinch, **⌘+** / **⌘−** / **⌘0** over the preview or the small controls in its lower right corner
  zoom up to 800 %; scrolling, dragging (not while cropping), Space-drag or the middle mouse button move it. The
  crop frame stays usable while zoomed. Once the view rests for a moment, VulKara decodes the part you see again at full sharpness (the normal
  preview has at most 2000 pixels); moving, zooming or changing a slider shows the normal preview until it rests again.

![Develop zoomed in](screenshots/develop_zoom.jpg)

- **Before / after** compares the photo with the camera's own version.
- **Presets** keep the sliders under a name (save, apply, delete), never the crop or turn.
- **Other photos**: **Apply to all** copies this photo's settings to the others (or to the ones you ticked); crop and
  turn go along only with the box **with crop and turn**.

**Export** saves the photos as JPEG (sRGB, quality 92) or TIFF 16 bit (Display P3) into the export folder (Settings →
Folders → *Export folder*, the same folder Scans uses). An existing file is never overwritten: the new one gets (2),
(3) … All photo information from the camera, including the GPS location, is kept in the exported photos. While pictures are being made the export waits (*Waiting until the pictures are done …*) and
then runs; **Stop** ends it. A photo whose file was moved or renamed, or whose disk is not connected, is reported at
once as *not found*.

If some photos cannot be exported (a damaged file, a full or protected folder), the others are still saved and the
page says *n saved, m failed* with a list of the files and the reasons; it stays until the next export. **Continue in
Restore** and **Continue in Enhance** then ask first whether to go on with the saved ones only. After **Stop** the page
says *n saved, m not exported* and lists the photos not exported; stopping is not counted as a failure, and the two
buttons ask first as well.

**Continue in Restore** and **Continue in Enhance** export first and then open exactly those files there as a batch.
Restore also writes its results into the export folder (like Scans); Enhance results go to the history as usual.

On a Mac mini M4 with 16 GB the first preview of a 24-megapixel photo takes about 0.3 s, each further change a fraction
of that, and six photos of 24 to 61 megapixels export in 2.0 s as JPEG or 3.5 s as TIFF 16 bit
([Measurements](MEASUREMENTS.md)).

## 11. Pose editor

![Pose editor](screenshots/pose.jpg)

Builds pose skeletons (OpenPose: body, hands and face) for the *Pose* control in Text to image.

- **Drag** a point to move it. **⇧-drag** moves the whole person, or only the hand or face that was grabbed. Moving
  a wrist moves its hand; moving the nose moves the face.
- **Double-click** a point to hide it, for example for a hand behind the back. Hidden points are shown dashed, and
  another double-click shows them again.
- **People**: Person 1…n. **Template** offers full-body poses (Standing, T-pose, Arms up, Walking, Running, Sitting,
  Model, Runway, Turning, Bending, Thinking, Kneeling, All fours, Lying, Reclining) and portraits (smiling, hand on
  chin, hands at face, waving, peace sign …). **Add** adds a person with the template, **Apply** gives the selected
  person the template, **Mirror** flips it, **Remove** deletes it.
- **Hands**: Open, Relaxed, Fist, Pointing, Peace, Thumbs up, OK, Flat closed, Index on cheek, Loosely curled.
- **Face**: Neutral, Smile, Open mouth, Surprised, Sad, Eyes closed.
- **Turn and size**: ±15° and ×1.1 / ÷1.1, for the person or the selected part.
- **From a photo**: detects the people in a photo. This needs the Diffusers runtime. *Show the photo* lays the photo
  under the skeletons.
- **Use in Text to image** sends the skeleton as a pose control picture, together with its size. **Save PNG** saves
  it as a file.

Poses work with SD 1.5 (body only), SDXL and FLUX.1. Remove the face of a person whose face will be covered.

## 12. Illusion

![Illusion](screenshots/illusion.jpg)

Hides a pattern or a word in a picture, which shows up when you squint or look from a distance.

- **Hidden pattern**: Spiral, Rings, Checkerboard, Stripes, Text (up to 24 letters) or Own picture (a black-and-white
  picture, QR code or logo). Light parts of the pattern become bright in the picture, and dark parts dark.
  **Density** (2–24), **Blur** (0–12) and **Invert** shape the pattern.
- **Pattern strength** (0.5–2): about 0.8 is subtle, 1.2 clear and 1.6 dominant.
- Needs an SDXL or SD 1.5 model. The pattern model (5 GB for SDXL) is downloaded on first use.

## 13. LoRAs

![LoRAs](screenshots/lora.jpg)

A LoRA is a small add-on (usually 20–400 MB) that teaches a model a style, a character or an object. The LoRA page
shows all installed LoRAs, sorted by family (SD 1.x, SDXL, SD 3.5, FLUX.1, Chroma, FLUX.2, FLUX 3, Krea 2 …). You can filter them by
family and search their names, trigger words and categories.

**The panel of a LoRA:**

- **Name**: the pencil gives the LoRA a name of its own in the app, see [Names in the app](#names-in-the-app).
- **Trigger words**: words that switch the LoRA on in the prompt. The panel shows where they come from (*from
  Civitai*, *from the training data*, *edited by you*). Click a word to copy it, **×** removes it and **+ add** adds
  one.
- **Category**: your own grouping, used by the search.
- **From its page**: what the LoRA's makers wrote on Civitai or Hugging Face: description, tags, version notes,
  licence and commercial use. It is read once, cached, and can be refreshed with the arrow button.
- **A newer version**: for a LoRA from Civitai, the page says when newer versions for the same base are there (it asks Civitai once per session); **Install** puts one beside the LoRA, with the version in its name.
- **Recommended settings**: strength, steps, guidance, sampler and clip skip, as given by the makers or worked out
  from their example pictures.
- **Prompts of its makers**: example prompts. **Try it** opens them in the strength comparison.
- **How to use it**: a short guide to getting good results with this LoRA.
- **Training data**: what the LoRA was trained on (resolution, pictures, epochs, steps, learning rate) and the tags
  used most often. Click a tag to add it as a trigger word.

### Compare strengths

![Compare strengths](screenshots/lora_compare.jpg)

**Compare strengths** (the tab at the top, or the button in the panel of a LoRA) makes the same picture with the same
seed at several LoRA strengths, for example `0, 0.5, 1` (0 = without the LoRA, up to 8 values between −2 and 3). A
**second LoRA** of the same family can be compared at the same time. **Model** offers the installed models the LoRA
fits; steps, guidance and size are the model's own. **Put them into the prompt** adds the trigger words, and an empty
seed means one random seed for the whole comparison. This shows quickly how strong a LoRA should be.

To use a LoRA, add it in the **LoRAs** section of a generate page and put its trigger word into the prompt.

### Which model a LoRA belongs to

A LoRA only works with the kind of model it was trained for. VulKara works this out when a LoRA is imported:

1. from its **structure**, the names and sizes of its layers;
2. where the layers leave a choice, or tell nothing, from its **metadata** (what the training tool wrote into the
   file);
3. then from its **source**: the base model Civitai names, or the `base_model` of a Hugging Face repository.

A LoRA that none of these tells is refused with a message; it is never filed as SDXL just in case. Where a family has
models of different sizes, the sub-base is kept as well: FLUX.2 [klein] 4B, [klein] 9B and FLUX.2 [dev] LoRAs are
kept apart (their layers have other sizes), and so are Wan 5B and 14B. The generate pages offer only LoRAs that fit the
chosen model.

When a LoRA is loaded, the engine also counts how many of its layers found their place in the model. Below 90 % the
job stops with a clear message (*The LoRA … does not fit this … model: only 62 % of its layers (…) found their place*)
instead of making a picture with a half-applied LoRA.

**Which LoRA files load**: LoRA, LoCon and DoRA files in the formats of the common trainers: kohya / OneTrainer,
ai-toolkit, diffusers / SimpleTuner and files saved by ComfyUI. Files in names the runtime does not read itself are
converted when they are loaded: FLUX.1 and Chroma LoRAs in ComfyUI's original block names, peft dumps, SDXL LoRAs of
ai-toolkit (`lora_transformer_`), files with mixed name styles, Qwen-Image 2.1 LoRAs of ai-toolkit (their fused MLP
layer is split in two) and Z-Image LoRAs in ComfyUI's or kohya's names (their fused attention layer is split in three;
with the MLX runtime as well, which also refuses a Z-Image LoRA below 90 %). LyCORIS **LoKr** and **LoHa** files are not supported yet with the Diffusers runtime: such a
LoRA stops the job with *LoKr/LoHa LoRAs are not supported yet*.

LoRAs of families the app can not run yet (for example HiDream, Lumina 2, HunyuanVideo) are shown on this page
and on the Models page under their family, but no generate page offers them.

Once, at the first start of a version with a better detection, VulKara checks all installed LoRAs and models again
(this needs the Diffusers runtime and waits for it otherwise). A LoRA filed under the wrong family or without its
sub-base, a Chroma checkpoint that was filed as FLUX.1, or a Z-Image LoRA whose label still says that no model can use
it, is corrected; each changed manifest is kept next to it as
`lora.json.bak` or `model.json.bak`. The changes are listed in the log.

### Bake LoRAs into a new model

**Bake into a new model …** (on the LoRA page, in the overview of a LoRA and next to *Compare strengths*, and on the
Training page when a LoRA is ready) makes a model of its own out of a base model and one or more LoRAs with their
strength. The new model needs no LoRA any more, works like any other model, and appears under Models with the LoRAs'
trigger words; when it is used, these words are put into the prompt as the LoRAs would have done it. Its card names
the base and the LoRAs it was made of. The base stays as it is.

- The new model is as large as its base (SD 1.5 about 2 GB, SDXL about 7 GB). Unchanged parts of a diffusers base
  (the text encoders, when no LoRA changes them) are linked instead of copied where the disk allows it.
- Baking needs about the base's size in free memory; the loaded model is unloaded for it, and the queue has to be
  empty. On a Mac with 16 GB SD 1.5 and SDXL fit; FLUX.2 [klein] 4B (about 10 GB) only with little else open. A
  model that does not fit is refused before anything is loaded, with the memory it needs.
- Compressed models (GGUF, FP8, NF4, Q4/Q8 files) can not take a LoRA baked in, nor can ComfyUI models: the list
  shows them greyed out with the reason. Import the base unquantized first.
- On an M2, baking a LoRA into SD 1.5 took 12 s; the baked model gives the same pictures as the base with the LoRA
  (mean difference 3.5 of 255, rounding at 16 bit).

**Export as one file**: the file icon on the card of a baked model (and of any SD 1.x or SDXL model in folder layout)
writes it as one `.safetensors` checkpoint in the original layout, where you choose. Other apps (ComfyUI, Automatic1111,
Forge) load it like any downloaded checkpoint. The queue has to be empty; an SDXL model needs about 7 GB of memory
and disk for it.

## 14. Training

![Training](screenshots/training.jpg)

Teaches a model a person, an object or a style from your own pictures, and produces a new LoRA.

1. **Name** the LoRA. A **trigger word** is made from the name (for example `paper_cranes_zqx`); you can change it.
2. **Model to train on**: SDXL (Diffusers runtime), FLUX.2 [klein], Krea 2, Z-Image or ERNIE-Image (MLX runtime).
3. **Pictures**: 10–30 good pictures are enough. Use **Add pictures** or **Add a folder**. With a folder, `.txt`
   files with the same name as a picture are used as its caption. Every caption starts with the trigger word.
   Describe in the captions what is *not* meant to be learned, such as background or clothing.
4. **Preset**: *Quick test* (100 steps), *Standard* (500), *Thorough* (1200). You can also set steps (10–5000),
   resolution (512/768/1024), rank (8/16/32) and learning rate.
5. **Start the training**. First every picture passes the content filter, as results do (*Checking the pictures*,
   with Allow nudity off no nudity at all); your pictures are only looked at, never changed or removed. If one does
   not pass, the training does not start and the panel names the pictures to take out. The captions and the trigger
   word are checked like a prompt. Then the panel shows the phase, step, loss curve and time left. The Mac stays
   awake, and generating is paused during the training.

When it is done, **Compare strengths** opens the new LoRA in the comparison. Rough times on an M2: SDXL about 2.5 s
per step at 768 px, FLUX.2 [klein] 4B about 15 s, 9B about 30 s, Krea 2 about 45 s; on the Mac mini M4 with 16 GB Z-Image Turbo about 17 s and ERNIE-Image Turbo about 21 s at 512 px.

**Z-Image**: Z-Image Turbo and Z-Image (Base) can be trained too. For Turbo a helper adapter (ostris'
`zimage_turbo_training_adapter`, Apache-2.0, 0.3 GB) is downloaded once into the helpers folder and checked; it keeps
Turbo's few steps during training. It is made for short runs (a person, an object, a style); very long runs can still
make Turbo lose them, so with more than *Standard* the note turns into a **!**. On a Mac with 16 GB the base is
trained in 4 bit (about 10 GB, no swap), from 24 GB in 8 bit.
**ERNIE-Image** (Turbo and Base) trains without a helper adapter, likewise in 4 bit on 16 GB (about 11 GB) and in
8 bit from 24 GB.

![Training with Z-Image Turbo](screenshots/training_zimage.jpg)

## 15. Models

**Recommended** starts with the Mac it runs on (for example *MacBook Pro (13-inch, M2, 2022) · 24 GB*); a model that
fits only streamed from the SSD shows *SSD streaming* with a **!**.

The Models page has five tabs: **Installed**, **Recommended**, **Add**, **Radar** and **Updates**. Downloads and imports run one after the
other and are shown at the top of the page with their progress. Models and LoRAs are only installed while the models
disk has at least 50 GB free; with less, the import is refused and says how much is free (the finders mark such cards
and do not install them). A download that gets no data for 3 minutes is stopped and tried once more; if it stalls
again, the import ends with a note to check the internet connection (files already complete are kept). A slow
download goes on as long as data keeps coming.

### Installed

![Installed models](screenshots/models.jpg)

#### Helper models

![Helper models](screenshots/models_helpers.jpg)

**Helpers** (or *All*, below the models and LoRAs) shows the small models the app's tools use, in a tint of their own,
each with a picture of what it does: the **content filter** (nudity and age estimate), **Restore** (LaMa fills
damage, DDColor colours), **pose and depth detection** (DWPose, Depth Anything), the **ControlNets** of every model
family, **Real-ESRGAN** for Upscale and the **photo tools** of Enhance. The count says how many of them are on this Mac.

- Each is downloaded when it is first needed anyway; **Download** fetches it ahead (useful before going offline).
- **Move to Trash** frees its space; it comes back the next time it is needed. The content filter is *Required*: it
  checks every result and can not be removed.
- Every helper is fetched at a fixed, checked version (commit and SHA-256), never a newer one unseen; one that was
  downloaded before is checked once.

**Installed** lists everything on this Mac, grouped by kind: **Image models**, **Video models** and **LoRAs**, each
group with its own tint and its count. *All / Models / LoRAs* and the search narrow the list. A model card shows its
architecture and the memory it needs, *needs about … GB RAM (calculated)*: the (i) next to it explains that this is
worked out from the model with its compression, plus room for macOS and other apps, a LoRA card the family (and sub-base) it is for and its trigger words, and a
*ComfyUI* or *Video* tag where it applies. The buttons on a card:

- <img src="icons/layers.svg" width="14" height="14" alt="LoRAs"> (models only): LoRAs for this model on Civitai or Hugging Face, see [LoRAs for a model](#loras-for-a-model).
- the arrow opens its source page on Hugging Face or Civitai;
- the pencil gives it a name of its own in the app, see [Names in the app](#names-in-the-app);
- **Show in Finder** shows its folder, and **Move to Trash** removes it (it can be put back from the Trash). A model
  that was added as a folder in place is only unlinked; its files stay where they are.

### Models copied from another Mac

An import decides for the Mac it runs on: the memory plan, whether an FP8 file is stored as 8 bit GGUF, the
compressed copies kept for later. A model folder copied from another Mac (for example imported on a Mac with 24 GB
and copied to one with 16 GB) was not imported here, so it does not run here: its card says *Imported on another
Mac* with a **!** that tells which Mac (by its memory), and a job, a bake or a training with it is refused with the
same advice. Two buttons on its card:

- **Import again** moves the copy to the Trash and imports the model again on this Mac from where it came from, under
  the same name: the file on this Mac (when it is still at the same place), the Hugging Face repository or the Civitai
  page. It is checked first; a model that can not be imported here (too large for this Mac) is left as it is.
- **Remove** moves it to the Trash.

Without its original file (a file that is not on this Mac, a baked model) there is only **Remove**: remove it and
import the model from its file under **Add**. Each import notes the Mac it was made on in `model.json`
(`imported_on`: an id made from the Mac, not its serial number or UUID, and its memory); older imports are told by
the memory their plan was made for.

**Incomplete models.** A model whose folder holds no weight files (an import that was cancelled, or files that were deleted) is marked *Incomplete – import again or remove* on its card, with a **!** that gives the reason; a job, a bake or a training with it is refused with a clear sentence instead of an engine error. **Import again** and **Remove** work as described above; without a known source there is only **Remove**. A model whose files are on a drive that is not connected is not flagged.

**Tight on memory.** Qwen-Image 2.1 (Diffusers) on a 16 GB Mac carries the tag *Tight on memory*: its memory plan includes the peak of reading a new prompt (measured about 12.3 GB, [Measurements](MEASUREMENTS.md) 7do), a little more than the plan leaves free. The **!** explains it, including the one-time conversion to 8 bit at the first start, which uses the swap. On 24 GB the same tag is calculated, not measured. Models imported earlier get the tag through the one-time library check at the first start of this version.

### Model families

| Family | Runtime | Notes | Model / pictures commercially |
| --- | --- | --- | --- |
| Stable Diffusion 1.5, 2.x | Diffusers | also inpainting checkpoints | yes / yes (Open RAIL, use restrictions) |
| SDXL, incl. Turbo, Pony, Illustrious, NoobAI | Diffusers | LoRAs of Pony, Illustrious and NoobAI are told apart from plain SDXL ones; also inpainting checkpoints (9 channels); a checkpoint file becomes a Diffusers folder once (at import, an older import on its first load), which needs less swap while loading on 16 GB | yes / yes (Open RAIL++) |
| Stable Diffusion 3.5 Medium / Large | Diffusers | | with conditions (below USD 1 million revenue) |
| FLUX.1 [schnell] / [dev] | Diffusers or MLX | also GGUF files | schnell yes / yes; dev no / yes |
| Chroma (Chroma1-HD, -Base, -Flash, fine-tunes) | Diffusers | true guidance with a negative prompt (two passes per step, so slower than FLUX.1; Chroma1-Flash needs 12 steps and no guidance – about 7 minutes per picture at 1024 px on an M2 with 24 GB instead of about 52); computed in float16 on M1/M2, about 40 % faster than bfloat16; safetensors and GGUF; single files take FLUX.1's T5 and VAE | yes / yes (Apache 2.0) |
| FLUX.2 [klein] 4B / 9B, FLUX.2 [dev] | Diffusers; [klein] also MLX; [klein] 4B also as a ready-made MLX package in 4 bit (text to image) | image to image takes the picture as a reference; LoRAs kept apart by size | 4B yes / yes; 9B and [dev] no / yes |
| Qwen-Image (and its 2512 update) | Diffusers | GGUF files or the repository; true guidance | yes / yes (Apache 2.0) |
| Qwen-Image 2.1 | Diffusers (diffusers 0.41, Settings → Runtimes → Update); a self-import also MLX from 36 GB (text to image; computed, not measured) | GGUF files or the repository; generates and edits | no / no (Qwen Research License) |
| Z-Image (Z-Image-Turbo, Z-Image Base, fine-tunes) | Diffusers; the repository also MLX (text to image); Z-Image Turbo also as a ready-made MLX package in 4 bit (text to image) | Turbo: 9 steps without guidance; Base: about 30 steps with guidance 3–5 and a negative prompt (the name or Civitai's base model tells which; guidance up to 1 is off); safetensors (also FP8) and GGUF, single files get the Qwen3 text encoder and VAE from the Turbo or Base repository; image to image and inpainting with Diffusers. Tested on an M2 with 24 GB: Turbo about 5½ minutes per picture at 1024 px with MLX (8 bit), 6½ with Diffusers; Base about 33 minutes at 30 steps with guidance (MLX); LoRAs in kohya and ComfyUI names in both runtimes | yes / yes (Apache 2.0) |
| Krea 2 | MLX | | with conditions (below USD 1 million revenue, content filter required) |
| FLUX 3 Image Klein (distilled, Base) | MLX (flux3-mlx) | Black Forest Labs' repository (18.9 GB download, about 19 GB RAM) or VisualInference's MLX repositories in 6 bit (8.4 GB, runs on 16 GB Macs) and 8 bit (9.6 GB); distilled: 16 steps without guidance, Base: 50 steps with guidance 3.5; image to image takes the picture as a reference; LoRAs in Black Forest Labs', diffusers and kohya names; about 6 minutes per picture at 1024 px on an M2 with 24 GB | no / with conditions (below USD 5 million revenue, content filter and AI disclosure) |
| Ideogram 4 | MLX | refuses nudity by itself | no / no |
| Anima | ComfyUI | | no / yes |
| Lumina 2 (NetaYume, Neta Lumina) | ComfyUI | the system prompt the model expects goes before the prompt by itself (the anime fine-tunes use their own); about 30 s per step at 1024 px on an M2 with 24 GB | yes / yes (Apache 2.0) |
| ERNIE-Image (Turbo, SFT) | MLX | strong on text in pictures, posters and comics; Turbo 8 steps without guidance, about 6 minutes per picture at 1024 px (4 bit) on an M2 with 24 GB; its own prompt enhancer on request (option Prompt enhancer next to Generate, 7.7 GB downloaded once); text to image | yes / yes (Apache 2.0) |
| Fibo 2.0 Edit Turbo (also Dev) | ComfyUI; MLX (8 bit) | Bria AI's 8B model; Qwen3-VL 4B reads the prompt and the picture (8 bit, on the CPU), the transformer in 8 bit, computed in float16; edits a picture by instruction (Image to image), only inside a mask (Inpainting, AI Canvas) and paints new pictures, 4 steps without guidance (Dev: 50 steps, guidance 5, two passes per step: about an hour per new picture, two per edit): about 6 minutes per edit and 3 per new picture at 1024 px on an M2 with 24 GB; an edit needs about 14.5 GB, so not for 16 GB Macs; there the MLX version runs (mflux-community's 8 bit files: about 11 GB, the text encoder only for the prompt, about 7 minutes per edit); up to four pictures together (More pictures), LoRAs in diffusers' or ComfyUI's layout (each runtime gets its own, converted once) | no / no (CC BY-NC 4.0) |
| MOSS-Image (also the 8-step DMD version) | ComfyUI | text in pictures (English and Chinese), posters and layouts; Qwen 3.5 9B reads the prompt (4 bit, on the CPU), the transformer in 8 bit, computed in float16 (sizes up to 2048 px); the maker's settings: 50 steps, guidance 3, layer 22 skipped in the negative branch, about 48 s per step at 1024 px on an M2 with 24 GB (40 minutes per picture); the 8-step version without guidance about 4½ minutes; 8.4 GB at most on 16 GB; text to image, image to image and LoRAs; layouts as JSON (chapter 3) | yes / yes (Apache 2.0) |
| Ming-Image 0.2 Design | ComfyUI | inclusionAI's 6B model for design, posters and text in pictures; Ling-mini-2.0 reads the prompt (W4A8, 12.8 GB), the image part in 8 bit (Comfy-Org's files; an image part you import yourself, GGUF too, gets the same text encoder and VAE); the maker's settings: 12 steps, guidance 1, Euler; 1024 px on 16 and 24 GB, 2048 px from 32 GB; about 21.5 s per step at 1024 px on a Mac mini M4 with 16 GB (about 7 minutes per picture), where the text encoder may use the swap; text to image and image to image, no LoRAs | yes / yes (MIT) |
| AuraFlow, Pony V7 | ComfyUI; the repository Diffusers | on ComfyUI the transformer as GGUF (Pony's Q8_0 / Q4_0); prompts padded to 768 tokens as in Pony's workflow; about 50 s per step at 1024 px on an M2 with 24 GB; the repositories (fal/AuraFlow-v0.3, purplesmartai/pony-v7-base) on Diffusers, there 8 bit on 16 GB; LoRAs for ComfyUI work on both | with conditions (Pony License) |
| Wan 2.2 5B / 14B (video) | ComfyUI | from a start picture | yes / yes (Apache 2.0) |
| LTX-2.3 (video with sound) | MLX (ltx-2-mlx) | dgrauet's 4 bit MLX files (20.5 GB) and Gemma 3 12B as a helper model (8.1 GB); from the prompt or a start picture, 1–5 s at 24 fps, distilled to 8 + 3 steps; about 5 minutes for 2 s and 10 for 5 s at 896 × 512 on a Mac mini M4 with 16 GB, 9.6 GB at most | with conditions (below USD 10 million revenue) |
| LTX-2.5 (video with sound) | MLX (ltx-2-mlx) | dgrauet's 4 bit MLX package (30.2 GB, gated: accept the licence on Hugging Face, access token), the text encoder Gemma 4 inside; from the prompt or a start picture, 1–20 s or Automatic, 24 or 30 fps, up to 720p, distilled to 8 + 3 steps; about 5 minutes for 2 s, 8–10 for 5 s and 35–52 for 20 s (768 × 512 to 704 × 704) on a Mac mini M4 with 16 GB, 9.7 GB at most | with conditions (LTX-2.x Community License, below USD 10 million revenue) |

The Licenses page has the full terms. *Preferred runtime* in Settings decides between Diffusers and MLX where both can
run a model.

### Names in the app

The pencil on a card (and in the LoRA panel) gives a model or LoRA a name of its own, for example
*Juggernaut XL – photos* for `JuggernautXL_v7_f8_SDXL`. Only the app uses this name, in the model lists, the job bar,
the history and the large view. The folder and its files keep their names, so jobs, the history and *Use these
settings* still find the model. The card shows the folder's name below the new one, and the search finds both
names. Leave the field empty and save to bring back the folder's name. The name is kept as `display_name` in the
model's `model.json` (`lora.json` for LoRAs), so it is not lost when the app is installed again.

### LoRAs for a model

![LoRAs for a model](screenshots/lora_finder.jpg)

<img src="icons/layers.svg" width="14" height="14" alt="LoRAs"> on a model's card lists LoRAs made for that model on Civitai or Hugging Face, the most downloaded first.
**Find LoRAs** above the cards does the same without picking a model first. The list follows the model's base: a
Pony or Illustrious checkpoint gets Pony or Illustrious LoRAs (taken from what Civitai says about the checkpoint, or
from its name), a FLUX.1 [dev] model gets FLUX.1 [dev] LoRAs, a FLUX.2 [klein] 9B model gets [klein] 9B LoRAs. The menu
next to the source switch picks another base, and the search field (Return) narrows the list.

Each card shows a preview, the makers, the base, downloads, likes, trigger words, the size and a line on the licence.
**Install** puts the LoRA into the downloads at the top of the page; it then appears under LoRAs and on the LoRA page.
For a Hugging Face repository with several files, the menu on the card picks the file. For a Civitai LoRA or model with several versions, the **Version** menu picks one (name, base, date; *for another base*, *installed*); picture, trigger words and size follow it. A second version of one that is installed goes beside it, with the version in its name. Some LoRAs need an access token
or a licence accepted on their page; the card says so. The arrow opens the LoRA's page in the browser.

While nudity is not allowed (Settings → Content), LoRAs and pictures for adults are left out: those Civitai marks as
adult or tags or names so, and Hugging Face repositories tagged *not-for-all-audiences*. With nudity allowed, previews
marked as adult are blurred until clicked. The lists are read from the public pages of both sites without a token and
kept for ten minutes; a search sends nothing but the base and the search words.

### Finding models

![Finding models](screenshots/model_finder.jpg)

**Find models** above the cards searches Civitai or Hugging Face for whole models made from a base model: checkpoints
on Civitai, fine-tunes on Hugging Face (a repository in diffusers' layout is taken whole, else the checkpoint file at
its top; the menu on the card picks another file). The menu next to the source switch picks the base, sorted into the
main model groups (Stable Diffusion, SDXL, FLUX, Qwen-Image, Z-Image, Krea · Ideogram · ERNIE, Anima · Lumina · Pony V7, Wan); the LoRA list
uses the same groups. *Any base model*, the first entry and where *Find models* starts, searches all of Civitai or Hugging Face without a base; the search words narrow it. ControlNets, IP-Adapters, upscalers and LoRAs that Hugging Face also lists as fine-tunes are
left out. *File formats* above the cards explains what bf16, fp8, GGUF, fp32, NF4 and the like mean on a Mac, and how
the import handles each.

The cards are the same as for LoRAs: preview, makers, base, downloads, likes, size and licence. The import's check runs for
each card and adds the memory the model needs; a model too large for this Mac's memory is marked *SSD streaming*
(the orange **!** explains it): it runs streamed from the SSD, slower, at full quality. **Install** puts the model into
the downloads at the top. Adult content is handled as for LoRAs.

### Recommended

![Recommended models](screenshots/models_recommended.jpg)

**Recommended** lists tested models, with the smallest Mac they fit on (*Mac with … GB RAM*; for some packages the
smallest Mac they were tested on) compared to this Mac's memory and their download size. A model that needs more memory than the Mac has is marked so:

| Group | Models |
| --- | --- |
| **Base models** | Stable Diffusion 1.5 (+ Inpainting), SD 2.1, SDXL 1.0 (+ Inpainting), SDXL Turbo, SD 3.5 Medium / Large, FLUX.1 schnell (4/8 bit), Chroma1-Flash (fast), Z-Image-Turbo, ERNIE-Image-Turbo, MOSS-Image, Ming-Image 0.2 Design, Fibo 2.0 Edit Turbo, FLUX.2 [klein] 4B / 9B, FLUX.2 [klein] 4B (MLX, 4 bit), Z-Image Turbo (MLX, 4 bit), LTX-2.3 / LTX-2.5 (video) |
| **Community models** | GonzaLomo Chroma, DreamShaper 8, Realistic Vision 5.1, Counterfeit, DreamShaper XL Turbo, Juggernaut XL v9, RealVisXL V5.0, Animagine XL 4.0, NoobAI-XL 1.1, JANKU Illustrious XL, Anima Turbo, NetaYume Lumina v4, MOSS-Image 8-step (DMD) … |
| **Explicit models** | only listed when nudity is allowed in Settings |

Some models need an access token (Settings → Access tokens) or a licence accepted on their Hugging Face page. The
row says so and links to the page. Accepting the licence is up to you; the app never does it for you.

**MLX packages in 4 bit**: *FLUX.2 [klein] 4B (MLX, 4 bit)* and *Z-Image Turbo (MLX, 4 bit)* are ready-made 4-bit
packages from mflux-community (Apache 2.0) for the MLX runtime. They download 4.6 and 5.9 GB instead of the full
models, nothing is converted on the Mac, and they fit a 16 GB Mac. They make pictures from text only, as the tag *Text
to picture only (MLX)* and its **ⓘ** on the card say: Image to image, Inpainting and the AI Canvas do not offer them,
and a job with a picture to start from, a mask, references or a control picture stops with a note. For those, install
the full model next to the package. On a Mac mini M4 with 16 GB (MEASUREMENTS 7dk) klein
4B installed in about 50 s and made a 1024 px picture in 49 s (the first one 62 s, with loading), using 7.0 GB at
most; Z-Image Turbo installed in about 55 s and needed 145 s per picture (the first one 155 s), 8.3 GB at most. Per
step they are as fast as the full models on MLX; what they save is the first start: Z-Image Turbo's first picture came
70 s sooner than from the full 16-bit repository.

### Add

![Add a model](screenshots/models_add.jpg)

**Add** imports a model or LoRA that is not on the list:

| Source | Input |
| --- | --- |
| **Hugging Face** | repository, e.g. `stabilityai/sdxl-turbo`, optionally one file in it (`.safetensors`, `.gguf`) |
| **Civitai** | the model's page URL (with `modelVersionId` for a specific version); `.safetensors` and `.gguf` files |
| **File** | a `.safetensors`, `.gguf` or `.ckpt` file on the Mac |
| **Folder** | a model folder in diffusers layout, or a model folder of this app. It is used in place and not copied. |

**Check** shows, before anything is downloaded, what the model is (model or LoRA, architecture), the download size, how
much memory it needs, whether it will be compressed, whether its licence has to be accepted first, and the trigger
words of a LoRA. A Hugging Face repository without a complete model (no diffusers layout, only single files such as
GGUF quantizations) answers with the list of its model files and their sizes; a click on a file checks that one.
**Download** (Hugging Face, Civitai) or **Import** (file, folder) then starts it; the name field and the compression
menu next to it are optional.

Qwen-Image 2.1 is marked *Research only* at the check and on its card; the **!** next to it says that its licence
(Qwen Research License) allows research and evaluation only: neither the model nor its pictures may be used
commercially. Downloads from Hugging Face do not use Xet, Hugging Face's newer transfer: with it a download stood
still for 26 minutes on the Mac mini, without it the two MLX packages (9.8 GB) came in 2:14 min (MEASUREMENTS 7dk).

For a Civitai link the check also lists the model's versions: the menu checks another one, and versions this Mac can not run are greyed out with the reason.

**From a Hugging Face page**: a `vulkara://import/hf?repo=owner/name` link (from 0.11.0, e.g. "Use this model"
on Hugging Face once VulKara is listed there) opens Add with the repository filled in; it is checked only when you click Check and downloaded
only when you click Download. If the form already holds something else, VulKara asks before replacing it; while an
import runs, the link is not taken (a note says so). Any other link is ignored.

What happens on import:

- **Names**: without a name of your own, a file import is named after the file, which often tells the variant
  (`flux1-schnell-Q4_K_S`). A file with a generic name (`model.safetensors`, `pytorch_lora_weights.safetensors`,
  `adapter_model.safetensors` …) is named after its Hugging Face repository instead.
- **Files already there**: text encoders, VAEs and other parts that another installed model already has (the same
  file, the same size) are linked or copied from there instead of being downloaded again. A single-file Chroma
  checkpoint, for example, takes FLUX.1's T5 text encoder and VAE.
- **Memory planning**: the importer works out how much memory the model needs at most (*needs about … GB RAM* on its card) and
  compares it with this Mac's memory minus the reserve (Settings → *Memory kept free*). When it does not fit,
  **Compression** stores large parts in 8 or 4 bit; when even that is not enough and the model allows it, the model is
  marked for SSD streaming (see below). A model that still does not fit is marked *Needs more memory than this Mac
  has*, and **Import anyway** imports it all the same.
- **In stages**: before streaming, a model that does not fit beside its text encoder runs in stages: a new prompt is
  encoded with the text encoder alone (the model is not in memory meanwhile), then the model is loaded in 8 bit and
  makes the picture. A prompt from the prompt cache needs neither step. Qwen-Image 2.1 on a 16 GB Mac runs like this:
  about as fast as streamed in 16 bit (1 830 s instead of 1 700–1 860 s at 1024 px with 40 steps), with less memory
  and without reading about 380 GB from the SSD per picture. *Always* under Settings → Engine → *Load large models
  piece by piece from the SSD* streams in 16 bit instead.
- **In 4 bit**: before streaming, a model that does not fit in 16 or 8 bit keeps its denoiser in memory in 4 bit
  (compressed once in a process of its own and cached; the first picture takes a few minutes longer). On the 16 GB
  Mac mini FLUX.1 dev ran at 768 px in 18.9 s per step instead of 34.4 s streamed, FLUX.2 [klein] 9B in 17.0 instead of
  22.3 s, without reading from the SSD; at 1024 px both as fast as streamed. *Always* streams in 16 bit instead.
- **SSD streaming**: a 16 bit model that does not fit into memory can run anyway: its denoiser is written once, block
  by block, into the *SSD streaming cache* (about twice the model's size, in the model's folder or in the folder set in
  Settings), and while a picture is made each block is loaded right before it runs. It is slow, as every step reads the
  whole denoiser from the SSD, but it runs where nothing else fits. A fast internal SSD is much quicker than an external
  disk. When the text encoder alone leaves no room (Qwen-Image 2.1 on a 16 GB Mac), it is compressed once (to 8 bit; to 4 bit only where even that does not fit) and
  cached; the first picture takes several minutes longer for that. On a 16 GB Mac the memory peak of Qwen-Image 2.1 (measured: about 12.3 GB at 768²) comes while a new prompt is encoded, when the 8 bit text encoder is loaded, not while the picture is made (about 10.7 GB); the one-time compression loads the 16 bit weights in a separate process and may use the swap for a while. What the text encoder makes of a prompt is kept on disk (`prompt_cache` in VulKara's data folder, up to 2 GB, the least used go first): the same prompt again, also after a restart, needs no text encoder. GGUF files (and FP8 files, which become GGUF on
  import) stream too: the first time, the file is unpacked into the streaming cache, which takes a few minutes and
  as much disk space as the 16 bit model.
- **MLX hands over to Diffusers**: the MLX runtime can not stream. When it has too little memory for a FLUX.1,
  FLUX.2 [klein] or Z-Image model (e.g. FLUX.1 [dev] on a 16 GB Mac), the job goes on with Diffusers, which streams it
  from the SSD; later jobs on that model go there directly. The job tile says so while it runs, its pictures carry an
  **ⓘ** that shows it when the pointer is on it, and the large view and the history show it as *Note*. Krea 2, which only MLX runs, frees its text encoder
  after reading the prompt on a small Mac: it fits 16 GB, and a new prompt loads the model again. That takes about
  12 seconds, as the 4 bit model is saved once next to it (`mlx_q4` in the model's folder, about 9 GB) on the first
  start, when the disk has room. Z-Image, ERNIE-Image and FLUX.2 [klein] on MLX are saved the same way on their first
  start (`mlx_q8` or `mlx_q4`; Z-Image Turbo 8 bit about 10 GB, klein 4B 4.3 GB): later starts read only that
  (Z-Image Turbo on a Mac mini M4: 10 instead of 30 GB, the first picture 188 instead of 214 seconds).
  A self-imported Qwen-Image 2.1 runs over MLX only where it fits: from 36 GB, in 4 bit, with its text encoder freed
  after the prompt (about 26.5 GB at most with the 3 GB it measurably needs above its plan; computed, not measured).
  On 16, 24 and 32 GB it stays on Diffusers as before,
  and the job says *Too large for MLX on this Mac: continuing with Diffusers*; on a Mac mini M4 with 16 GB a 768 px
  picture with 8 steps took 6:41 min there (MEASUREMENTS 7dk). Over MLX it makes pictures from text; edits with a
  picture stay on Diffusers. A LoRA that MLX can not apply sends the job to Diffusers too (*MLX cannot apply this
  LoRA: continuing with Diffusers*).

  ![Note in the history: made with Diffusers instead of MLX](screenshots/history_note.jpg)

### Radar

![Model radar](screenshots/models_radar.jpg)

**Radar** shows newly published image models and says for each what VulKara would do with it. It is off until you
switch it on (**Turn on** in the tab, or Settings → Privacy). Then it looks once a week, a few seconds after the start
and never while pictures are made; **Look now** asks at once. It reads public lists only:

- **Hugging Face**: the newest and the trending text-to-image models in diffusers, single-file, GGUF or MLX form.
  LoRAs and adapters are left out; fine-tunes and quantizations of a model are counted on it (*3 derivatives*) instead
  of being listed one by one.
- **Comfy-Org** on Hugging Face: their repositories with a diffusion model.
- **mflux**: the new models in its release notes on GitHub.
- **Civitai**: checkpoints on a base model VulKara does not know yet (one card per base, no mixes of known families;
  without adult content when nudity is not allowed in Settings).

The tab opens with an explain card: what the radar is, the three steps (*Look*, *Check*, *Import*), when it last
looked, **Look now** and a legend of all stages. Below it every model has **one entry**, even when it lies in several
places (at the maker, at Comfy-Org, in mflux or on Civitai; copies by other accounts are only counted, not listed).
An entry shows the name, the stage, *Installed* when you have the model, one sentence on what the stage means for you,
a line of facts (family, licence, number of sources or copies) and the buttons **Info**, **Check** (where it applies)
and **Import…**. A click on the name opens the info as well. **Check** appears only on models that are not yet recommended and whose maker's repository has the Diffusers layout, never on copies; for a recommended model **Import…** fills in the recommended repository. The stages:

| Stage | Meaning |
| --- | --- |
| **Recommended, measured on 16 GB** | in Recommended and measured on a 16 GB Mac |
| **Recommended, tested on 24 GB** | in Recommended, tested on a 24 GB Mac |
| **Family runs, this model untested** | after **Check**: the import would take it; the result has its memory plan |
| **The runtime can run it, VulKara not yet** | a family VulKara does not run yet, or a Comfy-Org or mflux novelty without a VulKara family |
| **Not supported** | after **Check**: the reason the import gave |
| **Unchecked** · family | the tags or the base model name a family, nothing was checked yet |
| **Unknown** | no family can be told |

A name or a tag alone never makes a model "runs": at most *Unchecked*. **Check** (Hugging Face models in the Diffusers
layout, not yet recommended) runs the import's check without downloading anything: it reads the file list and the
headers of the model files (a few small requests) and sets *Family runs* or *Not supported*; the result is kept. When
the check itself fails (no connection, a licence not accepted), the entry shows the error and keeps its stage. Civitai
entries have no check (it would need a download).

**Info** opens a window of its own, like the large view of a picture in the History, not a web page: the name and the
stage, *What does this mean for you?*, *What it is about* (a short text from the model card, read when the window
opens and then kept; the section is missing when it cannot be read), a table of facts, *Where it lies* (every
source with its kind and name, plus the number of copies by other accounts), *Result of the check with VulKara* once
there is one, and the buttons **Check**, **Import…** and **Close**. **Import…** brings the main window to Models →
Add with the model's name filled in; nothing is downloaded until you start the import there. **Check** in the window
checks the entry in the list. A model you installed is marked *Installed*. Entries stay for 60 days. The tab shows when
it last looked. Without a connection the last list stays and the tab says that the last run found no connection. On a
Mac mini M4 the first run took about 4 seconds and found 59 models.

![Radar info window](screenshots/radar_info.jpg)

The table of facts shows *Family* (or *not assigned yet*), *Format* (for example *single file*, with the library tag), *Size*, *Licence*, *Access*, *Found* and *Pipeline*. *Size* is read from Hugging Face or Civitai when the window opens and kept for 30 days: for Hugging Face and Comfy-Org it is the whole repository (all files together; what VulKara would download shows **Check**), for Civitai the download of the newest version, for mflux there is no size. Each source has a link (**Open on Hugging Face**, **Open on Civitai**, **Open the release on GitHub**) that opens in the browser. For a model the runtime can run but VulKara not yet, the sentence under *What does this mean for you?* says why (a ComfyUI package from Comfy-Org, an mflux version, or a family VulKara knows but cannot run yet).

**Report a test** helps the project learn what works: choose the *Result* (*Runs* or *Does not run*) and what you ran it with (*Run with*: VulKara, ComfyUI or mflux), optionally the *Time per picture* in seconds and a note (up to 300 characters). The window shows the English text that goes to GitHub, line by line. **Open on GitHub** (enabled once result and runner are chosen; until then a line below it says so, and the form starts on its first choice) opens a prefilled issue in the browser; nothing is sent until you submit it there (a GitHub account is needed). The text holds the model, the source link, the stage, your answers, the Mac's name, chip and memory, the macOS and VulKara versions, but no paths, no user name and no log.

How far the radar looks back: the Hugging Face list of new models holds every text-to-image upload, LoRAs included (about 60 a day in December 2026), so the radar reads about the last 8 days of it, and new GGUF files (few LoRAs) for several weeks. *Recommended, tested on 24 GB* is green like *measured on 16 GB*, but outlined. When you check a model in the list, an open info window of it shows the result at once.

### Updates

![Model updates](screenshots/models_updates.jpg)

**Updates** lists installed models, by the name the app shows for them, that have a newer version where they came from; the tab shows how many and when it last checked. It is on by
default (Settings → Privacy) and checks once a day a few seconds after the start and after each import (then only the new model), never while
pictures are made or something is installed; **Check now** asks at once. The first time you open the tab, a note says
what is asked and links to the setting.

- **Hugging Face**: a model counts as updated only when one of its model files has changed in the repository: the
  import (from 0.11.6) records the repository's version and the checksums of the model files, and the check compares
  them. A changed description is no update. Single-file imports from before compare the checksum they recorded,
  unless the file was converted on import (an FP8 file stored as GGUF): its checksum is the converted file's. Such
  imports and older folder imports have nothing to compare and are listed under *Cannot be checked*, as are models in
  a gated repository that answers without a token and pages that were removed.
- **Civitai**: a newer version of the same model (SafeTensor or GGUF), also for a file imported from disk that the
  checksum lookup matched on Civitai.

**Update** imports the newer version like any import (memory plan, compression, the 50 GB rule) under the name
*Name (date)*; the old model stays. Once that import has finished, the old model is no longer offered this version, and VulKara asks whether to remove the old model: OK
moves it to the Trash, Cancel keeps both. **Hide** hides this version; a later one shows again. LoRAs have their own
check on the LoRA page.

## 16. History

![History](screenshots/history.jpg)

Every finished job, newest first, with all its settings. A picture that is no longer where it was saved (another
drive, a moved folder) is found again by its name in the history's `pictures` folder or the pictures folder; the
history then keeps the new path (results and favourites; the file before is kept as `entries.jsonl.before-repair-<date>`).

- **Search** finds words in prompts, model names and labels.
- **Select**: click selects one entry, ⌘-click adds or removes one, ⇧-click selects a range, ⌘A selects all and
  Esc clears the selection.
- **Open**: double-click, ↩ or Space opens the large view.
- **⌫** moves the selected entries **to the Trash**, files included, after a confirmation.

The panel of a single entry shows the picture large (up to half the window wide; a portrait picture only as high as a square one), and below it, in the left third, all its
buttons one under the other: **Favourite**, **Save as**, **Show in Finder**, **Share** and **Copy picture** for each picture, then
the three buttons of the entry. Beside them, behind a line, are the settings, then the prompt and the negative prompt under headings of their own. They stay
there while the large view is open. **Run time** tells how long the job ran, loading included, and its seconds per step
(entries from 0.7.10 on): a picture much slower than the ones before stands out.

- **Use these settings** puts prompt, model, style, size, seed, LoRAs and all other settings back into the page the
  job came from. The model is found again even when its folder has moved.
- **Remove entry** takes the entry out of the history; the files stay.
- **Move to Trash** removes the entry and moves its files to the macOS Trash.

**Share** opens macOS's share menu: Mail, Messages, AirDrop and every app that offers itself there, such as WhatsApp
or Telegram. **Copy picture** puts the picture on the clipboard, to paste it into any app, also Signal or Threema.

The history is kept in its own folder, which can be changed in Settings.

### Favorites

![Favorites](screenshots/favorites.jpg)

Every picture has a small **heart** in its upper left corner, in the results of the pages and in the history. It
shows when the pointer is over the picture; a click marks the picture as a favourite and the heart stays, filled.
Another click takes the mark away. When a job made several pictures, each one is marked on its own; in the panel of
the history every picture has its own **Favourite** button.

The **Favorites** page, an entry of its own in the *Library* of the navigation rail, shows only the marked pictures, newest first, and works like the history:
search, selection, the large view and the panel are the same. A picture whose heart is cleared leaves the page.
The marks are kept with the history, so a removed entry takes its favourites with it.

## 17. Tips & tricks

![Tips & tricks](screenshots/tips.jpg)

**Tips** in the navigation collects prompt help and guidelines: how a prompt is built, believable anatomy (hands,
faces, eyes, poses), details and materials, lighting, working with LoRAs, popular helpers, and what each model type
wants (prompt style, steps, guidance, negative prompt yes or no, sizes) from SD 1.5 to Wan 2.2 video, ERNIE-Image,
MOSS-Image, Ming-Image, Fibo 2.0, FLUX 3, Anima, Lumina 2 and AuraFlow (Pony V7).

- **For your model** comes first: the tips for the model chosen on the Text page.
- **Search** finds tips that contain all the words typed.
- Example prompts have a **copy** button. Small pictures show what a tip does, each row with one prompt and seed: a
  short against a detailed prompt (hands, eye, hair, a teapot, a street at night, skin), a LoRA at the weights 0, 0.5,
  1 and 1.5 (from no effect to a picture that falls apart), and a pose picture with the result without the pose and
  with it at the weights 0.5 and 1. Under *General*, one prompt on five model types, and one model at five guidance
  values, four seeds and four step counts. Every model type has a pair of its own: a plain prompt against the tip's
  prompt with the same seed. The **ⓘ** next to a picture shows its prompt, the button next to it copies it.
- The example pictures carry the EU icon *AI GENERATED*, small, in their lower right corner.
- A click on a picture opens it large; ← and → step through the pictures of the same tip, Esc or a click beside it
  closes it.
- **Sources** at the end of the list collects the public sources on the internet the tips come from (written in our
  own words, no claim to completeness); the tips themselves do not name them.

## 18. The large view

![Large view](screenshots/viewer.jpg)

Clicking a result opens it in a **window of its own**; a see-through band along the bottom of every such picture says
so ("Click to show preview"; in the remote web UI "Click for the large view"). Several large views can be open at a time; going back to the
main window closes them all. When the app is in full screen, the large view opens as a window over it in the same space (instead of a full-screen space of
its own without a title bar), so it never hides the app out of reach.

- **←/→** (or the arrows at the sides) go to the previous or next picture of the same page.
- **Zoom**: ⌘-scroll, pinch, **⌘+** / **⌘−** / **⌘0** over the picture or its small controls; dragging, Space-drag or the
  middle mouse button move it. The next picture opens fitted again.
- The **×** in the upper right corner, or **Esc**, closes the window; it has its own close button because a window
  over a full-screen app has no title bar.
- The side panel holds only buttons; prompt and settings are in the history.
- **Save as**, **Show in Finder**, **Share** (macOS's share menu) and **Copy picture** (onto the clipboard).
- **Use these settings**: prompt, settings and seed back into the form.
- **Image to image**, **Inpaint**, **Image to video**, **Upscale** send the picture to that page of the main window (Image to video opens the Video page).

## 19. Settings

![Settings](screenshots/settings.jpg)

### Runtimes

| Runtime | Size | Runs |
| --- | --- | --- |
| **Diffusers (Apple GPU)** | ~0.9 GB | SD 1.x/2.x, SDXL, SD 3.5, FLUX.1, Chroma, FLUX.2, Qwen-Image and Qwen-Image 2.1, Z-Image, GGUF and FP8 files, LoRAs, ControlNet; also the importer, pose detection, photo restoration and the content filter. Qwen-Image 2.1 needs diffusers 0.41: a runtime installed before that says so and gets it with **Update** |
| **MLX** | ~1 GB | FLUX models and Z-Image (as a repository, text to image), usually faster and leaner; Krea 2, Ideogram 4, FLUX 3 Image Klein and Fibo 2.0 for 16 GB Macs; ready-made 4-bit packages of FLUX.2 [klein] 4B and Z-Image Turbo (text to image only); a self-imported Qwen-Image 2.1 from 36 GB (computed, not measured) |
| **ComfyUI** | ~1.5 GB | optional: Anima, Lumina 2, Pony V7, MOSS-Image, Ming-Image, Fibo 2.0, Wan video, upscaling |

Each runtime is a separate Python environment in the runtimes folder. **Update** installs it again with the packages
this VulKara version was tested with — every package at a fixed version, so a new release of one of them can not
break it; this also mends a runtime that got a broken package. After an app update, VulKara does this by itself at
the first start when the new version brings another set. **Remove** deletes the runtime; the models stay where they
are.

#### Update check

Once a day (Settings → Privacy, on by default), a few seconds after the start and never while something is generated or installed, VulKara asks
pypi.org and GitHub for newer versions of each installed runtime's key part: diffusers for Diffusers, mflux for
MLX, ComfyUI itself for ComfyUI. **Check now** asks at once; the last result is kept and shown when the page opens.

- *Update available: diffusers 0.41.0 → 0.42.1*: **Update** installs that version. A small dot on the Settings
  icon says that there is one.
- *Up to date (…)*: nothing to do.
- An update only goes as far as the versions this VulKara version was tested with. A newer release is mentioned (*…
  is released; this VulKara version uses …*) and comes with an app update, once it has been tested.
- *could not check*: no connection or the server did not answer; nothing is wrong with the runtime.

No token is sent and nothing about your files; only the public version lists are read.

#### App updates

Every 15 minutes, with the same setting and never while pictures are made (and **Check for update** on the Changelog page, or **Check for Update…** in the app menu and the menu bar menu, which opens that page and checks at once) VulKara asks GitHub for its newest
release. When there is a newer one, a card in the corner says so: **Update and restart** downloads it, checks it
(the SHA-256 checksum GitHub lists for the file, the version inside, the Developer ID signature of the VulKara releases
and Gatekeeper) and puts it in place of the app once VulKara has quit; then the new version starts. **What's new** opens
the release notes, **Later** hides the card until the next version. The title row of every page shows the version
(*v0.7.9*, a click opens the Changelog) or, with a newer one, *Update to version … available!*: a click brings the
card back. If something still runs (pictures, downloads, a training, a
runtime install, a picture description or a model export), the card lists it and offers **Update afterwards** (VulKara
updates and restarts as soon as it is done; **Don't wait** takes that back; meanwhile no new work starts) or **Stop and update now** (asks first; a
runtime being installed still finishes). It updates only an app in a folder it may write to (in Applications, not started from the disk image). Installed
with Homebrew? It works the same; `brew upgrade --cask vulkara` does too.

### Folders

| Folder | Default | Note |
| --- | --- | --- |
| Models | `~/VulKara/models` | |
| LoRAs | `~/VulKara/loras` | |
| Pictures and videos | `~/VulKara/images` | New results go here; earlier ones stay where they are. |
| History | app data folder | A new folder gets a copy of the current history. |
| Helper models | `~/VulKara` | ControlNets, pose and depth detection, content filter; downloaded when first needed. |
| Runtimes | app data folder | After a change, the runtimes are installed again in the new folder. |
| SSD streaming cache | in each model's folder | The blocks of models loaded piece by piece from the SSD (about twice the model's size). One folder per model is made here. On a fast internal SSD streaming is quicker than on an external disk. |

All folders can be on an external drive. **Choose** opens the macOS folder dialog, the only way to set a folder;
**Default** returns to the standard folder.

### Engine

- **Preferred runtime**: for models that both Diffusers and MLX can run. The choices are Automatic, Diffusers and
  MLX.
- **Compression of imported models**: When needed, Never, 8 bit or 4 bit. This applies to new imports.
- **Memory kept free for other apps**: 0 means automatic (20 %, at least 4 GB).
- **Load large models piece by piece from the SSD**: *When needed* (default), *Always* or *Never*. Lets models run
  that do not fit into memory, at lower speed; see [SSD streaming](#add). Where the blocks go is set under Folders →
  *SSD streaming cache*.
- **ComfyUI: load GGUF models piece by piece from the SSD**: on (default). ComfyUI drops a model's text encoder
  once the prompt is encoded when less memory is left than Settings keep free. A ComfyUI model in GGUF (Wan 2.2 14B)
  that does not fit into memory even so keeps only part of itself in memory and reads the rest from its file for each
  step. Pony V7 (Q8_0, 1024 px) now fits on 16 GB without its text encoder and loads whole: 47 s per step instead of
  65 s piece by piece; on 24 GB 44 s (piece by piece it would take 50 s). Models that fit are not affected;
  safetensors are always read whole.
- **Free the memory when idle**: *After 10 min* (default), 5, 30 or 60 min, or *Never*. Without a job for that
  long, the engines free their loaded model, so the memory goes back to other programs; the next picture loads it again.
  Measured with Z-Image Turbo (MLX): the engines held 7.5 GB after a picture and 1.1 GB once freed.
- **Step caching**: *Off* (default), *Light* or *Strong*. Steps that barely change the picture reuse the step before
  instead of being computed in full; a streamed model does not even read those blocks from the SSD. FLUX.1 [dev]
  with 28 steps: *Light* reuses about 5 steps (about 1.2× faster, the picture practically the same), *Strong* about
  15 (about 2× faster, the same picture with slightly fewer fine details). It works for FLUX.1 models with the
  Diffusers runtime; diffusers' cache does not know the blocks of FLUX.2, Qwen-Image 2.1 and Z-Image, and SD 1.x, SDXL
  and Chroma are computed in full anyway, so for them the setting changes nothing (the log says so). A result made with reused
  steps says so in its note (how many of how many).

![Settings → Engine](screenshots/settings_engine.jpg)

Changed folders and engine settings reach the engines before the next job: they are started again then, so the next
model is loaded anew.

### Appearance

**Light or dark**: *System* (the default) follows the setting of macOS and switches with it; *Light* and *Dark* keep
the app in that mode. The large-view windows switch along. The splash stays dark in both. The screenshots in this
guide show the light mode.

**Language**: *System* (the default) takes the first of English, German, Spanish and Portuguese (Brazil, Portugal) in macOS's list of
languages (System Settings → General → Language & Region), else English; or choose one of them. The app changes at
once, in every window, without a restart. Model, LoRA and sampler names, prompts, the logs, the problem report and
the engines' error messages stay English. Numbers take the language's decimal mark; with *System*, dates follow
macOS's region.

### Content

- **Allow nudity in results**: off by default. Off, results showing nudity are not displayed, and LoRAs and preview
  pictures for adults are left out of the lists. Independent of this switch, sexual content involving minors is
  always refused. See [Content rules](#21-content-rules).
- **Play a sound when the queue is finished**: on by default. It plays once the whole queue is done, not after each
  job.

### Remote access

![Settings → Remote access](screenshots/settings_remote.jpg)

Open VulKara in a browser on another device in your home network or connected over a VPN — a phone, a tablet, a
second computer — to see the current status of your pictures, to type in and start new ideas while you are out, or to
look through and download finished pictures in the history. Only this Mac does the computing; nothing goes out to the
internet.

- **Allow remote access**: off by default. On, the Mac serves the pages and the line below reads *Serving*.
- **Port**: 8787 by default. If it is taken, the next free one is used; the address shows the port it really got.
- **Encrypted (HTTPS)**: on by default. VulKara makes a small certificate authority of this Mac's own and with it the
  certificate the web UI runs with; the links then begin with https://. Needed for **Share** and **Copy picture** in
  the browser, and the token no longer crosses the network in the clear. Off: plain HTTP.
- **Reachable at**: one link per network the Mac is on, with the access token already in it. Open it on the other
  device; the token is kept there, so it is entered only once. The copy icon on the right of a link copies it (*Copy
  link* while the pointer is on it), and the **QR code** opens the same link when scanned with a phone or tablet
  camera.
- **Certificate for your devices**: open this link once on each device and install the certificate; from then on the
  browser opens the web UI without a warning. On an iPhone or iPad switch it on afterwards under Settings → General →
  About → Certificate Trust Settings; on Android install it under Settings → Security → Encryption & credentials →
  Install a certificate → CA certificate. Until then the browser warns once that the page is not trusted. When the
  Mac gets another address, VulKara makes a new certificate from the same authority, so nothing has to be installed
  again. The certificate is only good for addresses in your local network, never for other websites.
- **Access token**: a random key made the first time remote access is turned on. **Renew token** makes a new one at
  once — the old links stop working and the other devices need the new link.

A browser shows only the pages for generating and watching — Text, Image, Video, Illusion, Inpaint, Pose, LoRA,
Models, History (view, favourite, delete), Favorites, Tips, Changelog. On **Models** it chooses, finds (*Find models*,
*Find LoRAs*) and installs models and LoRAs from *Recommended*, Hugging Face and Civitai; adding files of the Mac,
renaming, exporting and removing stay on the Mac, as do helper models. The other pages that belong on the Mac stay
there (Settings, Training, Enhance, Upscale, Restore, Scans, Develop, Canvas, Hardware, Logs, Licenses, About): a browser cannot change
settings, install runtimes, or reach any file on the Mac other than the pictures it is shown. Each device
keeps its own language, chosen in the browser; the Mac's own language is untouched. In the browser, **Share** opens
the phone's share sheet (WhatsApp, Signal, Telegram, Threema, Mail …) and **Copy picture** is there as well, both
only over HTTPS; with HTTPS switched off the buttons are not shown.

With HTTPS switched off the connection is plain HTTP; then use it only on a network you trust. If the URL can not be
opened on the remote device, allow incoming connections for VulKara in macOS (System Settings → Network → Firewall).

### API for other apps

Other apps on this Mac can create pictures through VulKara, for example okAI-helper. VulKara offers the OpenAI image format (text to picture only) on a small server of its own. It is off by default.

![Settings → API for other apps](screenshots/settings_api.jpg)

- **Allow the API**: switches it on; the line below shows *Serving*.
- **Port**: 8788 by default. If it is taken, the next free one is used; the address shows the port really in use.
- **Also allow other devices on the network**: off by default, so only this Mac can reach the API (127.0.0.1). On, other devices in your network can reach it too. The (!) badge warns: the API uses plain http, so the token and the prompts cross the network unencrypted. Switch it on only in a network you trust.
- **Address for the other app**: `http://127.0.0.1:8788/v1`; with the network switch on, one more address per network the Mac is in. The copy icon next to an address copies it.
- **API token**: a random key, created the first time you switch the API on. The other app sends it as `Authorization: Bearer <token>`; there is no other way in. **Renew token** makes a new one at once; the old one stops working. The copy icon next to the token copies it.

Try it in the Terminal (put your token in place of `<token>`); it lists the models the API can use:

```
curl -H "Authorization: Bearer <token>" http://127.0.0.1:8788/v1/models
```

| Code | Meaning |
| --- | --- |
| 400 | The request is wrong: a field is invalid or missing, the JSON is broken, the size is not one of the model's sizes, or the prompt or the result was refused by the content rules. |
| 401 | The token is missing or wrong. |
| 404 | The model is unknown, not installed or not a text-to-picture model, or the address does not exist. |
| 413 | The request is larger than 64 KB. |
| 422 | The model needs more memory than this Mac has. |
| 503 | VulKara is busy (an update, training, an install, an export or a picture description); try again later, or the picture was cancelled in VulKara. At most 2 requests are worked on at once; a third gets this answer too. |
| 500 | The picture failed for another reason; the message says why. |

Pictures made through the API show *via API* in the History. Nothing is sent to the internet.

### Privacy

![Settings → Privacy](screenshots/settings_privacy.jpg)

Prompts, pictures and paths never leave the Mac unless you switch on the [API for other apps](#api-for-other-apps) for your network, and the usage reports of the libraries (Hugging Face, diffusers,
transformers) are switched off.

What VulKara fetches from the internet, and when: **Hugging Face** and **Civitai** when you find, install or update a
model, LoRA or helper model (Civitai also for the checksum lookup below, if switched on); **GitHub** for the update
check of the app (every 15 minutes) and of its runtimes (daily) and for downloads such as uv, ComfyUI and the face models of Restore; **PyPI**
when a runtime is installed or updated. Each of them sees the Mac's IP address and what is fetched; no prompt, picture
or path is sent, and VulKara has no telemetry.

The app's pages only see pictures in VulKara's own folders (pictures, models, LoRAs), the pictures of the history
and the ones you gave it yourself, chosen in a dialog or dropped onto a field. Other pictures on the Mac stay out of
reach, also for code that might be smuggled into a page. A picture used before stays available; one that was never
chosen shows the message *was not given to the app: choose it again*.

- **Look up files on Civitai by their checksum**: off by default. On, models and LoRAs without a known origin
  (imported from disk) are looked up on Civitai by their SHA-256: their trigger words, a preview picture and the
  licence on the Licenses page. Only the checksum is sent, but it tells Civitai which files are on this Mac. Off,
  enter the page of such a file on the Licenses page yourself.
- **Photo information of developed photos** (no setting): all photo information from the camera, including the GPS location, is kept in the exported photos of Develop. Remove it before sharing a photo if it should not travel along. The originals are never changed.
- **Previews of models and LoRAs** (no setting): at each start VulKara fetches the previews still missing from where the model or LoRA came from (Civitai, or Hugging Face: a picture of the repo or of its model card); no other server is asked, and a source without a picture is not asked again. Pictures from model cards go through the content filter first.
- **Look for app updates every 15 minutes and runtime updates once a day**: on by default; see [Update check](#update-check) and [App updates](#app-updates). Off, **Check now**
  still asks when you want.
- **Look once a day for newer versions of installed models**: on by default; see [Updates](#updates). It asks Hugging
  Face for the repository and Civitai for the model ID of each model installed from there: they see which models you
  have, nothing else is sent (no checksums, no file names). The Hugging Face token is only sent when a repository
  refuses the request without it.
- **Look once a week for newly published models**: off by default; see [Radar](#radar). It reads the public lists of
  Hugging Face, Civitai and GitHub (mflux); nothing about you or your models is sent. **Check** on a card asks Hugging
  Face about that one model.
- **Prompt cache**: prompts encoded before are kept on this Mac (at most 2 GB, the least recently used go first), so
  a prompt used again needs no text encoder, also after a restart (Diffusers, and MLX models that load their text
  encoder only for new prompts on small Macs). The row shows its size; **Clear** removes it.

### Access tokens

Tokens for **Hugging Face** (models with a licence to accept, such as FLUX.1 dev and SD 3.5) and **Civitai**
(downloads that need an account). They are stored encrypted with the macOS keychain. A stored token is never shown
again; it can only be replaced or removed. A Civitai download link copied with `?token=…` in it is fine to paste:
VulKara takes the token out before the link is used, shown or kept.

All settings are kept across restarts.

## 20. Hardware, Logs, Changelog, Licenses, About

![Hardware](screenshots/hardware.jpg)

- **Hardware**: this Mac as the engines see it. The chip with its performance and efficiency cores, the unified
  memory and the share of it Metal lets one process use (the GPU budget, about three quarters), the GPU cores, a
  **resource monitor** (the memory VulKara and its engines hold, what the system uses, the CPU and the GPU as its driver reports it, the swap on the SSD, every two seconds),
  the SSD streaming caches with the room left on their disk, and the **guard rails** from Settings → Engine: memory
  kept free, SSD streaming, step caching, preferred runtime. **Copy info** puts all of it on the clipboard, for a bug
  report.
  **Benchmark** measures one model on this Mac: choose it, a size (its own, 512, 768 or 1024 px) and one to three
  pictures, then **Measure**. The pictures run through the queue with the model's own steps, guidance and sampler and
  the same prompt and seed for every model; the first one also loads the model. **New prompt per picture** adds a number to the prompt of each picture, so
  every one encodes its prompt as a changed prompt does; without it the pictures after the first take the encoded
  prompt from the cache. The table shows the seconds per step, the
  whole picture (the first one with loading), the most memory VulKara with its engines (as macOS counts it, with what
  the GPU holds) and the system used, and the swap the picture
  added (marked from 0.5 GB: memory ran short and every step is slower), and in a column of its own the
  phases the engine went through (handing over to Diffusers, preparing SSD streaming, quantizing, loading, generating),
  each with its time; a percentage that counts up stays one line. *Bit size* shows what each part of the model ran in
  (transformer 8 bit, text encoder 4 bit, a GGUF type such as Q8_0, streamed from the SSD). The (i) badges tell the
  limits: MLX counts most of its loading in *Generating*, Diffusers lists only the parts its memory plan counts. What
  had to be read again while the picture was made shows too: under *Memory* how much the Mac read from its disks and
  back from the swap, and among the phases the time the steps waited for blocks of a model streamed from the SSD.
  *Engine at most* is the engine's own peak for the picture (as macOS counts it for the engine's processes) beside what its memory plan expected (*planned*); more than 0.5 GB over the plan is marked. Before each picture the engines hold their plan against the memory free at that moment: MLX decodes the picture in tiles when it would not fit in one piece (no visible difference), and a picture still short of memory says in its job how much was free.
  Each run is a block of its own with size and bit size, time, memory and phases side by side. **Stop** (or Cancel in
  the job bar) stops all pictures of the benchmark; stopped runs leave the list, as they measured nothing whole. **Copy as table** puts the runs on the clipboard as a Markdown table with the chip and its
  memory. Each run notes the app version and the code state it was built from (commit, + for uncommitted changes, build
  time), so runs of different versions stay apart. The pictures are kept in the history.
  **Monitor** (app menu VulKara → Monitor, or the VulKara icon in the menu bar) opens a small window with the running
  job: model, size, steps, progress, seconds per step, time left, and the memory VulKara and its engines hold (with
  the GPU's share) against the job's own memory plan, with its peak and the swap it added. On the Mac the measurements
  were made on (Mac mini M4, 16 GB) it also compares the time per picture and the peak with the measured figures of the
  model (docs/MEASUREMENTS.md), at its standard settings only. Green is under it, orange more than 10 % over it, red
  more than 25 %; between jobs nothing is compared. Below: this Mac's CPU and GPU with the last minutes, memory, swap
  and the SSD streaming cache.

  ![Monitor](screenshots/monitor.jpg)

- **Logs**: what the engines and installers report, each line with date and time. Finished downloads show their size
  and speed. **Copy all** copies the lines of this session as they are. Every start of VulKara writes a log file
  of its own (`~/Library/Application Support/VulKara/logs/session-2026-10-11_14-02-37.log`, the date and time of the
  start); the last 10 are kept, older ones are deleted at the next start. A session's file stops at 5 MB with a
  note; the page still shows all lines. The single `vulkara.log` of earlier versions is split into session files
  once.
- **Changelog**: what changed from version to version, newest first; the installed version is marked. The small icons
  at the bottom of the navigation are, in two rows, Settings, Logs, Changelog, Licenses and About.

  ![Changelog](screenshots/changelog.jpg)

<table>
<tr>
<td><img src="screenshots/licenses.jpg" alt="Licenses"></td>
<td><img src="screenshots/about.jpg" alt="About"></td>
</tr>
</table>

- **Licenses**: for every known model, its licence and whether the model and its pictures may be used commercially
  (*Yes*, *With conditions*, *No*), the software in the app and the runtimes, and the VulKara licence.
  **Installed** lists the models and LoRAs on this Mac. Models of the list get its entry. For all others the app reads
  the licence where they came from: the permissions of the makers on Civitai, or the licence in the Hugging Face model
  card. A file without a known origin is looked up on Civitai by its checksum, or by a folder named like its Hugging
  Face repository (`owner_repo_SD1`). If that finds nothing, **Name its page** takes a Civitai or Hugging Face link.
  The licence of the base model (for example CreativeML Open RAIL-M for SD 1.5) is added, and *Model* and *Pictures*
  show the stricter of the two. What was read is kept as `licence.json` in the model's folder: it goes to the Trash
  with the model and comes back with it. **Check again** reads all of them anew.
- **About**: version, this Mac by its name (for example *Mac mini (2024) · Apple M4 · 16 GB*) and macOS, what runs where, the licence requirements of the models, and the content measures described
  below.

### Reporting a problem

**Report a problem** in the page header (next to the version and Discord buttons) prepares a report for a GitHub
issue. A failed job in the job bar has a **Report** button beside it that does the same, and the Logs page and the
About page (*Licence and support*) open the same dialog. In the remote web UI the report is not offered. Nothing
leaves the Mac unless you post it yourself.

<table>
<tr>
<td width="50%"><img src="screenshots/report_sessions.jpg" alt="Step 1: description, job and session"></td>
<td width="50%"><img src="screenshots/report_log.jpg" alt="Step 2: the report, checked for personal data"></td>
</tr>
</table>

1. **Describe it.** **What happened, and what did you expect?** is the text of the issue; **Steps to reproduce**
   (optional) helps whoever reads it. **Job** appears when you opened the dialog from a failed job: the job's page,
   model, time, size, steps, seed and error, with a checkbox **Include the failed job**. Under **Log** choose one of
   the last 10 sessions: from a job, the session in which the job started is chosen, otherwise the newest earlier
   session with errors, otherwise this one. A line below says what is always attached: VulKara version, macOS, Mac
   (model, chip, memory), free memory and swap, free space on the models disk, runtime versions and the settings that
   change a job. No folders, no keys, no prompts. **Cancel** closes, **Show report** goes on.
2. **Check the report.** It is written in English, for a public issue: **What happened**, **Steps to reproduce**,
   **Environment** (VulKara, macOS and Mac; free memory and swap; free space on the models disk; the installed
   versions of Diffusers, MLX and ComfyUI or *not installed*; language, SSD streaming, ComfyUI streaming, step cache
   and *allow explicit*), **Failed job** (page, model with family and architecture, runtime, error, size, steps,
   guidance, sampler and schedule, seed, number of LoRAs, length, frame rate and resolution of a video, start and
   end; the prompt only as `**** (n characters)`) and the session log. A summary says what was replaced by `****`:
   your user name and home folder (shown as `~`), the Mac's name, the names of your disks and own folders, picture
   and video names, prompts, captions, notes, titles, tokens and keys, the queries of links, e-mail, IP and MAC
   addresses and IDs, also in your own description and steps. Model and LoRA names, the app's own folders,
   checksums and error messages stay, because they show what went wrong. Read the whole report anyway: an issue is
   public. **Back** returns to step 1.
3. **Send it on.** **Save as file** puts `VulKara-report-YYYY-MM-DD_HH-MM.txt` in the Downloads folder (an existing
   file is never overwritten) and shows it in the Finder; it holds the whole text. **Copy** puts the whole report on
   the clipboard, for pasting anywhere: the newest log lines that fit about 60,000 characters, with a note of how
   many earlier lines were left out. **Open on GitHub** opens a new issue with the title *Problem: …* (for a failed job *Problem (model): …*, with the model as the first line) and the
   description, steps, environment and job already filled in, and puts only the log on the clipboard (the newest
   lines that fit into the issue beside that text). The link is kept short (under about 7,500 characters): long
   texts are cut there, the full text is in the saved file. The issue marks the place with **The log: press ⌘V here to paste it**: paste the log there or attach the saved
   file. Nothing is sent until you submit the issue on GitHub (you need a GitHub account for that).

**Save as file** and **Open on GitHub** use exactly the report that was shown. If you change the text, choose
**Show report** again; otherwise the dialog says so.

## 21. Content rules

The model licences forbid, among other things, sexual content involving minors and intimate pictures of real people
without their consent. VulKara enforces this:

1. **Prompt check**: a prompt that combines sexual terms with terms for minors (English and German, including ages
   below 18) is refused before anything is computed.
2. **Consent question**: a sexual prompt combined with an input picture asks whether the people shown have
   consented: **Yes, continue** sends the job, **No, cancel** drops it.
3. **Result check**: every result is checked before it is shown, and the check fails closed: a result that cannot
   be checked is not shown. Nudity together with a likely minor is always blocked. While *Allow nudity* is off, any
   nudity is blocked. A blocked result is deleted, and the job says why. For videos, frames are sampled.
4. **AI marking**: pictures carry XMP metadata (`trainedAlgorithmicMedia`, creator tool *VulKara*, model), and
   videos carry a comment.

The filter models (about 330 MB each) are downloaded the first time they are needed.

## 22. Where the data is

| What | Where |
| --- | --- |
| Settings (including the own Restore rules and templates), window position, inputs, training work folders | `~/Library/Application Support/VulKara` |
| Access tokens (encrypted) | `…/VulKara/tokens.json` |
| Results of the radar and the update check, the radar's list of Civitai base models and its copy of the recommended models | `…/VulKara/model-radar.json`, `…/VulKara/model-updates.json`, `…/VulKara/radar-enums.json`, `…/VulKara/curated_models.json` |
| Logs | `…/VulKara/logs/session-<date>_<time>.log`, one per start, the last 10 kept (5 MB each at most) |
| History | `…/VulKara/history/entries.jsonl`, or the folder set in Settings |
| Runtimes | `…/VulKara/runtimes`, or the folder set in Settings |
| Models, LoRAs, helper models, results | `~/VulKara/…`, or the folders set in Settings |
| A model's or LoRA's manifest, name in the app, licence, source page text | `model.json` / `lora.json`, `licence.json`, `info.json` in its folder; `*.json.bak` after the one-time check at start changed it |
| SSD streaming cache | `stream_cache` in the model's folder, or a folder per model in the folder set in Settings |

The history is a text file with one line per job; favourites are kept in it. Pictures are normal PNG files and videos
MP4 files, marked as AI-generated in their metadata.

## 23. Troubleshooting

| Problem | What helps |
| --- | --- |
| *No runtime installed yet* | Settings → Runtimes → install Diffusers. |
| A runtime install fails | Look at Logs. Check the network, then use **Update** to install again. Installs run one after the other; wait for a running install to finish. |
| Something else goes wrong | Logs → **Report a problem**: choose the session, read the log (personal data replaced by `****`) and open a GitHub issue with it. |
| *No model for this page is installed yet* | Each page needs a suitable model: Image to image needs one with img2img, Video a Wan model, Illusion SDXL or SD 1.5. |
| A download needs a token / licence | Settings → Access tokens; accept the licence on the model's Hugging Face page. |
| Very slow, or the Mac is swapping | Use a smaller or compressed model (4 bit), close other apps, set *Memory kept free*, or switch on SSD streaming. |
| A result is not shown | The content check blocked it; the job says why. Without *Allow nudity*, any nudity is blocked. |
| The first job of a kind takes long | The model is loaded into memory, and helper models (ControlNet, filter, pose) are downloaded the first time. |
| Video or Upscale missing | They need the ComfyUI runtime. |
| The LoRA description is missing | The LoRA has no known source page, or Civitai needs a token for it. |
| *The LoRA … does not fit this … model* | It was made for another model or sub-base (e.g. FLUX.2 [klein] 9B instead of 4B). Choose a model of its family; the Models page shows which one it is for. |
| *Could not tell which model this LoRA was trained for* | Its file names no known model type. Import it from its Civitai or Hugging Face page, where the source tells the base model. |
| *… needs diffusers 0.41 or newer* (Qwen-Image 2.1) | Settings → Runtimes → **Update** for the Diffusers runtime. |
| *Only … GB are free on the models disk* | Models and LoRAs are installed with at least 50 GB free: free space on that disk, or choose another models folder in Settings. |
| *… does not fit into this Mac's memory; streaming it from the SSD needs … GB free disk space* | Free space on that disk, or choose another *SSD streaming cache* folder in Settings. |
| *Only … GB of memory free for the planned … GB …: macOS moves other programs to the swap, the picture is usually as fast* | Other apps or another engine hold a few GB. Nothing to do; the picture stays as fast while idle apps go to the swap (measured up to 10 GB short on a 24 GB Mac; on 16 GB the strong note comes from 4 GB short). |
| *Only … GB of memory free for the planned … GB …: this picture may take many times longer* | Other apps or another engine hold the memory. Close them or wait until their job is done, then start the picture again. |
| The Restore AI step is refused | A guard rail stopped it (the job says which): paint the damage more precisely, raise *Allowed change* a little, or switch off the face check for a photo without faces. |
| macOS will not open the app the first time | System Settings → Privacy & Security → **Open Anyway** (only for builds that were not notarized). |
