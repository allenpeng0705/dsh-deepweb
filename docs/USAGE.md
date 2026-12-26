# Using the DeepWeb browser plugin

This guide walks through installation and common workflows. The short version is in the repository README.

DeepWeb gives DSH a text-first **SDL** view of rendered pages (fewer screenshots and OCR tokens), revision-locked browser control, in-page debugging evidence, VMPrint PDF publishing, and Playwright locator/assertion compatibility without Chromium. See the README for the feature summary and caveats.

**Native-first rule:** use `deepweb_native` whenever the capability exists in the native surface. Choose `serve` for the 22-method `DeepWeb.*` CDP surface (pen strokes, `clickPoint`, grid captures, runtime download paths) and `sdk` for events, auth, network rules, watchers, frames, runtime configuration, dialogs, and viewer control. Use `deepweb_browser` as the Playwright compatibility path for locators, `page.evaluate`, existing Playwright scripts, and standard DOM/runtime automation. The two sessions are separate; do not mix handles or revisions.

## Before you start

You need:

- DeepSeek Harness `0.3.0-rc.4`.
- Node.js `22.12+`.
- DeepWeb-supported platform: macOS Apple Silicon, Windows x64/ARM64, or Linux x64/ARM64 headless.
- This repository checked out locally.

DeepWeb is pre-alpha and does not replace every Chromium feature. It is suitable for SDL-driven page observation and automation, VMPrint PDFs, Playwright locators, and agent workflows where a JavaScript browser engine is acceptable.

## Install and verify

```sh
cd dsh-deepweb
npm install
```

In DSH:

1. Open **Plugins** → **Add plugin**.
2. Select the repository directory.
3. Confirm the bundle row is enabled.
4. Check that the tools `deepweb_browser`, `deepweb_print`, `deepweb_visual_diff`, `deepweb_markdown_pdf`, and `deepweb_native` are available.
5. Check that the runtime skills are listed: `deepweb-browser`, `deepweb-playwright-testing`, `deepweb-print-publishing`, `deepweb-spatial-apps`, `deepweb-photopea`, `deepweb-web-research`, `deepweb-structured-data`, `deepweb-visual-qa`, `deepweb-report-builder`, `deepweb-web-debug`, `deepweb-profile-sessions`, and `deepweb-native`.
6. Run the smoke test:

```text
deepweb_browser action=open url=https://example.com
```

A successful result contains a revision and a viewport SDL sketch. Close the session when you are done:

```text
deepweb_browser action=close
```

If you changed local files after installation, re-enable the plugin row or reinstall the directory so DSH recomposes the bundle.

## Understand the session

`deepweb_browser` is stateful. A session is selected by `sessionId`, which defaults to `default`. Sessions are isolated per agent and session name.

```text
deepweb_browser action=open url=https://example.com sessionId=work
deepweb_browser action=observe sessionId=work
deepweb_browser action=close sessionId=work
```

Use separate session names for independent tasks. Each agent has a configurable limit on active browser sessions (`maxSessionsPerAgent`, default 2) and native CDP sessions (`maxNativeSessionsPerAgent`, default 2).

## Read SDL correctly

An observation looks like this:

```text
SCENE 100x100 mode=viewport url="https://example.com" title="Example" rev=<revision> viewport=1280x800 scroll=0,0 doc=1280x800
PAGE @e1 [0,0 100x100] "Example"
  HEADING @e2 [2,3 96x8] h1 size:36px "Example Domain"
  LINK @e3 [20,30 15x4] href="https://example.com/more" "More information"
```

- `@eN` is an ephemeral handle for a rendered node.
- `[x,y wxh]` is a rectangle on a 0–100 normalized grid. It is for spatial reasoning, not synthetic clicks.
- `rev` is the revision token.
- For exact CSS pixels, use `find` results (`cssRect` and `viewportRect`) or `observe` with `options.includeSnapshot: true`. That output includes a `Snapshot JSON` section with `cssRect` and state.
- `find` also returns `clippedCssRect`, `sourceId`, `visibility`, `visual`, and `state`; it supports `within` (a handle plus revision), `rect`, `visibleOnly`, `minWidth`, and `minHeight`.
- `observe` with `options.compact:true` returns a compact node list with geometry and labels instead of a full sketch/snapshot. `compactMaxNodes` limits the list.
- `diff` returns structured `changes` (`added`, `removed`, `changed`) when a matching snapshot history exists.
- `mode` can be `viewport`, `document`, or `subtree`. Use `camera` for a specific document rectangle.

Handles are tied to the observation revision. Re-observe after page changes. A handle from an older observation can be reassigned in a newer scene.

`revisionPolicy: "recent"` (bundle config) is an opt-in grace mode for busy pages: an older revision is accepted only when DeepWeb resolves the same source element with unchanged kind/name/text and geometry (2px tolerance) on the same page generation. Default remains `strict`.

## Core loop: open → observe/find → act

```text
deepweb_browser action=open url=https://example.com
deepweb_browser action=find query="More information" kind=LINK
deepweb_browser action=click handle=@e3 revision=<revision from find>
```

`find` searches names, painted text, hrefs, values, and placeholders across the document. It returns `cssRect`, `visibleInViewport`, and `scrollTargetY`.

Clicking uses the resolved viewport point. If the control contains a nested interactive element at that point, normal browser hit testing applies to the nested element.

If the target is offscreen:

```text
deepweb_browser action=scroll_to handle=@e3 revision=<current revision>
deepweb_browser action=find query="More information" kind=LINK
deepweb_browser action=click handle=@e3 revision=<new revision>
```

`scroll_to` is one of the few handle actions that accepts an offscreen target; it scrolls it into view. `click`, `type`, `fill`, `hover`, `select`, and `press` with a handle require a visible, non-occluded target.

## Forms

Use `fill` to edit multiple fields from one revision:

```text
deepweb_browser action=find query="Email" kind=INPUT
deepweb_browser action=find query="Password" kind=INPUT
deepweb_browser action=fill revision=<revision> options={fields:[
  {handle:"@e4", text:"me@example.com", clear:true},
  {handle:"@e5", text:"not-a-real-password", clear:true}
]}
```

All handles are preflighted before the first field is edited. Later fields are re-resolved by their stable `sourceId` if the scene changes after an earlier edit. If a later field fails, earlier edits remain; re-observe before retrying.

Other form actions:

```text
deepweb_browser action=type handle=@e4 revision=<revision> text="me@example.com" options={clear:true}
deepweb_browser action=press key=Enter
deepweb_browser action=select handle=@e6 revision=<revision> options={label:"Blue"}
```

Use `options.submit: true` on `type` or `fill` to press Enter after the edit.

## Playwright compatibility: locators and page code

Use this path for Playwright locators, `page.evaluate`, existing Playwright scripts, and standard DOM/runtime automation. Prefer `deepweb_native` for native DeepWeb capabilities.

The `playwright` action runs an async function body with `page`, `context`, `browser`, `cdp`, `session`, `helpers`, and `assert` in scope:

```js
const button = page.locator('button').filter({ hasText: 'Save' })
await button.click()
return await button.textContent()
```

Use `assert` for automation checks:

```js
assert.equal(await page.title(), 'DeepWeb E2E App')
assert.equal(await page.locator('#status').textContent(), 'Confirmed Ada ada@example.com blue')
return 'assertions passed'
```

To keep a Playwright script in the repository, write an async body to a file inside the workspace and pass `options.file`:

```text
deepweb_browser action=playwright options={file:"tests/login.playwright.js"}
```

`code` and `file` are mutually exclusive. The file is read as an async function body, so it can use `page`, `context`, `browser`, `cdp`, `session`, `helpers`, and `assert`; use `await import(...)` inside the body if you need another Node module.

`session` is a policy-safe facade with `observe`, `find`, `diff`, `resolve`, `refresh`, `url`, and `title`. It does not expose the raw browser or CDP session. `cdp` is a guarded CDP session.

Raw DeepWeb observation through CDP:

```js
return await cdp.send('DeepWeb.observeSpatialScene', {
  mode: 'viewport',
  includeSnapshot: true,
})
```

The plugin blocks new pages/contexts and download-behavior changes through this escape hatch. If you need a new session, use `deepweb_browser action=launch` with a new `sessionId`.

Timeouts stop waiting but do not forcibly cancel already-running page code. The plugin records an in-flight script and blocks subsequent page actions until it settles; `close` remains available. For this reason, keep Playwright snippets short and deterministic.

## Native DeepWeb CDP (preferred for DeepWeb capabilities)

`deepweb_native` has two backends, fixed for the session lifetime. `serve` runs the full 22-method `DeepWeb.*` CDP server; `sdk` runs an isolated Oasis SDK child with events, auth, network rules, watchers, frames, configuration, dialogs, and most native methods. Prefer the native tool whenever the capability exists; use the Playwright bridge only as compatibility:

```text
deepweb_native action=launch url=https://www.photopea.com sessionId=native options={backend:"serve",profileDir:".deepweb/profiles/native",downloadsDir:".deepweb/exports/native"}
deepweb_native action=find sessionId=native params={query:"Canvas",kind:"CANVAS"}
deepweb_native action=call sessionId=native method=DeepWeb.strokeBatch params={handle:"@eCanvas",revision:"<rev>",defaults:{pointerType:"pen",pressureProfile:"taper-both"},actions:[{type:"stroke",points:[{x:20,y:50},{x:50,y:30},{x:80,y:50}]}]}
deepweb_native action=capture sessionId=native path=grid.png params={handle:"@eCanvas",revision:"<rev>",grid:"10x10"}
```

For SDK capabilities:

```text
deepweb_native action=launch sessionId=sdk options={backend:"sdk"}
deepweb_native action=open sessionId=sdk url=https://example.com
deepweb_native action=events sessionId=sdk params={limit:100}
deepweb_native action=network sessionId=sdk params={operation:"add",rule:{action:"deny",match:{urlIncludes:"/analytics"}}}
deepweb_native action=watch sessionId=sdk params={operation:"add",id:"notice",target:"css:#notice",on:"appear"}
deepweb_native action=frames sessionId=sdk params={operation:"list"}
```

`options.backend` accepts `serve`, `sdk`, or `auto`; the host config `nativeBackend` sets the default (`serve`). `auto` picks `serve` for locale/timezone requests and `sdk` otherwise. The SDK backend may launch without a URL and start at `about:blank` so auth can be restored before navigation. `clickPoint`, `stroke`, `strokeBatch`, `setDownloadBehavior`, and gridded captures remain `serve`-only.

Native methods include `stroke`, `strokeBatch`, `clickPoint`, `captureViewportImage` with grid, `findInScene`, `diffSpatialScene`, `selectOption`, `hoverHandle`, `drag`, `fillForm`, `setInputFiles`, `setDownloadBehavior`, `listDownloads`, `scrollToHandle`, and more. `action=call` accepts `DeepWeb.*` or bare native method names; use `deepweb_browser action=cdp` for standard CDP domains. Native file inputs and download paths are workspace-guarded. Native handles/revisions are separate from `deepweb_browser`; load the `deepweb-native` skill for the full method list and painting recipe.

See [PHOTOPEA_NATIVE_PAINTING.md](PHOTOPEA_NATIVE_PAINTING.md) for a complete 583-stroke Photopea painting made through `deepweb_native` only.

## Screenshots and PDF

Viewport screenshot:

```text
deepweb_browser action=screenshot path=.deepweb/exports/viewport.png
```

Handle crop:

```text
deepweb_browser action=find query="Sign in" kind=BUTTON
deepweb_browser action=screenshot handle=@e7 revision=<revision> path=.deepweb/exports/button.png options={padding:12}
```

Full document:

```text
deepweb_browser action=screenshot path=.deepweb/exports/full.png options={fullDocument:true, scale:0.5}
```

VMPrint PDF from the live page:

```text
deepweb_browser action=pdf path=.deepweb/exports/page.pdf options={paperFormat:"A4", mediaType:"screen", layoutMode:"paged"}
```

`mediaType: "print"` uses print CSS and pagination (the DeepWeb default for report output). Use `mediaType: "screen"` for on-screen styling. `layoutMode: "continuous"` produces a single full-height vector sheet.

## Downloads

Set `downloadsDir` when opening the session, then collect completed downloads with the `downloads` action:

```text
deepweb_browser action=open url=https://example.com sessionId=exports options={downloadsDir:".deepweb/exports"}
deepweb_browser action=downloads
```

The action copies captured files into the session `downloadsDir` and returns workspace paths, byte sizes, and MIME types. The raw `DeepWeb.listDownloads` method is still available through `cdp`, but it may report Playwright's temporary artifact paths; prefer `downloads` for workspace files.

## Visual QA

Capture a baseline and a current screenshot, then compare them:

```text
deepweb_browser action=screenshot path=.deepweb/visual-qa/before.png
deepweb_browser action=click handle=@e5 revision=<revision>
deepweb_browser action=screenshot path=.deepweb/visual-qa/after.png
deepweb_visual_diff baseline=.deepweb/visual-qa/before.png current=.deepweb/visual-qa/after.png diff=.deepweb/visual-qa/diff.png
```

`deepweb_visual_diff` returns changed pixels, percentage, bounding box, and `identical`; it writes a transparent-background diff PNG when `diff` is provided. A dimension mismatch returns `ok:false` with both sizes. Use SDL visibility/occlusion checks and Playwright assertions alongside pixels.

## Markdown to review PDF

Use `deepweb_markdown_pdf` when a chat response is long enough to deserve a reviewable PDF:

```text
deepweb_markdown_pdf markdown="# Review\n\n- Item one\n- Item two" title="Review notes" path=review.pdf options={paperFormat:"A4", mediaType:"screen"}
```

Raw HTML is disabled in the Markdown input. The renderer adds print-friendly CSS for headings, tables, code blocks, lists, blockquotes, and links, then uses VMPrint for the PDF. The default output path is `.deepweb/exports/markdown-<timestamp>-<nonce>.pdf`.

Keep the chat response concise and attach the PDF for deeper review. For report composition with research/data, load `deepweb-report-builder`.

## One-shot VMPrint and data capture

`deepweb_print` launches a native DeepWeb SDK worker, captures the page, writes the output, and closes the worker:

```text
deepweb_print url=https://example.com format=pdf path=report.pdf options={paperFormat:"A4", mediaType:"screen"}
deepweb_print url=https://example.com format=png path=page.png options={fullDocument:true, scale:0.5}
deepweb_print html="<h1>Hello</h1>" format=sdl
deepweb_print html="<h1>Hello</h1>" format=sdl-json
```

`format` at the top level selects the output. `options.paperFormat` selects the PDF paper size. `options.frames` (1–120), `intervalMs`, and `startMs` produce a timeline PDF deck. SDL and SDL JSON output are redacted for password/OTP-like values.

## Load the skills

The bundle registers twelve runtime skills. Load the entry skill first:

```text
skill name=deepweb-browser
```

Then load a focused task skill when appropriate:

- `deepweb-playwright-testing` — Playwright locators, assertions, and file-based automation scripts.
- `deepweb-print-publishing` — VMPrint PDF/PNG/SDL publishing, paper/media options, timeline decks, and artifact verification.
- `deepweb-spatial-apps` — complex SDL-first forms, scrolling, dialogs/overlays, canvas drag, and visual QA.
- `deepweb-photopea` — Photopea/Photoshop-class workflows: new document, fill, shapes, text, layer styles, and export.
- `deepweb-web-research` — evidence-backed research on rendered pages with citations and screenshot/PDF archives.
- `deepweb-structured-data` — tables, lists, cards, pagination, and JSON/CSV extraction with validation.
- `deepweb-visual-qa` — baseline/current screenshots, visibility/occlusion checks, responsive viewports, and visual regression.
- `deepweb-report-builder` — compose research/data into self-contained HTML and publish a polished VMPrint report.
- `deepweb-web-debug` — console/page errors, failed requests, DOM/SDL evidence, and reproducible bug reports.
- `deepweb-profile-sessions` — persistent profiles, cookies, isolated multi-account sessions, and cleanup.
- `deepweb-native` — two native backends: `serve` for 22-method CDP (pen painting, `clickPoint`, grid crops) and `sdk` for events, auth, network rules, watchers, frames, configuration, and dialogs.

They are model-facing operating guides and are not replacements for this document; use this document for installation and user-facing setup.

## Security behavior

- `allowPrivateNetwork` defaults to false. DeepWeb's own guard blocks loopback, RFC1918, link-local, and metadata egress.
- `blockedHostnames` adds a hostname denylist. Matching is case-insensitive, blocks subdomains, and normalizes trailing dots.
- Credentials in URLs and non-web URL schemes are rejected by the request policy.
- Upload and output paths must stay inside the session workspace by default. Existing symlink targets are rejected for writing.
- Password/OTP-like values are redacted from SDL, diffs, and structured snapshots. This is structural best-effort redaction; do not echo secrets through `eval`, `html`, `playwright`, or tool text.
- New pages/contexts and download redirection are blocked through Playwright/CDP escape hatches so they cannot bypass the request policy or workspace guard.
- `deepweb_native action=call` accepts `DeepWeb.*` or bare native method names; native file inputs and download paths are workspace-guarded.
- `serve` `blockedHostnames` checks cover the launch/open URL only; the native CDP server does not support `Network.setBlockedURLs`. Use `deepweb_browser` or the `sdk` backend when full redirect/subresource hostname blocking is required. The `sdk` backend applies the shared request policy to all requests; agent network rules compose after it.

## Common errors and recovery

| Result | What to do |
| --- | --- |
| `stale-revision` | Observe or find again, then use the new handle and revision. |
| `not-visible` | Call `scroll_to`, then re-find and retry. |
| `occluded` | Dismiss or close the overlay, then re-observe. |
| `unknown-handle` | The handle is not in the latest observation. Call `find` or `observe`. |
| `revision-required` | Pass the revision returned by the observation/action. |
| `script-in-flight` | Wait for the timed-out script to settle, or close the session. |
| `blocked-cdp-method` | New-page and download-redirection CDP calls are intentionally blocked. |
| `private network` / policy denial | Set `allowPrivateNetwork` only for a trusted target, or adjust `blockedHostnames`. |
| A fixed-position dialog child cannot be clicked | This pre-alpha DeepWeb build may treat the dialog container as the pointer target. Use in-flow UI, `eval`, or a handoff. |

## Example agent prompts

```text
Open https://example.com, observe the page, find the main heading, and summarize it.
```

```text
Open https://example.com, find the "More information" link, click it, and report the new URL.
```

```text
Print https://example.com to .deepweb/exports/example.pdf with A4 screen styling.
```

```text
Use the Playwright locator to read the first paragraph, then close the session.
```

## Clean up

Always close a session when finished:

```text
deepweb_browser action=close sessionId=default
```

The plugin also closes its sessions when the agent is disposed or the bundle is unloaded.

## More detail

- `docs/ARCHITECTURE.md` — process model, observation/control flow, safety controls, and design notes.
- `docs/PLAYWRIGHT.md` — Playwright locator, assertion, and file-script automation.
- `docs/PHOTOPEA.md` — Photopea workflow and plugin-vs-native capability notes.
- `docs/PHOTOPEA_PROMPT_DEMO.md` — prompt-driven Aurora Fjord painting process and metrics.
- `docs/VERIFICATION.md` — automated and live verification results.
- `skill/` — the twelve model-facing runtime skills.
