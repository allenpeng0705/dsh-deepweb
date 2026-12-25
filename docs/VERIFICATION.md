# Verification

Date: 2026-12-25. DSH version: `0.3.0-rc.4`; profile: `web`; Node: `24.11.1`; host: macOS arm64.

## Automated tests

`npm test` passed 44/44 tests in about 44.0 s:

- Oasis bridge session: open HTML, observe SDL, find with `cssRect`, click with revision, type, select, evaluate, scroll to an offscreen button, handle crop, full-document screenshot, VMPrint PDF, Playwright snippet, CDP `Page.getFrameTree`, and close.
- Fail-closed behavior: stale revision is refused after an action; an offscreen target is refused until scrolled into view.
- Interaction actions: two-field `fill`, `press`, `hover`, pointer `drag`, relative `scroll`, `wait`, and `diff`.
- `oasis_print` native worker: PDF, PNG, SDL, SDL JSON, and settled HTML, including PDF/PNG signature checks.
- Unit tests: URL normalization, session-id validation, scene search ranking, and workspace symlink-escape rejection.
- Tool-boundary test: `apply` registers all five tools and all twelve runtime skills (`oasis-browser`, `oasis-playwright-testing`, `oasis-print-publishing`, `oasis-spatial-apps`, `oasis-photopea`, `oasis-web-research`, `oasis-structured-data`, `oasis-visual-qa`, `oasis-report-builder`, `oasis-web-debug`, `oasis-profile-sessions`, `oasis-native`), unknown action options are rejected, and output contains no `undefined` values; `oasis_print` uses `paperFormat`.
- Native Oasis CDP test: `oasis_native` launched a separate `oasis serve` session, found the canvas, executed `Oasis.strokeBatch`, confirmed `pointerType:pen` and pressure > 0, saved a gridded `captureViewportImage` PNG, and closed the session. It also rejected standard CDP through `call` and outside-workspace `setInputFiles`/`setDownloadBehavior`/capture paths.
- Native method coverage: a local page exercised all 22 `Oasis.*` methods—observe, find, resolve, clickHandle, clickPoint, diff, select, hover, drag, stroke, strokeBatch, pressKey, type, fillForm, setInputFiles, setDownloadBehavior, listDownloads, scroll, scrollToHandle, captureViewportImage, back, and forward. The test asserts the complete method set was called.
- Native lifecycle/policy: no-session errors, blocked-hostname and invalid-URL rejection, `maxNativeSessionsPerAgent`, close/reopen, and the `--ephemeral` default without `profileDir`.
- Native redaction/validation: native `observe`/`call` snapshots redact password/token values, native `findInScene` matches never expose sensitive href values, and invalid `setInputFiles`/`setDownloadBehavior` parameter shapes are rejected.
- Native persistent profile: a cookie survives close/reopen with `profileDir`; a session without `profileDir` does not inherit it.
- README regression: English/Chinese READMEs link to each other, logo/native-demo assets exist, the native demo is referenced in both languages, scripted Photopea demos are absent, and `README.zh.md` is included in package files.
- Security tests: request policy blocks credentials, non-web protocols, and configured hostnames; password/OTP-like values are redacted from SDL, diffs, and structured snapshots in a live Oasis session.
- Print redaction: one-shot `oasis_print` SDL and SDL JSON omit password/token-like values; browser URLs are restricted to http(s).
- Snapshot visibility: `observe` with `includeSnapshot:true` now renders redacted `Snapshot JSON` in the model-facing text, and Oasis-shaped values returned through `eval`/`playwright` are structurally redacted too.
- Security regression coverage: trailing-dot hostname blocking, symlink output-target rejection, href/placeholder/options redaction, stale `resolve` rejection, cleanup during startup, and blocked Playwright page creation/CDP target and download changes.
- Metadata test: scoped package name, row-id prefix, `dsh.bundle.patch`, `engines.dsh`, locale titles/descriptions, icon export, and skill file are checked.
- End-to-end tool flow: a local HTTP app exercises open, multi-field fill, select, dialog, drag, scroll, screenshot, live PDF, one-shot `oasis_print` PDF/SDL, and close through the plugin tool handlers. It also runs Playwright locator assertions with the in-scope `assert` API and a workspace Playwright script via `options.file`.
- Skill integrity: all twelve runtime skills have unique names/descriptions, non-empty content, matching files, valid browser-action and print-format references, and documentation coverage; `registerSkill:false` keeps tools but registers no skills.
- Web-debug workflow: a local page with `console.error`, `console.warn`, an uncaught error, an unhandled rejection, and a 404 fetch is instrumented with `page.addInitScript`; the test captures all five, plus a screenshot and SDL observation. Playwright `page.on` and CDP `Runtime`/`Network` events were confirmed not to forward through this bridge.
- Profile workflow: a persistent cookie (`Max-Age`) survives closing and reopening the same `profileDir`; a different profile remains logged out. A session cookie without expiry does not persist, as expected.
- Download workflow: a local attachment download is clicked and the new `downloads` action copies it from Oasis's Playwright artifact directory into the session `downloadsDir`; filename, byte length, and content are verified.
- Navigation: click through `/a` → `/b`, then `back` → `/a`, `forward` → `/b`, and `reload` → `/b`, with fresh SDL after each step. Back/forward use `Oasis.back`/`Oasis.forward` and the observed URL/title, because the bridge's `Page.getNavigationHistory` is unavailable and Playwright's `page.url()` can remain stale after Oasis history navigation.
- Sessions: two `sessionId` values keep distinct titles; a third session is refused at `maxSessionsPerAgent: 2`; closing one allows a new session.
- Timeouts: an `eval` or `playwright` script that exceeds `timeoutMs` reports `eval-timeout`/`playwright-timeout`; a following action reports `script-in-flight`; after the script settles, the next action succeeds and sees its late page update.
- Timeline print: `runPrint` with `frames: 2` and `intervalMs` produces a valid PDF deck.
- Structured data: Playwright `locator.evaluateAll` extracts a table into two asserted rows.
- Visual diff: the `oasis_visual_diff` tool detects a real color change from before/after Oasis screenshots, returns changed-pixel metrics and a bounding box, writes a PNG diff, reports identical images as zero changes, and reports dimension mismatches with both sizes.
- Markdown PDF: `markdown-it` rendering disables raw HTML, renders tables/code/links safely, and `oasis_markdown_pdf` writes a valid workspace PDF.
- SDL refinements: `observe compact:true` returns compact geometry/labels without sketch/snapshot; `find` returns `viewportRect`, `sourceId`, visibility, and other geometry/state fields and supports `within`/`rect`/`visibleOnly`/`minWidth`/`minHeight`; structured `diff` reports added/removed/changed nodes.
- Revision policy: strict rejects an older revision; opt-in recent accepts a stationary old handle after an unrelated scene change and rejects a target whose text changed. Default remains strict.

The tests run real Oasis child processes; they do not mock Oasis.

## Live DSH installation

`plugin_manager install_bundle` installed the local directory with:

- bundle: `@deepseek-ai/dsh-oasis-browser@0.1.0`
- source: `link:/Users/shileipeng/Documents/mygithub/oasis-deepseek`
- result: `application: applied`
- enabled: true, warnings: none

The live registry then showed:

- `oasis_browser`, `oasis_print`, `oasis_visual_diff`, `oasis_markdown_pdf`, and `oasis_native` in `Tool.listTools`.
- `oasis-browser`, `oasis-playwright-testing`, `oasis-print-publishing`, `oasis-spatial-apps`, `oasis-photopea`, `oasis-web-research`, `oasis-structured-data`, `oasis-visual-qa`, `oasis-report-builder`, `oasis-web-debug`, `oasis-profile-sessions`, and `oasis-native` in the runtime skill catalog.
- `include:@deepseek-ai/dsh-oasis-browser:host` with `fiberPhase: active`.
- `Config.listConfigs` status `schema` for `@deepseek-ai/dsh-oasis-browser`.

The local dependency link means edits are picked up by `plugin_manager set_plugin` on the row (with `enabled: true`); this was used after fixing an issue.

The package was then renamed to the full DSH-style identity `@deepseek-ai/dsh-oasis-browser` with loader row `@deepseek-ai/dsh-oasis-browser:host`. The old bundle was removed, the new bundle was installed with `application: applied`, and a fresh live check confirmed both tools, the skill, Config schema, open/find/click/close, and `oasis_print` still work.

The bridge child now launches the Oasis SDK with `requestPolicy`, then attaches the Playwright bridge to that same browser. A manual check with `blockedHostnames:["example.com"]` failed navigation with `ERR_FAILED (hostname blocked by policy: example.com)`, confirming the policy reaches the Playwright-controlled page.

## Fresh-agent live calls

A fresh subagent, seeing only the newly registered tools and skill, successfully exercised:

1. `oasis_browser action=open url=https://example.com` — returned a revision and a 100×100 SDL sketch.
2. `oasis_browser action=find query=documentation kind=TEXT` — returned two matches with exact `cssRect`.
3. `oasis_browser action=playwright` — Playwright locator `page.locator('p').first().textContent()` returned the expected paragraph.
4. `oasis_browser action=close` — closed the session.
5. After the output-sanitization fix, `oasis_print` with `format=sdl` and `format=html` returned inline output; `format=pdf path=.oasis/verification/test.pdf options={"format":"A4","mediaType":"screen"}` produced a 9,266-byte PDF.
6. A second live `oasis_browser` run with raw HTML: find `BUTTON @e3 "Go"`, click with the same revision, returned a diff showing `~ BUTTON @e3 "OK"`, then closed.
7. Final regression: `oasis_print` with `options.paperFormat:"A4"` produced a 7,803-byte PDF; `oasis_browser` open/find/click/close passed; and `observe` with the misspelled option `includeSnapshots` was rejected with the allowed-option list.
8. EnvoyHome-inspired follow-up: a live redaction probe found that `observe(includeSnapshot:true)` did not render the snapshot in model-facing text and that a raw `playwright`/CDP snapshot escaped redaction. Both were fixed: `Snapshot JSON` is now included in text, and Oasis-shaped `eval`/`playwright` results are structurally redacted. A fresh live check confirmed neither the password nor token value appears in SDL, snapshot JSON, or the raw CDP escape result.
9. Hardened final check: the installed bundle redacted password, token, and `href` query values; `browser.newPage()` was disabled; `session.cdp` was absent; and `Browser.setDownloadBehavior` was rejected as a blocked CDP method. Find/click/close still passed.
10. Live complex DSH-tool workflow: the installed `oasis_browser` and `oasis_print` tools ran a local multi-step app end to end—open, two-field fill, select, dialog confirmation, canvas drag (15 pointer events), scroll-to and click, full-document screenshot, live PDF, one-shot PDF and SDL, and close. Outputs: `.oasis/live-e2e/shot.png`, `live.pdf`, `print.pdf`.
11. Playwright automation live check: inline `playwright` code used `assert` with `page.title()` and returned `playwright-inline-assert-ok`; a workspace `playwright-live-check.js` body used `assert.match` and `page.locator(...).textContent()` and returned `playwright-file-assert-ok`; the session closed cleanly.
12. Photopea skill review and smoke check: reviewed Oasis's public `oasis-photopea/SKILL.md` and Photopea study and adapted the recipes to this plugin's action set (native `Oasis.stroke`/`strokeBatch`/grid crops are not on the Playwright bridge; `Oasis.setDownloadBehavior` is blocked). Live: the first open showed the marketing page; clicking **Start using Photopea** loaded the editor; File → New... exposed the New Project dialog; Name `OasisSmoke`, Width `400`, Height `300`, and Create produced an `OasisSmoke.psd` tab and canvas. Photopea revision churn caused stale-revision retries; re-observe and the Playwright fallback worked. Session closed. Screenshot: `.oasis/exports/photopea-smoke/smoke.png`.
13. Live visual-diff check: installed `oasis_visual_diff` compared 1280x800 before/after screenshots, reporting 16,000/1,024,000 changed pixels (1.5625%) with bounds `{x:8,y:80,w:160,h:100}` and writing `.oasis/visual-qa/live-diff.png`. Baseline-vs-itself reported identical; session closed.
14. Live Markdown PDF check: installed `oasis_markdown_pdf` rendered a Markdown document with heading, table, fenced code, list, blockquote, and link to `.oasis/exports/markdown-live.pdf` (77,766 bytes, PDF 1.4, one page, starts with `%PDF-`).
15. Live SDL refinement check: `observe {compact:true}` returned 6 compact nodes with `viewportRect`/`sourceId` and no sketch/snapshot; `find` returned `viewportRect` and supported `within`, `visibleOnly`, and `minWidth`; `diff` returned `changes` with +1 added, ~1 changed, -1 removed. The viewport-mode diff correctly excluded an offscreen appended node.
16. Photopea painting demo: `examples/photopea-alpine-twilight.js` was passed through Photopea's URL script API and rendered a 13-layer, 1024×768 Alpine Twilight scene (sky, stars, moon, three mountain ranges, lake, cabin, pines, snow). The editor screenshot is `.oasis/exports/photopea-painting.png` (1280×800, 118,829 bytes); exported PNG `Oasis Alpine Twilight.png` is 14,948 bytes with SHA-256 `e65d6919b8870c698a9f70a83c228d1dcc0e8231590b75f47d66b2c26fe5a741`. Photopea's `app`/`SolidColor` globals are not visible to `page.evaluate`; the URL script API is the working script path.
17. Prompt-driven Photopea demo: a fresh subagent read `examples/photopea-prompt-brief.md`, authored `examples/photopea-aurora-fjord.js` (35,076 bytes; 33 named layers + Background = 34; 1,563 fills; 11 blurs), rendered twice, and exported a 1280×800 PNG (347,982 bytes; SHA-256 `7d72ee5fe0cb275ccbe9b5e04bc10671247b8e07a42fac4ecc17ea455653bcce`). First-render metrics and the revision are recorded in `docs/PHOTOPEA_AURORA_FJORD_CRITIQUE.md`; visual review was programmatic because the model has no image input. This is prompt-driven code generation, not diffusion or native `Oasis.strokeBatch` painting.
18. Native Oasis Photopea painting: a blank 1024×768 document was painted through the installed `oasis_native` tool only—no Photopea URL script, no `page.evaluate`, no Playwright painting, and no imported image. It used 38 `Oasis.strokeBatch` calls, 583 strokes, 8,092 pointer samples, 32 foreground colors, and 5 layers. Final PNG: 461,601 bytes, SHA-256 `8e088825bfcf879eed47923dbf2876b846cb8f6c74bcda77dd4fa4f577b1e287`, 52,882 unique colors. Artifacts: `docs/assets/photopea-native-painting.png`, `docs/assets/photopea-native-painting-editor.png`, `docs/assets/photopea-native-paint-grid.png`; report: `examples/photopea-native-painting-report.md`.

### Defect found and fixed

The first fresh-agent run found that every `oasis_print` call failed DSH output validation with `value is not lossless JSON`: the canonical result contained optional `undefined` properties. `cleanJson()` now strips `undefined`, functions, symbols, and non-finite numbers at both tool boundaries. The second live run passed all print formats and browser actions.

## Headed path

A separate local smoke test with `headless:false` launched Oasis through the SDK-launched bridge with its native viewer, opened an HTML page, observed it, and closed it successfully. This path was exercised on macOS arm64; Linux is headless-only.

## Display and visual verification

The plugin has a localized title/description (`en`, `zh`) and an original 36×36 SVG icon. The live DSH GUI at `http://127.0.0.1:3080/` presented its **Connect to this Host** login page to a fresh browser session, so the Plugin Manager row/detail/icon rendering could not be visually inspected without using the user's credentials. No credentials or tokens were sought. The manifest metadata, locale JSON, icon SVG, and installed file list were checked statically. Rendered display remains visually unverified.

The plugin is Host-only; there is no custom page/panel to review. A UX reviewer subagent reviewed discoverability, metadata, skill/readme flow, and limitations; the findings are recorded in the final delivery report.

The review found no blocking issues. The fixes applied were: implemented the documented `scroll_to` `align` option; renamed the one-shot PDF paper-size option to `paperFormat` (keeping `options.format` as a compatibility alias) to avoid confusion with the top-level output format; rejected unknown action options instead of silently ignoring them; added saved-path confirmation for text `oasis_print` output; corrected VMPrint/PNG wording; added descriptions to the Config schema fields; darkened the icon's secondary strokes for light-mode contrast; and replaced inert relative README links with code-style file references.

## Remaining limits

- Oasis is pre-alpha; compatibility and fidelity are not Chrome parity.
- The published Playwright bridge exposes six `Oasis.*` CDP methods, not all 22. The plugin's handle actions use `Oasis.resolveSceneHandle` plus Playwright locators; plain `oasis serve` has the larger Oasis domain but lacks Runtime/DOM.
- Playwright `page.on` and CDP `Runtime`/`Network` event delivery is not reliable through this bridge; the `oasis-web-debug` skill uses in-page instrumentation (`page.addInitScript`) for console, error, and fetch capture.
- Playwright `Page.getNavigationHistory`/`page.goBack`/`page.goForward` are unavailable through this bridge; the plugin uses `Oasis.back`/`Oasis.forward`, then reads URL/title from the fresh SDL observation because `page.url()` can be stale after history navigation.
- Photopea's W3C pen-pressure painting (`Oasis.stroke`/`Oasis.strokeBatch`) and gridded `captureViewportImage` crops are not available through the Playwright bridge; use the separate `oasis_native` tool (native 22-method CDP) for them. The `oasis-photopea` skill covers SDL UI piloting and Playwright-mouse fallback.
- Native `blockedHostnames` enforcement covers launch/open URLs only; the native `oasis serve` surface rejects `Network.setBlockedURLs`. Redirects/subresources use Oasis's private-network guard, not the extra hostname list. Use `oasis_browser` when full request-policy enforcement is required.
- Session cookies without `Max-Age`/`Expires` may not survive closing the browser; persistent logins need the site's remember-me flow, an expiring cookie, or a trusted `cookiesFile`.
- `revisionPolicy:"recent"` is opt-in and intentionally narrow: same page generation, source element, kind/name/text, and geometry within 2px. The default remains `strict`.
- Oasis release Playwright support is used for locators/evaluate/CDP; the six-method note refers only to native `Oasis.*` CDP commands through the bridge. EnvoyHome's native-SDK adapter was cross-checked for this distinction.
- `page.setContent` and data/file URLs are unreliable in this bridge; HTML input uses `about:blank` + `document.write`.
- Visual plugin-row/icon verification was blocked by the GUI login page, not by a plugin error.
- Observed Oasis pre-alpha limitation: a `position:fixed`/`z-index` dialog intercepted pointer events over its own child button. The E2E test uses an in-flow dialog; fixed overlays may need a different UI or a handoff.
- The bundle depends on the proprietary Oasis pre-alpha packages; review their license before redistribution.
