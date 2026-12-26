# DeepWeb architecture

`@deepseek-ai/dsh-deepweb` turns a page rendered in Node.js into structured observations, controllable handles, Playwright automation, and printable artifacts. This note describes the functional pieces and the constraints that shape them.

## Surfaces

| Surface | What it provides |
| --- | --- |
| `deepweb_browser` | Per-agent, per-session page control: SDL `observe`/`find`/`diff`, revision-locked actions, screenshots, PDF, evaluation, Playwright scripts, and standard CDP. |
| `deepweb_native` | A separate native session with two backends: `serve` for the complete 22-method `DeepWeb.*` CDP surface (stroke/strokeBatch, clickPoint, gridded capture, native find/diff/fill, file inputs, downloads) and `sdk` for isolated Oasis 0.18 events, auth, network rules, watchers, frames, configuration, and dialogs. |
| `deepweb_print` | One-shot capture of a URL or HTML as vector PDF, PNG, SDL, SDL JSON, or settled HTML. |
| `deepweb_visual_diff` | Pixel comparison of two workspace PNGs with changed pixels, bounds, and an optional diff image. |
| `deepweb_markdown_pdf` | Safe Markdown → print-friendly HTML → vector PDF. |
| Runtime skills | Twelve playbooks: `deepweb-browser`, `deepweb-native`, `deepweb-playwright-testing`, `deepweb-print-publishing`, `deepweb-spatial-apps`, `deepweb-photopea`, `deepweb-web-research`, `deepweb-structured-data`, `deepweb-visual-qa`, `deepweb-report-builder`, `deepweb-web-debug`, and `deepweb-profile-sessions`. |

## Observation model

`deepweb_browser` observes a settled page through a text-first spatial scene (SDL): `@eN` handles, roles, text, state, links, 0–100 geometry, and visual cues. `observe` can return a sketch, a structured snapshot, a compact node list, or a subtree/document view. `find` searches snapshot nodes and returns exact `cssRect`, `viewportRect`, `clippedCssRect`, `sourceId`, visibility, state, and scroll target information. `diff` returns source-matched changes.

Handles are revision-bound. The default `revisionPolicy: "strict"` requires the latest revision; the optional `recent` policy accepts an older handle only when the engine resolves the same source element with unchanged kind, name, text, and geometry within 2 px on the same page generation. Before acting, the plugin checks provenance, visibility, and occlusion, and refuses offscreen, hidden, or occluded targets. A failed action never falls back to guessed coordinates.

SDL `[x,y wxh]` values are normalized to 0–100. They are for reasoning about layout, not for synthetic click coordinates. Use interactive actions with `@eN` handles; use `cssRect`/`viewportRect` from `find` for exact pixels.

The Playwright compatibility bridge exposes six native `DeepWeb.*` CDP methods: `DeepWeb.observeSpatialScene`, `DeepWeb.diffSpatialScene`, `DeepWeb.resolveSceneHandle`, `DeepWeb.back`, `DeepWeb.forward`, and `DeepWeb.listDownloads`. The plugin implements `find` over structured snapshot nodes and performs handle actions through the resolved DOM target. For the remaining native methods, use `deepweb_native`; the `serve` backend has all 22, and the `sdk` backend covers most methods plus the SDK-only actions.

## Session and process model

- `deepweb_browser` launches a bridge child with `--experimental-vm-modules`. The child creates the engine session with the plugin's request policy, attaches the Playwright CDP server to the same browser, and reports its loopback endpoints. The Playwright bridge is the protocol layer for locators, `page.evaluate`, assertions, and standard CDP domains.
- `deepweb_native` starts either a separate native CDP server process (`serve`) or an isolated Oasis SDK child (`sdk`). Its handle and revision space is independent from `deepweb_browser`; do not mix them.
- `deepweb_print` runs a short-lived native SDK worker per request. It does not reuse live page state.
- Page sessions are scoped by agent and `sessionId`. `maxSessionsPerAgent` and `maxNativeSessionsPerAgent` bound concurrent sessions. `profileDir`, `cookiesFile`, and `downloadsDir` support persistent or isolated accounts and workspace-contained outputs.
- `revisionPolicy`, timeouts, output limits, and the security settings below are configurable in `cordis.patch.yml`.

The DSH Host does not need experimental Node flags. The plugin starts its child processes with the required flag. The engine can also fall back to an isolated worker when plain Node lacks it; the plugin does not rely on that fallback.

## Safety controls

- **Request policy:** refuse credential-bearing URLs, non-web schemes, configured `blockedHostnames` (case-insensitive, trailing-dot-safe), and private-network egress unless `allowPrivateNetwork` is explicitly enabled for a trusted target.
- **Native caveat:** for `deepweb_native` `serve`, the extra `blockedHostnames` check covers the launch/open URL only. The native server cannot set `Network.setBlockedURLs` through this surface, so redirects and subresources are not checked against that extra list; private-network blocking still applies. The `sdk` backend applies the shared request policy to all requests. Use `deepweb_browser` or `sdk` when full request-policy enforcement is required.
- **Workspace guard:** upload and output paths must stay inside the session workspace; symlink escapes are rejected.
- **Redaction:** password- and OTP-like values are removed from SDL, snapshots, diffs, and structured results through best-effort structural redaction. Do not deliberately echo secrets through `eval`, `html`, or Playwright.
- **Escape hatches:** `playwright` and `eval` run with Host permissions. Timeouts stop waiting but do not recall an in-flight script; while one is pending, later page actions are blocked. Creating pages/contexts and redirecting downloads is refused so those paths cannot bypass policy or path guards.
- **Native validation:** `deepweb_native action=call` accepts `DeepWeb.*` or bare native method names. File inputs, download destinations, and capture paths are workspace-guarded and parameter shapes are validated. SDK-only actions on a serve session return `backend-unsupported`.

## Output

VMPrint turns live pages, HTML, or Markdown into vector PDF and PNG output inside the Node process. Sources include the current page (`deepweb_browser action=pdf`), a URL/HTML one-shot (`deepweb_print`), and Markdown (`deepweb_markdown_pdf`). Options cover paper size, `mediaType` (`print`/`screen`), `layoutMode` (`paged`/`continuous`), margins, landscape, scale, page ranges, backgrounds, and timeline frames. `deepweb_visual_diff` uses pixelmatch for changed-pixel metrics and optional transparent diff PNGs.

## Known constraints

- The bundled browser engine is pre-alpha. It is not a drop-in Chrome replacement; unsupported or partial areas include WebGL, WebRTC, editing coverage, media codecs, extensions, DRM, and some anti-bot sites.
- The Playwright bridge exposes six native spatial CDP methods; the full 22-method surface requires `deepweb_native` `serve`. The `sdk` backend adds events, auth, network rules, watchers, frames, configuration, and dialogs.
- `deepweb_browser` and `deepweb_native` sessions cannot exchange handles or revisions.
- Some fixed-position dialog children can resolve to the dialog container as the pointer target. Prefer in-flow UI, `eval`, or a handoff when this occurs.
- A timed-out `eval`/Playwright script can still finish in the page. Wait for settlement or close the session.

## Source map

- `index.js` — DSH Host plugin entry, tool definitions, session managers, skill registration.
- `bridge-child.mjs` — launches the engine session with request policy and attaches the Playwright CDP bridge.
- `lib/browser.js` — Playwright/CDP session, SDL access, handle validation, actions, screenshots, and PDF.
- `lib/native-deepweb.js` — serve backend: native CDP session and the 22-method `DeepWeb.*` surface.
- `lib/sdk-deepweb.js` — sdk backend: Node IPC client for the isolated Oasis SDK child.
- `sdk-oasis-child.mjs` — sdk backend child: event buffer, native method adapter, auth/network/watch/frame actions.
- `lib/request-policy.js` — shared URL policy for the bridge and print worker.
- `lib/print.js` + `print-worker.mjs` — one-shot native SDK capture.
- `lib/visual-diff.js` — PNG pixel comparison.
- `lib/markdown.js` — safe Markdown rendering and print CSS.
- `docs/VERIFICATION.md` — automated and live verification record.
