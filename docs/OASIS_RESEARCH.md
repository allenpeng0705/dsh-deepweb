# Oasis research notes

Research date: 2026-12-25. This note records what the Oasis documentation claims, what the published `@oasiswww/browser@0.1.0-prealpha.13` and `@oasiswww/playwright@0.1.0-prealpha.13` packages actually expose, and the design consequences for the DeepSeek Harness plugin. Vendor claims are labeled as such; package behavior was checked locally.

## 1. What Oasis is

Oasis describes itself as a browser engine written in JavaScript and powered by **VMPrint**, its layout and typesetting core. The project is explicitly **Pre-Alpha** and does not use Chromium, WebKit, or Gecko. It runs as an npm package inside Node.js 22/24/26 and can also expose a loopback Chrome DevTools Protocol (CDP 1.3) server.

The main surfaces are:

- `@oasiswww/browser` — TypeScript/Node SDK (`Oasis.launch`, `OasisSession`) and the `oasis` CLI.
- `oasis print` / `oasis fetch` — one-shot vector PDF, PNG, SDL, or settled HTML.
- `oasis serve` — loopback CDP server with the native `Oasis.*` spatial domain.
- `@oasiswww/playwright` — optional bridge for unmodified Playwright clients.
- Website AI skills — `oasis-browser/SKILL.md` and `oasis-photopea/SKILL.md`.

Primary sources: [homepage](https://www.oasiswww.com/), [start](https://www.oasiswww.com/start/), [library](https://www.oasiswww.com/library/), [engine](https://www.oasiswww.com/engine/), [spatial](https://www.oasiswww.com/spatial/).

## 2. Volume I — VMPrint and print fidelity

The [engine](https://www.oasiswww.com/engine/) and [inside](https://www.oasiswww.com/inside/) pages describe VMPrint as a deterministic four-layer layout microkernel:

1. a document-agnostic simulation layer (logical clock, actor lifecycle, tiered updates, snapshots);
2. colliders, transitions, messaging, checkpoints, and oscillation detection;
3. document semantics (`Packagers`/`Formations`);
4. flat `Page[]`/`Box[]` output with absolute coordinates, pre-shaped runs, and provenance.

Renderers make zero layout decisions. The engine claims one continuous document world with projected page/viewport slices, actor identity across fragments, compiled resistance fields for floats/exclusions, incremental dirty frontiers, anchored checkpoints, and deterministic replay. The [replay](https://www.oasiswww.com/replay/) page covers checkpointing, earliest dirty-frontier replay, and convergence checks. These are architectural claims, not independently reproduced here.

The strong fidelity claim is an “equivalence invariant” for browser-observable results — DOM geometry, pixels, hit tests, SDL, and `@eN` handles — not just screenshots. The site also reports real gaps: WPT Census VIII lists **41,012 / 54,100** strict passes (**75.81%**), and CSS pixel reftests are reported at **81.08%**. Its “1:1” gallery shows Chrome pixel differences from about 1% to 75.79% on some sites. “Exact” and “1:1” should therefore be read as design goals and selected-page evidence, not universal Chrome parity. Sources: [WPT](https://www.oasiswww.com/wpt/), [gallery](https://www.oasiswww.com/gallery/), [research](https://www.oasiswww.com/research/).

### PDF

`renderPdf`/`writeViewportPdf` and `Page.printToPDF` emit **PDF 1.4** from the settled scene. The vendor describes vector content, Flate-compressed streams, deduplicated **Type 3 vector glyph fonts**, images/shading, clickable URI links, and selectable text, all without Chromium or an external PDF library. The timeline variants (`renderPdfTimeline`/`writePdfTimeline`, `options.frames` 1–120) capture a deterministic animated deck.

Print presets in the CLI:

- `report` (default): `@media print`, paged, paper-width layout, shrink-to-fit;
- `app`/`screen`: `@media screen`, paginated desktop fit;
- `scroll`/`continuous`: one full-height sheet at viewport width;
- `deck`: multiple logical-time frames.

The important caveat: the default `report` path uses print CSS and pagination, so “exact onscreen Web → PDF” requires `mediaType: "screen"` when on-screen styling is intended. API options include `format`, `pageSize`, `paperWidth`/`paperHeight`, `landscape`, `margins`/`margin*`, `scale` (0.1–2), `printBackground`, `mediaType`, `layoutMode` (`paged`/`continuous`), `layoutWidth`, `shrinkToFit`, `wrapScrollableCodeBlocks`, `pageRanges`, `compress`, and `title`. Header/footer templates, encryption, PDF/A, tagged accessibility, bookmarks/outlines, and signatures are not exposed in the published type surface. Sources: [print](https://www.oasiswww.com/print/), [publishing](https://www.oasiswww.com/publishing/), [library](https://www.oasiswww.com/library/), and the package’s `dist/index.d.ts`.

### PNG

`renderPng` supports a viewport screenshot, a handle crop (`handle` + optional `revision`), a document-space `rect`, `fullDocument`, `scale` 0.25–2, and padding. The CDP `Oasis.captureViewportImage` additionally offers a 10×10/`NxM` coordinate grid composited on a clone without changing the page. PNG is a raster path; PDF is the vector/paginated path.

### Headless and platform semantics

Oasis defaults to headless. In headless mode the vendor says unobserved cosmetic work is deferred: CSS/SMIL animations collapse to lifecycle boundaries, sustained `requestAnimationFrame` loops back off to 1 Hz, and inline SVG paint is compiled lazily; `show()` restores 60 Hz. This matters for animation/screenshot tests. The native GPU viewer is macOS/Windows; Linux is **headless-only**. The published macOS target is **Apple Silicon arm64**, not x64. Sources: [start](https://www.oasiswww.com/start/), [inside/head](https://www.oasiswww.com/inside/head/), [benchmarks](https://www.oasiswww.com/benchmarks/).

## 3. Volume II — SDL, spatial truth, and revisions

The [spatial](https://www.oasiswww.com/spatial/) and [observation](https://www.oasiswww.com/observation/) material describes the observation plane as a projection of the committed visual scene joined to the Source Ledger. Geometry comes from VMPrint; semantics (tag, ARIA role, computed name, href, live value/checked/selected/expanded/disabled/readonly/focused, placeholder, `sourceId`) come from the DOM/source layer. Nested same-origin iframe sketches are supported. Painted text reflects shaping, `text-transform`, generated content, and ellipsis.

### SDL shape

A sketch header looks like:

```text
SCENE 100x100 mode=viewport url="..." title="..." rev=<token> viewport=WxH scroll=X,Y doc=WxH
<indent><KIND> @eN [x,y wxh] [visual cues] "name or painted text" [state attrs]
```

- `[x,y wxh]` is an integer rectangle on a **0–100** grid for the current aperture, top-left origin. It is for spatial reasoning; never invert it to synthesize a click. The engine resolves `@eN` to floating-point CSS-pixel geometry.
- `@eN` is an ephemeral handle. The node’s stable identity is its `sourceId`; the revision token binds the observation.
- Visual cues include `bg`, `border`, `color`, `muted`, `bold`, `size`, and `z:front`/`z:top-layer`. State flags include `occluded`, `clipped`, `scrollable`, `focused`, `disabled`, `checked`, `selected`, `expanded`, `open`, `required`, `readonly`, `val`, `placeholder`, `options`, and `href`.
- `OFFSCREEN` summarizes landmarks outside the viewport; `ORDER` reports logical-vs-visual reading divergence. `FOCUS` names the focused handle. Overlays can list `overlaps`.
- Kinds include PAGE, HEADER, NAV, MAIN, ASIDE, FOOTER, SEARCH, REGION, MODAL, DIALOG, SECTION, ARTICLE, FORM, LIST, ITEM, TABLE, ROW, FIGURE, DETAILS, GROUP, HEADING, TEXT, LINK, BUTTON, INPUT, TEXTAREA, SELECT, CHECKBOX, RADIO, SWITCH, TAB, MENUITEM, IMG, SVG, CANVAS, MEDIA, IFRAME. The website advertises 38 kinds; the published TypeScript union in this version contains 37 (the docs and type surface have drifted).

### Observation modes and diffs

- `viewport`: current scroll viewport.
- `document`: full document extent.
- `subtree`: descendants rooted at a `handle`.
- `camera`: an explicit document rectangle `{x,y,width,height}` passed alongside one of the modes (the protocol’s mode enum is viewport/document/subtree).

Options include `settle` (default true), `maxBytes` (default about 24 KB viewport / 32 KB document), `includeSnapshot`, `includeOffscreenSummary`, `includeUnpainted`, `includeNestedFrames`, and `pageIndex`. Overflow truncates and reports `nodeCount`/`truncatedNodeCount`.

`findInScene` searches the document scene by case-insensitive substring across name, painted text, href, value, and placeholder, optionally filtered by kind. Results carry `visibleInViewport` and `scrollTargetY`. `diffSpatialScene` compares a prior observation by `sourceId` and reports added/removed/changed/unchanged, scroll, focus, and a compact text diff; a missing baseline returns a fresh sketch. Sources: [protocol](https://www.oasiswww.com/spatial/protocol/), [language](https://www.oasiswww.com/spatial/language/), [scene](https://www.oasiswww.com/spatial/scene/), [apertures](https://www.oasiswww.com/spatial/apertures/), [order](https://www.oasiswww.com/spatial/order/).

### Revision and handle limits

An observation carries a five-part provenance (`pageGeneration`, `acceptedSourceRevision`, `actorWorldRevision`, `sceneRevision`, `presentationRevision`) hashed into an opaque revision token. The documented binding is `{handle, sourceId, revisionToken, apertureKey}`. Before input, Oasis says it validates revision, sourceId/pageGeneration, renderability, and occlusion; a refusal dispatches zero input. The vendor skill says 48 recent revisions are retained per page generation and stationary handles can survive unrelated background ticks if geometry stays within 24 px and content/value/checked state does not change. Navigation/back/forward increment page generation and invalidate old handles.

There are important published-code limits:

- The SDK type surface makes `revision` optional in several methods. **Always pass the revision that came with the handle.**
- In our tests, `resolveSceneHandle` could return `ok: true` with a handle from a different revision resolving to a different element, while reporting the newer revision in `provenance.revisionToken`. The plugin therefore checks that the requested revision is the latest one it observed, compares provenance, and compares the resolved `sourceId` with the latest snapshot before acting. It also refuses `visible: false` and `occluded: true` targets even though the underlying SDK methods do not always enforce those flags before dispatch.
- Handles are not stable across observations. `@eN` numbers can be reassigned; a new revision should be paired with handles from that revision. Do not reuse an old handle with a new revision.
- Oasis’s own docs recommend `findInScene` or structured snapshots rather than parsing SDL text. Dynamic flags shift line shape.

The website’s 22 `Oasis.*` CDP methods are: `observeSpatialScene`, `diffSpatialScene`, `findInScene`, `resolveSceneHandle`, `captureViewportImage`, `clickHandle`, `clickPoint`, `selectOption`, `hoverHandle`, `drag`, `stroke`, `strokeBatch`, `pressKey`, `typeIntoHandle`, `fillForm`, `setInputFiles`, `setDownloadBehavior`, `listDownloads`, `scroll`, `scrollToHandle`, `back`, `forward`. The published **SDK** exposes a smaller set (`observe`, `diff`, `find`, `resolve`, `clickHandle`, `typeIntoHandle`, `fillForm`, `pressKey`, `scroll`, `setInputFiles`, `listDownloads`, PDF/PNG, plus navigation/eval/wait/html/lifecycle). The published **Playwright bridge** exposes even fewer; see below.

### Versus Playwright/ARIA

Playwright/ARIA is mature and cross-browser. ARIA gives roles/names but often omits exact geometry, color, occlusion, and unnamed visual controls. Oasis’s Photopea case study shows an empty `<span>` swatch exposed as `BUTTON bg:#000000` with position, while `ariaSnapshot()` misses it. Oasis reports 0 pilot PNGs vs 7 for Playwright in that case, but text volume was comparable (51.8 KB vs 48.1 KB). The gain is eliminating vision loops, not always reducing text. Canvas interiors remain opaque to SDL; use a crop when pixels matter. Source: [Photopea study](https://www.oasiswww.com/spatial/photopea/).

## 4. Start, library, CLI, and agent skills

The [start](https://www.oasiswww.com/start/) page lists five tracks:

1. native viewer / interactive CLI;
2. TypeScript library and five example scripts;
3. AI agent `SKILL.md` files;
4. one-shot CLI (`print`, `fetch`);
5. unmodified Playwright via the optional bridge.

The official [oasis-browser/SKILL.md](https://www.oasiswww.com/skills/oasis-browser/SKILL.md) recommends: navigate; observe viewport first; use `findInScene` for text/kind searches; `scrollToHandle` or a camera for tall pages; `observe` subtree for dense panels; click/type/fill/press via handles; use `includeDiff:true`; use `captureViewportImage` with a grid only when pixels matter. It warns that stationary handles survive background ticks but genuine moves >24 px, mutation, removal, occlusion, or navigation must fail closed. The official [Photopea skill](https://www.oasiswww.com/skills/oasis-photopea/SKILL.md) adds canvas/pen recipes.

The TypeScript library entry is:

```ts
import * as Oasis from '@oasiswww/browser'
const session = await Oasis.launch({ url: 'https://example.com' })
try {
  const scene = await session.observeSpatialScene({ mode: 'viewport' })
  if (scene.available) console.log(scene.sketch)
  const pdf = await session.renderPdf({ format: 'A4' })
} finally {
  await session.close()
}
```

Node module scripts require `--experimental-vm-modules` (or `NODE_OPTIONS`). The CLI re-execs itself with the needed flags. `allowWithoutVmModules:true` only permits classic scripts; module pages then fail. The CLI and SDK default to ephemeral profiles; `--profile-dir` / `profileDir` gives isolated cookies, localStorage, IndexedDB, downloads, and `./vfs/`. `oasis serve` defaults to SSRF-safe private-network blocking and loopback-only binding; `--allow-private-network` is an explicit opt-out. The Playwright server defaults `allowPrivateNetwork` to **true** in its typed options, so the plugin passes its own default explicitly.

Platform notes: Node >= 22.12; macOS arm64, Windows x64/ARM64, Linux x64/ARM64 headless. One top-level world per instance. No extensions, visual DevTools, DRM/EME, WebRTC, WebGPU, or compressed media codecs in this pre-alpha. Sites that block non-Chrome user agents may fail. Sources: [downloads](https://www.oasiswww.com/downloads/), [advantage](https://www.oasiswww.com/advantage/), [architecture](https://www.oasiswww.com/architecture/).

## 5. What the published packages actually do

We installed from the official registry, not a lagging mirror. The registry’s `latest` at research time was `@oasiswww/browser@0.1.0-prealpha.13` and `@oasiswww/playwright@0.1.0-prealpha.13`; a local npm mirror returned `.8` and produced a peer conflict. Use the official registry when installing. Both packages have no postinstall scripts.

Verified behavior:

- `Oasis.launch` works with `--experimental-vm-modules`; `observeSpatialScene` returns `available`, `revision`, `sketch`, and optionally `snapshot`; handle actions and `renderPdf`/`renderPng` work.
- `oasis serve --playwright` and `launchOasisServer` start a loopback Playwright bridge. Playwright `page.goto`, locators, `evaluate`, screenshots, `page.pdf`, and standard CDP domains work.
- **The bridge exposes only six `Oasis.*` methods**: `observeSpatialScene`, `diffSpatialScene`, `resolveSceneHandle`, `back`, `forward`, `listDownloads`. Calling `Oasis.clickHandle`, `Oasis.findInScene`, `Oasis.clickPoint`, `Oasis.hoverHandle`, `Oasis.selectOption`, `Oasis.drag`, `Oasis.stroke`, `Oasis.setInputFiles`, `Oasis.captureViewportImage`, etc. through it returns “wasn’t found.” Plain `oasis serve` has the larger `Oasis.*` domain but lacks `Runtime.*`/`DOM.*`.
- `page.setContent`, `data:` URLs, and `file:` URLs do not work reliably in this bridge (timeouts or `ERR_INVALID_URL`). HTML can be loaded by navigating to `about:blank` and calling `document.open()/write()/close()` from an evaluated function. This is what the plugin does for `html` input; relative resources then need a `<base>` tag or should be served over HTTP.
- `browser.newPage({ viewport })` did not reliably apply the viewport in our runs; the plugin explicitly calls `page.setViewportSize` after creating the page.
- `Oasis.diffSpatialScene` over the bridge returns a flattened object (`toRevision`, `text`, counts), not the SDK type’s `{revision, diff}` shape. The plugin accepts both.
- `Page.printToPDF` accepts the VMPrint extras `mediaType` and `layoutMode` in the bridge; `page.pdf()` covers standard options. `Page.captureScreenshot` works with clip/scale and capture-beyond-viewport for handle/full-document crops.
- `resolveSceneHandle` can report `visible:false`/`occluded:true` while still returning `ok:true`; it may also resolve a handle against a newer scene than the supplied revision. The plugin validates revision, provenance, sourceId, visibility, and occlusion itself.
- `@oasiswww/playwright`'s actual module exports `startPlaywrightCdpServer` even though its `.d.ts` at `.13` omits it. The Oasis CLI uses that export for `oasis serve --playwright`.

**Playwright support is real.** Oasis's release ships the `@oasiswww/playwright` bridge, and this plugin uses it for Playwright locators, `evaluate`, page APIs, and standard CDP domains. The six-method limitation above is only about native `Oasis.*` CDP commands exposed through that bridge; it is not a statement that Oasis lacks Playwright support. EnvoyHome's managed path chooses the native SDK instead of Playwright, which is an architectural choice rather than a capability limit.

### Cross-check with EnvoyHome

The local `../EnvoyHome` `oasis` branch is a useful independent integration. Its managed browser uses `@oasiswww/browser@0.1.0-prealpha.8` through the native SDK rather than the Playwright bridge. Its findings and code confirm the same surface split:

- `docs/oasis-browser.md` and `design_doc/analysis/oasis-playwright-parity.md` distinguish the 22-method `Oasis.*` CDP domain from the smaller SDK class. `selectOption`, `drag`, `hoverHandle`, `stroke`, `captureViewportImage`, and `scrollToHandle` are CDP-only; the SDK has the core observation/action set.
- EnvoyHome's `packages/daemon/src/browser-oasis.ts` uses Oasis `requestPolicy` (prealpha.8) for hostname/credential/private-address rules, redacts password/OTP-like values from snapshots and SDL, adds DOM form attributes missing from the spatial state, and uses the prealpha runtime `.page` pointer dispatchers to implement hover/drag/stroke while the public SDK lacks those methods.
- Its Playwright-parity notes say Playwright was retired as EnvoyHome's managed driver because Oasis's native SDK covers its loop, not because Oasis lacks Playwright support. Oasis's release bridge is the path this plugin uses.
- This plugin adopted EnvoyHome's request-policy and sensitive-value-redaction practices. It keeps the Playwright bridge for locators and uses its own revision/provenance/sourceId checks around the bridge's `resolveSceneHandle`.

## 6. Security, licensing, and maturity

- **License:** `@oasiswww/browser` is proprietary software under an Oasis Pre-Alpha Proprietary Evaluation & Binary License. The bundled license grants a revocable, non-transferable, non-sublicensable license for precompiled personal/internal evaluation and restricts redistribution, modification, derivative works, reverse engineering, and public competitive benchmarking. Contact Oasis for commercial/embedded terms. Review the package `LICENSE` before redistributing the plugin or making it a product dependency. The [patents page](https://www.oasiswww.com/patents/) lists four pending U.S. provisionals (64/012,540; 64/045,067; 64/099,276; 64/222,265); publication grants no patent or source license.
- **Security:** Oasis denies loopback/RFC1918/CGNAT/link-local/metadata egress by default and claims DNS-pinning across navigations, redirects, subresources, iframes, workers, and WebSockets. The plugin also attaches an SDK `requestPolicy` that rejects credential-bearing URLs, non-web protocols, and configured hostnames before bytes are sent. Page scripts run in host-API-free Node `vm` realms; `node:vm` is not an OS security boundary. For hostile pages, use a separate process/account/container and do not rely on vm containment alone. Our plugin keeps the browser in a child process, redacts password/OTP-like values from SDL/diffs/snapshots, and restricts uploads/outputs to the workspace by default.
- **Maturity:** Pre-Alpha. WPT gaps include WebGL 0/8, WebRTC 1/236, editing 10/186, CSS Layout API 2/142; Acid3 is 96/100. The vendor acknowledges unresolved Service Worker microtask-order work. Headless deferral changes animation timing. The 40×–79× native-layout numbers on the site belong to an in-progress Rust core, not the shipping JS runtime.
- **Benchmarks:** vendor-run on Apple M4 Max/macOS 15.7.9/Node 26.8.1/Chrome 159; average physical footprint 241.1 MB vs Chrome 271.0 MB on six pages, but Oasis loses on CSS Zen Garden. Do not treat these as independent or as plugin overhead measurements. Source: [benchmarks](https://www.oasiswww.com/benchmarks/).

## 7. Design consequences for this DSH plugin

1. **Never assume the DSH Host has vm modules.** The plugin starts `bridge-child.mjs` with `--experimental-vm-modules`; that child launches Oasis through the SDK with `requestPolicy` and attaches the Playwright bridge to the same browser via `startPlaywrightCdpServer`. It also starts a native SDK worker for one-shot printing. No Host restart is required. The child uses the prealpha runtime `session.browser` object (not in the `.d.ts`); the plugin pins `0.1.0-prealpha.13`, and an Oasis upgrade must re-verify this attachment.
2. **Use the Playwright bridge for locators, but treat it as a protocol layer.** Playwright provides locators, `evaluate`, CDP `Runtime`/`DOM`, and page APIs without a Chromium binary. The plugin validates handles through the bridge’s `Oasis.resolveSceneHandle`, then targets the DOM element at the resolved viewport point via a temporary marker and a Playwright locator. This supplies revision-locked actions while retaining Playwright’s locator ergonomics.
3. **Do not trust the bridge for `find`.** `findInScene` is unavailable there. The plugin requests a document snapshot and implements the same search/ranking over structured nodes, returning exact `cssRect` and visibility.
4. **Fail closed above Oasis.** The plugin requires the latest revision, checks provenance and sourceId, refuses offscreen/occluded targets, preflights all fill fields, and requires re-observation after changes. It never synthesizes clicks from 0–100 SDL coordinates.
5. **Separate one-shot VMPrint from live state.** `oasis_print` uses the native SDK in a fresh worker, so it can expose PDF presets, timeline frames, screen/continuous modes, and SDL/HTML output. The live `oasis_browser` `pdf` action uses `Page.printToPDF` with VMPrint options and the current page state.
6. **Keep the plugin host-only and skill-guided.** Two tools keep the always-on schema small; the `oasis-browser` runtime skill carries the detailed loop and caveats on demand. Sessions are per agent/session, serialized per session, and cleaned up on agent disposal and plugin unload.
7. **Make the limitations visible.** Metadata and README state that Oasis is pre-alpha, the Playwright bridge has six native `Oasis.*` CDP methods (while Playwright itself is supported), private-network egress is blocked by default, and the license is proprietary. The plugin does not pretend to be a universal Chrome replacement.

## 8. Sources read

English documentation and technical volumes:

- Home, [start](https://www.oasiswww.com/start/), [library](https://www.oasiswww.com/library/), [downloads](https://www.oasiswww.com/downloads/), [docs](https://www.oasiswww.com/docs/)
- [Engine / Volume I](https://www.oasiswww.com/engine/), [print](https://www.oasiswww.com/print/), [publishing](https://www.oasiswww.com/publishing/), [inside](https://www.oasiswww.com/inside/) and its head/microkernel/network/physics/pipeline/vfs pages, [architecture](https://www.oasiswww.com/architecture/), [world](https://www.oasiswww.com/world/), [exclusion](https://www.oasiswww.com/exclusion/), [replay](https://www.oasiswww.com/replay/), [observation](https://www.oasiswww.com/observation/)
- [Spatial / Volume II](https://www.oasiswww.com/spatial/), [protocol](https://www.oasiswww.com/spatial/protocol/), [language](https://www.oasiswww.com/spatial/language/), [scene](https://www.oasiswww.com/spatial/scene/), [identity](https://www.oasiswww.com/spatial/identity/), [apertures](https://www.oasiswww.com/spatial/apertures/), [order](https://www.oasiswww.com/spatial/order/), [gesture](https://www.oasiswww.com/spatial/gesture/), [specimen](https://www.oasiswww.com/spatial/specimen/), [ontology](https://www.oasiswww.com/ontology/), [glossary](https://www.oasiswww.com/glossary/), [Photopea](https://www.oasiswww.com/spatial/photopea/)
- [oasis-browser skill](https://www.oasiswww.com/skills/oasis-browser/SKILL.md), [oasis-photopea skill](https://www.oasiswww.com/skills/oasis-photopea/SKILL.md)
- [advantage](https://www.oasiswww.com/advantage/), [benchmarks](https://www.oasiswww.com/benchmarks/), [WPT](https://www.oasiswww.com/wpt/), [research](https://www.oasiswww.com/research/), [whitepaper](https://www.oasiswww.com/whitepaper/), [live web](https://www.oasiswww.com/live-web/), [gallery](https://www.oasiswww.com/gallery/), [work](https://www.oasiswww.com/work/), [patents](https://www.oasiswww.com/patents/), [contact](https://www.oasiswww.com/contact/)

Published package sources:

- `@oasiswww/browser@0.1.0-prealpha.13` `dist/index.d.ts`, `package.json`, `README.md`, `bin/oasis.mjs`, CLI help, and license.
- `@oasiswww/playwright@0.1.0-prealpha.13` `dist/index.d.ts`, `dist/types.d.ts`, `README.md`, `package.json`, CLI help, and actual module exports.
- Local smoke tests against the packages (see `test/` and `docs/VERIFICATION.md`).
- Local EnvoyHome cross-check: `../EnvoyHome/docs/oasis-browser.md`, `../EnvoyHome/packages/daemon/src/browser-oasis.ts`, `../EnvoyHome/packages/daemon/src/browser-request-policy.ts`, `../EnvoyHome/design_doc/analysis/oasis-playwright-parity.md`.
