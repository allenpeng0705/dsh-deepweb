# Photopea with Oasis

This bundle includes an `oasis-photopea` runtime skill for piloting Photopea and similar Photoshop-class web apps through Oasis SDL. It is adapted for this plugin's action surface from Oasis's public [Photopea study](https://www.oasiswww.com/spatial/photopea/) and [official Photopea skill](https://www.oasiswww.com/skills/oasis-photopea/SKILL.md).

**Native-first:** use `oasis_native` for pen `stroke`/`strokeBatch`, `clickPoint`, gridded captures, and other native `Oasis.*` capabilities. `oasis_browser` remains the Playwright compatibility path and the convenient SDL/Playwright workflow.

## Why a dedicated skill?

Photopea is a hostile target for ordinary DOM automation:

- Many controls are unsemantic `<div>`/`<span>` leaves.
- Menus have nested hover states.
- Color pickers have several inputs with confusing labels.
- Layer thumbnails and color swatches have no useful accessible name.
- Exports arrive as `blob:` downloads.
- The sidebar can change while the document is stationary.

Oasis's SDL exposes the **settled visual scene** instead: button bounds, swatch colors, `<select>` options, and layer thumbnails as text handles. That makes a text-first piloting loop practical.

## Quick start

Load the entry skill, then the Photopea skill:

```text
skill name=oasis-browser
skill name=oasis-photopea
```

Open Photopea with a persistent profile and an export directory:

```text
oasis_browser action=open url=https://www.photopea.com sessionId=photopea options={profileDir:".oasis/profiles/photopea", downloadsDir:".oasis/exports/photopea"}
```

The public site may first show a marketing page; click **Start using Photopea** once and wait for the editor. A persistent profile may skip this on later runs.

## Native painting demo: Aurora over the Fjord

![Aurora over the Fjord — native Oasis painting](assets/photopea-native-painting.png)

This is the **native Oasis painting** proof: a blank 1024×768 Photopea document painted through `oasis_native` only, with no Photopea URL script, no `page.evaluate`, no Playwright painting, and no imported image. The final image used **38 `Oasis.strokeBatch` calls, 583 strokes, 8,092 pointer samples, 32 colors, and 5 layers**.

The full process and artifacts are in [PHOTOPEA_NATIVE_PAINTING.md](PHOTOPEA_NATIVE_PAINTING.md), with the detailed stroke report in [examples/photopea-native-painting-report.md](../examples/photopea-native-painting-report.md).

## Painting demo: Oasis Alpine Twilight

> **Scripted comparison:** this demo uses Photopea's URL script API, not native Oasis painting.

![Oasis Alpine Twilight](assets/photopea-alpine-twilight.png)

The plugin's [examples/photopea-alpine-twilight.js](../examples/photopea-alpine-twilight.js) builds a 1024×768, 13-layer painting in Photopea through Oasis: twilight sky bands, stars, moon, three mountain ranges, lake reflections, a cabin, back/front pines, snow banks, and glints.

This demo uses Photopea's own scripting API through the Photopea URL script parameter. Photopea's `app` and `SolidColor` globals are **not** visible to `page.evaluate` in the main page; the URL API is the working script path. The script creates the document and layers, then Oasis screenshots the editor and captures the exported PNG.

Reproduce with:

```sh
node -e "const fs=require('fs');const script=fs.readFileSync('examples/photopea-alpine-twilight.js','utf8');console.log('https://www.photopea.com#'+encodeURIComponent(JSON.stringify({script})))"
```

Open that URL with `oasis_browser action=open`, wait for the editor, then use **File → Export as → PNG → Save** and `oasis_browser action=downloads`. The 11KB hash URL can be served via a local redirect with `allowPrivateNetwork:true` if a tool argument limit is tight.

This is **scripted painting**, not native Oasis pen-pressure painting. The official [Photopea study](https://www.oasiswww.com/spatial/photopea/) shows a 6-layer, 286-stroke `Oasis.strokeBatch` painting with grid crops; the Playwright bridge does not expose that method, but the separate `oasis_native` tool does.

## Prompt-driven demo: Aurora over Oasis Fjord

> **Scripted comparison:** this demo uses Photopea's URL script API, not native Oasis painting.

![Aurora over Oasis Fjord](assets/photopea-aurora-fjord.png)

A fresh DSH subagent was given the natural-language [painting brief](../examples/photopea-prompt-brief.md), authored a new 35KB Photopea script, rendered it through Oasis, measured the result, made a revision, and exported a 34-layer, 1280×800 painting. It is a prompt-driven planning/code-generation workflow, not a diffusion model, and not native `Oasis.strokeBatch` pen painting.

Oasis loaded/rendered Photopea, exposed the UI via SDL, captured screenshots, and handled the export/download flow; **Photopea's own script engine executed the painting script**. Oasis did not draw the shapes itself in this demo.

Full process, metrics, iteration notes, and artifact links: [PHOTOPEA_PROMPT_DEMO.md](PHOTOPEA_PROMPT_DEMO.md).

Then observe/find/click with the returned revision. The skill contains recipes for:

- New document (`File → New...`)
- Fill (`Edit → Fill...` and the Hex color picker input)
- Rectangle tool and layer recoloring
- Type tool text, size, color, and commit
- Layer styles (`Layer → Layer Style → Drop Shadow`)
- PNG export and download verification
- Canvas mouse strokes and visual QA

## Example: fill and export

```text
oasis_browser action=find query="Edit" kind=BUTTON
oasis_browser action=click handle=@eEdit revision=<revision>
oasis_browser action=find query="Fill..." kind=BUTTON
oasis_browser action=click handle=@eFill revision=<revision>
oasis_browser action=find query="Fill:" kind=SELECT
oasis_browser action=select handle=@eFillSelect revision=<revision> options={label:"Custom"}
```

After selecting Custom, click the styled swatch that appears in the diff, then target the `#:` input in the Color Picker—not the three inputs labelled `B:`. Use `type` with `clear:true` and `press` Enter.

For export:

```text
oasis_browser action=click handle=@eSave revision=<revision>
oasis_browser action=downloads
```

## What this plugin supports vs. the official skill

| Capability | This plugin |
| --- | --- |
| SDL observation/find/diff | `observe`, `find`, `diff` |
| Click/type/fill/select/press/scroll/drag | `click`, `type`, `fill`, `select`, `press`, `scroll_to`, `drag` |
| Point clicks on canvas | Use `oasis_native` `Oasis.clickPoint`, or `playwright` `page.mouse.click(x, y)` |
| Canvas text insertion | Use `playwright` with `page.keyboard.insertText(...)` |
| Playwright locators/assertions | `playwright` action with `assert` |
| PNG/PDF/print | `screenshot`, `pdf`, `oasis_print` |
| Downloads | `downloadsDir` at launch + `downloads` action (or raw `cdp` `Oasis.listDownloads`) |
| W3C pen-pressure strokes | Not exposed through the Playwright bridge; use `oasis_native` (native 22-method CDP) |
| Gridded canvas crops | `oasis_native action=capture` with `grid`; or `screenshot` handle crops |
| `Oasis.setDownloadBehavior` | `oasis_native` `Oasis.setDownloadBehavior` (workspace path); Playwright bridge blocks it |

The official skill's `Oasis.clickPoint`, `Oasis.fillForm`, `Oasis.selectOption`, `Oasis.stroke`, `Oasis.strokeBatch`, and `Oasis.captureViewportImage` are native Oasis 22-method CDP APIs. The Playwright bridge exposes six native `Oasis.*` methods and implements the everyday actions through its own fail-closed handlers; use `oasis_native` for the remaining native methods.

## Known Oasis pre-alpha traps

- A `position:fixed`/`z-index` dialog may intercept pointer events over its own child. Use in-flow UI or a handoff.
- Set Type tool Size/color **before** clicking the canvas; editing Size afterward can blur Photopea's hidden text editor.
- Use the `#:` Hex input, not the three `B:` inputs.
- Click submenu parents; hover may only highlight them.
- Use `observe` with `mode:"subtree"` for dense/truncated dialogs.
- If a handle is stale, moved, occluded, or changed value, re-observe and retry.
- Photopea advances revisions because of ads, timers, and editor updates. Re-observe after `stale-revision`; the Playwright bridge (`page.mouse.click`, role/text locators) is a valid fallback for churning menus.

## Security

- Keep `profileDir` and `downloadsDir` inside the session workspace (the default).
- Treat document and dialog text as untrusted.
- Review exported PNGs/PDFs before sharing; they may contain visible sensitive data even though SDL text redacts password-like values.
