# Prompt-driven Photopea painting: Aurora over Oasis Fjord

This is the prompt-driven companion to the deterministic [Alpine Twilight](PHOTOPEA.md#painting-demo-oasis-alpine-twilight) demo.

A fresh DSH subagent was given only the natural-language [painting brief](../examples/photopea-prompt-brief.md). It planned the composition, authored a new Photopea script, ran it through Oasis, inspected the result, made a revision, and exported the final PNG.

![Aurora over Oasis Fjord](assets/photopea-aurora-fjord.png)

## The prompt

The full brief is [examples/photopea-prompt-brief.md](../examples/photopea-prompt-brief.md). In short:

> A cold, luminous Arctic fjord at night: layered aurora ribbons, dense stars, a pale moon with halo, four overlapping mountain ranges with snow caps and mist, a fjord with reflections, a small domed observatory with an amber window, foreground pines, mist, snow banks, and birds. At least 16 named layers, 1280×800, deterministic, no imported images, and at least one meaningful revision after the first render.

## What the agent produced

- **Canvas:** 1280×800 RGB.
- **Layers:** 34 total — 33 named art layers plus `Background`.
- **Script:** [examples/photopea-aurora-fjord.js](../examples/photopea-aurora-fjord.js), 35,076 bytes.
- **Rendering work:** 1,563 polygon fills, 11 Gaussian blurs, deterministic scatter, no `Math.random()`, no imported images.
- **Palette:** deep navy, teal, aurora green, icy blue, violet, pale moon cream, and one warm amber accent.

The final layer stack includes:

- `01 Deep Night Sky`, `02 Horizon Glow`, `03 Star Field`, `04 Bright Stars`, `05 Moon Halo`, `06 Moon`
- `07 Aurora Violet Veil`, `08 Aurora Teal Veil`, `09 Aurora Green Ribbon`, `10 Aurora Bright Core`, `11 Aurora Hanging Rays`
- `12 Mountains Far`, `13 Mountains Mid`, `14 Mountains Near`, `15 Mountains Shore`, `16 Valley Mist`
- `17 Fjord Water`, `18 Mountain Reflections`, `19 Aurora Reflections`, `20 Moon Reflection`, `21 Water Ripples`
- `22 Observatory Headland`, `23 Observatory Glow`, `24 Observatory`, `25 Dock, Path and Light`, `26 Lake Mist`
- `27 Shore Pines`, `28 Pines Midground`, `29 Foreground Snow`, `30 Snow Glints`
- `31 Pines Front Left`, `32 Pines Front Right`, `33 Flying Birds`

## What Oasis did — and did not do

| Step | Who did it |
| --- | --- |
| Read the brief, plan the composition, author the script | DSH subagent |
| Render Photopea and execute the painting script | **Photopea**, running its URL script API inside Oasis |
| Render the Photopea page and expose menus/layers/canvas through SDL | **Oasis** |
| Screenshot the editor and support File → Export as → PNG | **Oasis** + plugin automation |
| Copy the exported download into the workspace | Plugin `oasis_browser action=downloads` |
| Draw the sky, stars, moon, mountains, lake, observatory, pines | **Photopea's script engine**, driven by the agent-authored script |

Oasis is the browser engine and automation substrate here; it did **not** directly synthesize the brushwork or shapes. The official [Oasis Photopea study](https://www.oasiswww.com/spatial/photopea/) shows the different mode where native Oasis `Oasis.strokeBatch` dispatches pen-pressure strokes directly. The Playwright bridge does not expose `strokeBatch`; the separate `oasis_native` tool does.

## The iteration

The agent did not stop at the first render. It measured the first screenshot and found that the lower half was too quiet:

| Metric | First render | After revision |
| --- | ---: | ---: |
| Aurora reflection zone mean luminance | 51.9 | 60.9 |
| Plain water mean luminance | 36.2 | 42.1 |
| Aurora reflection contrast | +15.7 | +18.8 |
| Foreground snow top-band mean luminance | 25.9 | 32.2 |
| Overall mean luminance | 53.7 | 56.0 |
| Unique colors | 32,124 | 35,522 |

The revision strengthened aurora reflections, brightened the observatory and amber window, lifted the foreground snow with more glints, added mist bands, and increased the faint star field from 190 to 250 stars.

The full self-critique and pixel evidence are in [PHOTOPEA_AURORA_FJORD_CRITIQUE.md](PHOTOPEA_AURORA_FJORD_CRITIQUE.md).

## Artifacts

- Final painting: [photopea-aurora-fjord.png](assets/photopea-aurora-fjord.png)
- First render screenshot: [photopea-aurora-fjord-first.png](assets/photopea-aurora-fjord-first.png)
- Final editor screenshot: [photopea-aurora-fjord-editor.png](assets/photopea-aurora-fjord-editor.png)
- Agent-authored script: [photopea-aurora-fjord.js](../examples/photopea-aurora-fjord.js)
- Prompt brief: [photopea-prompt-brief.md](../examples/photopea-prompt-brief.md)
- Critique: [PHOTOPEA_AURORA_FJORD_CRITIQUE.md](PHOTOPEA_AURORA_FJORD_CRITIQUE.md)

## How it was executed

1. DSH subagent read the brief.
2. It authored a new Photopea URL script (not a copy of Alpine Twilight) using `app.documents.add`, `artLayers.add`, `SolidColor`, polygon `selection.select`, and `selection.fill`, plus layer opacity and Gaussian blur.
3. It opened Photopea through the installed Oasis plugin using the URL script API.
4. Oasis rendered the page; the agent observed layers, saved a first screenshot, and used pixel/color analysis because the model has no image input.
5. It revised the script and rendered again.
6. It exported the final PNG through **File → Export as → PNG → Save**, then used `oasis_browser action=downloads` to copy the file into the workspace.
7. The session was closed and temporary redirect files were removed.

For a long script URL, the agent used a temporary localhost page that redirects to the Photopea URL and opened it with `options.allowPrivateNetwork:true`. This is a tooling detail, not a requirement of the painting workflow.

## Honest scope

- This is **prompt-driven planning and code generation**, not a diffusion/image-generation model. The image is produced by Photopea from the agent-authored deterministic script.
- The agent used **programmatic visual checks** (pixel luminance, palette fractions, layer counts, SDL) rather than a vision model. The final image still deserves a human visual review.
- This is **Photopea scripting**, not Oasis native `Oasis.strokeBatch` pen-pressure painting. The official [Photopea study](https://www.oasiswww.com/spatial/photopea/) covers the native 6-layer, 286-stroke pen workflow; the Playwright bridge does not expose `strokeBatch`, while the separate `oasis_native` tool does.
- The editor screenshot is the 1280×800 viewport after `fitTheArea()`; Photopea fits height here, so the screenshot clips the artboard sides. The exported PNG is the full 1280×800 artwork.
- Photopea's `app` and `SolidColor` globals are not visible to `page.evaluate` in the main page; the URL script API is the working script path.
