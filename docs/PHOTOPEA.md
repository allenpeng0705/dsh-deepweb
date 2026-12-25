# Photopea with DeepWeb

This bundle includes a `deepweb-photopea` runtime skill for piloting Photopea and similar Photoshop-class web apps through DeepWeb SDL. It covers document creation, layers, fills, shapes, text, layer styles, and PNG export for this plugin's action surface.

**Native-first:** use `deepweb_native` for pen `stroke`/`strokeBatch`, `clickPoint`, gridded captures, and other native `DeepWeb.*` capabilities. `deepweb_browser` remains the Playwright compatibility path and the convenient SDL/Playwright workflow.

## Why a dedicated skill?

Photopea is a hostile target for ordinary DOM automation:

- Many controls are unsemantic `<div>`/`<span>` leaves.
- Menus have nested hover states.
- Color pickers have several inputs with confusing labels.
- Layer thumbnails and color swatches have no useful accessible name.
- Exports arrive as `blob:` downloads.
- The sidebar can change while the document is stationary.

DeepWeb's SDL exposes the **settled visual scene** instead: button bounds, swatch colors, `<select>` options, and layer thumbnails as text handles. That makes a text-first piloting loop practical.

## Quick start

Load the entry skill, then the Photopea skill:

```text
skill name=deepweb-browser
skill name=deepweb-photopea
```

Open Photopea with a persistent profile and an export directory:

```text
deepweb_browser action=open url=https://www.photopea.com sessionId=photopea options={profileDir:".deepweb/profiles/photopea", downloadsDir:".deepweb/exports/photopea"}
```

The public site may first show a marketing page; click **Start using Photopea** once and wait for the editor. A persistent profile may skip this on later runs.

## Native painting demo: Aurora over the Fjord

![Aurora over the Fjord — native DeepWeb painting](assets/photopea-native-painting.png)

This is the **native DeepWeb painting** proof: a blank 1024×768 Photopea document painted through `deepweb_native` only, with no Photopea URL script, no `page.evaluate`, no Playwright painting, and no imported image. The final image used **38 `DeepWeb.strokeBatch` calls, 583 strokes, 8,092 pointer samples, 32 colors, and 5 layers**.

The full process and artifacts are in [PHOTOPEA_NATIVE_PAINTING.md](PHOTOPEA_NATIVE_PAINTING.md), with the detailed stroke report in [examples/photopea-native-painting-report.md](../examples/photopea-native-painting-report.md).

## Painting demo: DeepWeb Alpine Twilight

> **Scripted comparison:** this demo uses Photopea's URL script API, not native DeepWeb painting.

![DeepWeb Alpine Twilight](assets/photopea-alpine-twilight.png)

The plugin's [examples/photopea-alpine-twilight.js](../examples/photopea-alpine-twilight.js) builds a 1024×768, 13-layer painting in Photopea through DeepWeb: twilight sky bands, stars, moon, three mountain ranges, lake reflections, a cabin, back/front pines, snow banks, and glints.

This demo uses Photopea's own scripting API through the Photopea URL script parameter. Photopea's `app` and `SolidColor` globals are **not** visible to `page.evaluate` in the main page; the URL API is the working script path. The script creates the document and layers, then DeepWeb screenshots the editor and captures the exported PNG.

Reproduce with:

```sh
node -e "const fs=require('fs');const script=fs.readFileSync('examples/photopea-alpine-twilight.js','utf8');console.log('https://www.photopea.com#'+encodeURIComponent(JSON.stringify({script})))"
```

Open that URL with `deepweb_browser action=open`, wait for the editor, then use **File → Export as → PNG → Save** and `deepweb_browser action=downloads`. The 11KB hash URL can be served via a local redirect with `allowPrivateNetwork:true` if a tool argument limit is tight.

This is **scripted painting**, not native pen-pressure painting. For the native path, see the [native painting report](PHOTOPEA_NATIVE_PAINTING.md) and the 583-stroke `DeepWeb.strokeBatch` example; the Playwright bridge does not expose that method, but the separate `deepweb_native` tool does.

## Prompt-driven demo: Aurora over DeepWeb Fjord

> **Scripted comparison:** this demo uses Photopea's URL script API, not native DeepWeb painting.

![Aurora over DeepWeb Fjord](assets/photopea-aurora-fjord.png)

A fresh DSH subagent was given the natural-language [painting brief](../examples/photopea-prompt-brief.md), authored a new 35KB Photopea script, rendered it through DeepWeb, measured the result, made a revision, and exported a 34-layer, 1280×800 painting. It is a prompt-driven planning/code-generation workflow, not a diffusion model, and not native `DeepWeb.strokeBatch` pen painting.

DeepWeb loaded/rendered Photopea, exposed the UI via SDL, captured screenshots, and handled the export/download flow; **Photopea's own script engine executed the painting script**. DeepWeb did not draw the shapes itself in this demo.

Full process, metrics, iteration notes, and artifact links: [PHOTOPEA_PROMPT_DEMO.md](PHOTOPEA_PROMPT_DEMO.md).

For a second fresh prompt run and a 55-second video of the prompt → script → first render → revision → export workflow, see [Aurora Fjord Nocturne (video)](PHOTOPEA_PROMPT_DEMO.md#second-prompt-run-aurora-fjord-nocturne-video).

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
deepweb_browser action=find query="Edit" kind=BUTTON
deepweb_browser action=click handle=@eEdit revision=<revision>
deepweb_browser action=find query="Fill..." kind=BUTTON
deepweb_browser action=click handle=@eFill revision=<revision>
deepweb_browser action=find query="Fill:" kind=SELECT
deepweb_browser action=select handle=@eFillSelect revision=<revision> options={label:"Custom"}
```

After selecting Custom, click the styled swatch that appears in the diff, then target the `#:` input in the Color Picker—not the three inputs labelled `B:`. Use `type` with `clear:true` and `press` Enter.

For export:

```text
deepweb_browser action=click handle=@eSave revision=<revision>
deepweb_browser action=downloads
```

## What this plugin supports vs. the official skill

| Capability | This plugin |
| --- | --- |
| SDL observation/find/diff | `observe`, `find`, `diff` |
| Click/type/fill/select/press/scroll/drag | `click`, `type`, `fill`, `select`, `press`, `scroll_to`, `drag` |
| Point clicks on canvas | Use `deepweb_native` `DeepWeb.clickPoint`, or `playwright` `page.mouse.click(x, y)` |
| Canvas text insertion | Use `playwright` with `page.keyboard.insertText(...)` |
| Playwright locators/assertions | `playwright` action with `assert` |
| PNG/PDF/print | `screenshot`, `pdf`, `deepweb_print` |
| Downloads | `downloadsDir` at launch + `downloads` action (or raw `cdp` `DeepWeb.listDownloads`) |
| W3C pen-pressure strokes | Not exposed through the Playwright bridge; use `deepweb_native` (native 22-method CDP) |
| Gridded canvas crops | `deepweb_native action=capture` with `grid`; or `screenshot` handle crops |
| `DeepWeb.setDownloadBehavior` | `deepweb_native` `DeepWeb.setDownloadBehavior` (workspace path); Playwright bridge blocks it |

The official skill's `DeepWeb.clickPoint`, `DeepWeb.fillForm`, `DeepWeb.selectOption`, `DeepWeb.stroke`, `DeepWeb.strokeBatch`, and `DeepWeb.captureViewportImage` are native DeepWeb 22-method CDP APIs. The Playwright bridge exposes six native `DeepWeb.*` methods and implements the everyday actions through its own fail-closed handlers; use `deepweb_native` for the remaining native methods.

## Known DeepWeb pre-alpha traps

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
