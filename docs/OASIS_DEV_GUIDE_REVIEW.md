# Oasis Developer Guide review and upgrade opportunities

Reviewed: 2026-12-26

This review covers the [Oasis Developer Guide](https://www.oasiswww.com/guide/) and the linked material needed to evaluate integration with DeepWeb: the six guide chapters, [Glossary](https://www.oasiswww.com/glossary/), [TypeScript Library](https://www.oasiswww.com/library/), [Spatial Protocol](https://www.oasiswww.com/spatial/protocol/), [License](https://www.oasiswww.com/license/), [Get Started](https://www.oasiswww.com/start/), [Downloads](https://www.oasiswww.com/downloads/), [Deep Tech Archive](https://www.oasiswww.com/docs/), the linked `SKILL.md` files, and the TypeScript example bundle.

The review began on `@oasiswww/browser@0.1.0-prealpha.15` and `@oasiswww/playwright@0.1.0-prealpha.13`; the plugin is now upgraded to `0.1.0-prealpha.19` for both packages. I inspected the 0.18/0.19 types and implementation and ran compatibility tests against the bridge.

Implementation status: the upgrade, license update, and SDK native backend are complete. See [OASIS_SDK_BACKEND.md](OASIS_SDK_BACKEND.md) for the architecture, action mapping, and verification record.

## Bottom line

Oasis 0.18/0.19 is a substantial capability jump:

- reactive `Oasis.run()` / `Oasis.open()` with zero-polling element and iframe watchers;
- a real session event stream (`console`, `pageerror`, network, `dialog`, navigation, `ready`, `changed`);
- `storageState` and cookie import/export;
- frame-scoped APIs (`frames`, `frame`, `observeFrameScene`, `clickInFrame`, `typeInFrame`);
- runtime viewport, color-scheme, extra-header, dialog, and `show`/`hide` controls;
- production pools with hard timeouts and crash isolation;
- a first-party 24-tool stdio MCP server;
- a new **Oasis Pre-1.0 Free Preview License**.

The 0.19 upgrade is in place: `bridge-child.mjs` and the Playwright bridge work with 0.19, including all 22 native CDP methods. The highest-value DeepWeb additions are **event/network/console capture, cookies/storageState, frames, and dialog/runtime controls**. The MCP server is useful as an optional companion, but it creates a separate session and would duplicate many DeepWeb tools.

Three constraints must be handled first:

1. **Playwright bridge coverage is now complete (resolved in 0.19).** The 0.18 bridge dispatched only six `Oasis.*` methods, so `Oasis.strokeBatch` returned `'Oasis.strokeBatch' wasn't found`. Oasis 0.19 dispatches all 22 through `newCDPSession(page)`. Our regression test covers `findInScene`, `strokeBatch`, grid capture, and all 22 method dispatches. `deepweb_native` remains the higher-level serve/sdk native tool.
2. **Our Playwright bridge depends on in-process `session.browser`.** Oasis exposes `.browser`/`.page` only in `executionMode: "in-process"`; our child runs with `--experimental-vm-modules`, so this currently works. Do not switch the bridge child to the new zero-flag isolated worker path without refactoring the bridge.
3. **The license changed.** The guide and `/license/` now use the **Oasis Pre-1.0 Free Preview License**, not the Pre-Alpha Proprietary Evaluation & Binary License currently recorded in `OASIS_LICENSE.md` and the README.

## Guide contents reviewed

| Chapter | Main new surface |
| --- | --- |
| [Reactive Web Programming](https://www.oasiswww.com/guide/reactive/) | `Oasis.run`, `Oasis.open`, `pool.run`, `OasisElement`, `OasisFrame`, zero-polling handlers, `css:` escape hatch |
| [Imperative SDK](https://www.oasiswww.com/guide/sdk/) | Event streams, `storageState`, cookie controls, dialogs, runtime headers/viewport/color scheme, iframe helpers, `show`/`hide` |
| [Production Pools](https://www.oasiswww.com/guide/pools/) | `Oasis.createPool`, `executionMode`, `callTimeoutMs`, worker eviction, SSRF guard, `requestPolicy` |
| [MCP Server](https://www.oasiswww.com/guide/mcp/) | 24-tool `oasis mcp` stdio server, tabs/frames/console/network/cookies/configure, resource `oasis://scene/current` |
| [Playwright Bridge](https://www.oasiswww.com/guide/playwright/) | `oasis.launch()`, `launchOasisServer()`, `PlaywrightCdpServer`, compatibility matrix |
| [CLI & Print Studio](https://www.oasiswww.com/guide/cli/) | `oasis mcp`, `fetch`, print presets, `--frames`, continuous PDF, viewer commands |

Also reviewed: [Glossary](https://www.oasiswww.com/glossary/), [TypeScript Library](https://www.oasiswww.com/library/), [Spatial Protocol](https://www.oasiswww.com/spatial/protocol/), [License](https://www.oasiswww.com/license/), [Get Started](https://www.oasiswww.com/start/), [Downloads](https://www.oasiswww.com/downloads/), [Deep Tech Archive](https://www.oasiswww.com/docs/), and the linked [browser skill](https://www.oasiswww.com/skills/oasis-browser/SKILL.md) and [Photopea skill](https://www.oasiswww.com/skills/oasis-photopea/SKILL.md).

## Oasis 0.18/0.19 API inventory

### Session events

`OasisSession.on(event, listener)` / `off` / `once` exposes:

`console`, `pageerror`, `request`, `response`, `requestfailed`, `download`, `dialog`, `navigate`, `load`, `ready`, `changed`.

`ready` and `changed` are backed by the settled SDL scene and include the revision/diff. `OasisPageHandlers` can attach the same handlers before navigation through `Oasis.open()` / `Oasis.run()`.

### Auth and state

`storageState()`, `setStorageState()`, `getCookies()`, `setCookies()`, `clearCookies()`.

### Frames

`frames()`, `frame(nameOrIndex)`, `evaluateInFrame()`, `observeFrameScene()`, `clickInFrame()`, `typeInFrame()`.

`OasisFrame` mirrors the session API with `element`, `elements`, `watch`, `until`, `on`, `once`, `bind`, `evaluate`, and element actions.

### Runtime controls

`setDialogHandler()`, `setViewport()`, `setColorScheme()`, `setExtraHTTPHeaders()`, `show()`, `hide()`.

### Actions

`selectOption()`, `hover()`, and `drag()` are now first-class native session methods, in addition to the existing revision-locked handle actions.

### Reactive API

`Oasis.run()` (self-contained, resolves on `page.done()`), `Oasis.open()` (long-lived), `OasisElement` methods (`click`, `type`, `select`, `hover`, `press`, `setFiles`, `screenshot`), `OasisFrame`, `watch`, `until`, `once`, `bind`, and `css:` selector watchers.

### Pools and execution

`Oasis.createPool()` supports warm runtimes, `maxConcurrency`, `maxPagesPerWorker`, `callTimeoutMs`, `acquireTimeoutMs`, `executionMode: 'isolated'`, worker eviction, and `OasisTimeoutError` / `OasisWorkerCrashedError`. New launch options include `executionMode`, `callTimeoutMs`, `allowWithoutVmModules`, and `useEnvProxy`.

### MCP server

`oasis mcp` is a stdio JSON-RPC 2.0 server. The 0.18 implementation defines 24 tools:

`oasis_navigate`, `oasis_load_html`, `oasis_history`, `oasis_tabs`, `oasis_frames`, `oasis_observe`, `oasis_diff`, `oasis_find`, `oasis_click`, `oasis_type`, `oasis_fill_form`, `oasis_select_option`, `oasis_hover`, `oasis_drag`, `oasis_press_key`, `oasis_scroll`, `oasis_set_input_files`, `oasis_screenshot`, `oasis_pdf`, `oasis_evaluate`, `oasis_console`, `oasis_network`, `oasis_cookies`, `oasis_configure`.

It also exposes the `oasis://scene/current` resource.

## Current DeepWeb coverage and gaps

| Capability | Current DeepWeb | New Oasis 0.18/0.19 surface | Recommendation |
| --- | --- | --- | --- |
| SDL observe/find/diff and revision actions | Strong, first-class | Unchanged plus reactive helpers | Keep |
| Full native 22-method CDP | `deepweb_native` | Oasis 0.19 bridge now exposes all 22 | Keep; bridge coverage verified |
| Console/pageerror capture | No first-class action; possible through Playwright escape hatch | `on('console')`, `on('pageerror')`, `onConsole`/`onError` handlers | Add `events`/`logs` |
| Network request/response/failure capture | No first-class action | `on('request'|'response'|'requestfailed')` | Add `network` action |
| Dialog handling | No first-class action | `setDialogHandler`, `dialog` event | Add dialog action |
| Cookies and auth portability | `profileDir` / `cookiesFile` at launch | `storageState`, `getCookies`, `setCookies`, `clearCookies` | Add `cookies` and `storage_state` actions |
| Iframe control | `observe includeNestedFrames` and Playwright escape hatch | `frames`, `frame`, `observeFrameScene`, `clickInFrame`, `typeInFrame` | Add frame-scoped actions |
| Runtime viewport/color scheme/headers | Launch-time only | `setViewport`, `setColorScheme`, `setExtraHTTPHeaders` | Add runtime config actions |
| Show/hide native viewer | Not exposed | `show()` / `hide()` | Add human-handoff action |
| Tabs | No tab manager | MCP `oasis_tabs`; SDK has no tab API | Add tab/session manager or optional MCP |
| Reactive zero-polling watchers | Not exposed | `Oasis.run`/`open`, `watch`, `until`, `once`, `bind` | Add a `watch`/reactive action or new tool |
| Pools and crash isolation | Per-session child process | `createPool`, isolated workers, `callTimeoutMs` | Evaluate for high-concurrency, non-Playwright work |
| MCP server | None | 24-tool stdio server | Add an optional MCP bundle; do not replace core tools |
| Zero-flag Node execution | Bridge child uses `--experimental-vm-modules` | `executionMode: 'auto'` / isolated | Keep flag for bridge; document the constraint |
| Playwright bridge | Upgraded to `@oasiswww/playwright@0.1.0-prealpha.19`; all 22 native methods verified | 0.19 fixed the 0.18 six-method limit | Upgraded + regression test; keep `deepweb_native` for SDK features |
| License | Pre-Alpha Proprietary Evaluation & Binary License | Oasis Pre-1.0 Free Preview License | Update `OASIS_LICENSE.md` and README |

## What was validated

- **Bridge compatibility:** the current `bridge-child.mjs` with `@oasiswww/browser@0.19` and `@oasiswww/playwright@0.19` attaches to Playwright; `page.goto`, title, locator text, and click all passed. This uses the runtime-exported `startPlaywrightCdpServer` and the in-process `session.browser`.
- **Event stream:** a local page produced `dialog`, `ready`, `console`, and `changed` events. `console`/`dialog` payloads and `accept()` worked.
- **Reactive API:** the official `06-reactive-watch.ts` example ran successfully against 0.18, including automatic modal dismissal, CSS watcher, click, and `page.done()`.
- **Playwright native-method coverage (resolved in 0.19):** the 0.18 bridge dispatched only six native methods, and `Oasis.strokeBatch` returned `'Oasis.strokeBatch' wasn't found`. In 0.19 all 22 methods dispatch through `newCDPSession(page)`, and `Oasis.strokeBatch` now dispatches pen pointer events. The regression test is in `test/browser.test.js`.
- **In-process requirement:** the 0.18 implementation throws when `.browser`/`.page` is accessed outside `executionMode: 'in-process'`. Our bridge child is in-process because it is started with `--experimental-vm-modules`.
- **MCP source:** the 0.18 package defines the 24 tools listed above. A full stdio handshake was not completed in this review; source inspection was used for the tool inventory.

## Recommended roadmap

### P0 — required before upgrading

1. Update `@oasiswww/browser` and `@oasiswww/playwright` to `0.1.0-prealpha.19` (and the lockfile/native packages).
2. Add an integration test for the bridge child with 0.19.
3. Keep `--experimental-vm-modules` and in-process execution for the bridge. Do not switch the bridge child to `executionMode: 'isolated'` without replacing `session.browser` and the legacy bridge hook.
4. Update `OASIS_LICENSE.md`, the README license section, and any package metadata from the old Pre-Alpha Evaluation License to the **Oasis Pre-1.0 Free Preview License**.
5. Keep `deepweb_native`; the bridge now exposes all 22 methods, but `deepweb_native` remains the higher-level serve/sdk native tool.

### P1 — highest-value feature additions

1. **Event/log capture.** Extend the bridge child to attach Oasis event handlers before navigation and keep bounded ring buffers. Expose a new `events`/`logs` action with filters (`console`, `pageerror`, `network`, `dialog`, `ready`, `changed`). Use `Oasis.open()` handlers or launch without a URL, attach listeners, then open.
2. **Network diagnostics.** Add a `network` action returning request, response, and failure summaries with bounded bodies. This directly improves the existing `deepweb-web-debug` skill.
3. **Dialog control.** Add `dialog` handling (`accept`, `dismiss`, prompt text) and expose pending dialogs in status.
4. **Cookies and storageState.** Add `cookies` (get/set/clear) and `storage_state` (export/import) actions. This is better than the current launch-only `cookiesFile`/`profileDir` approach for auth portability.
5. **Frames.** Add `frames` listing plus frame-scoped observe/click/type/evaluate actions. The current `includeNestedFrames` observe option is only an observation aid.
6. **Runtime configuration.** Add `set_viewport`, `set_color_scheme`, and `set_headers` actions; add `show`/`hide` for human handoff.
7. **Native action parity.** Consider routing `select`, `hover`, and `drag` through the new Oasis native methods for consistent revision semantics; keep Playwright actions for compatibility.

### P2 — larger capabilities

1. **Tabs.** Add a tab/session manager. The SDK has no tab API; the MCP server implements tabs by managing multiple sessions. Use it as the reference.
2. **Reactive watchers.** Add a `watch`/`until`/`run`-style action or a new tool for zero-polling element/iframe appearance and change handlers.
3. **Optional MCP bundle.** DSH supports configuration-only MCP bundles through `@deepseek-ai/dsh-mcp-client`. A separate bundle can connect to `npx -y @oasiswww/browser mcp` via stdio and expose the 24 Oasis MCP tools. Treat it as optional: it creates a second session and duplicates DeepWeb's tools/policy.
4. **Pools.** Evaluate `Oasis.createPool()` for high-concurrency print or non-Playwright workloads. The current Playwright bridge needs an in-process session, so isolated pool workers are not a drop-in replacement for `deepweb_browser` sessions.
5. **CLI parity.** Map useful `oasis` CLI presets/flags (`--preset`, `--continuous`, `--screen`, `--frames`, `--title`) into the existing `deepweb_print` option documentation where they add value.

## MCP integration option

DSH can connect an MCP server with a configuration-only bundle using `@deepseek-ai/dsh-mcp-client`, `transport: stdio`, command `npx`, args `["-y", "@oasiswww/browser", "mcp"]`.

This is attractive because it immediately provides tabs, frames, console/network logs, cookies, and `configure` without implementing them. The trade-offs are:

- it starts a separate Oasis session, not the session owned by `deepweb_browser`;
- tool names would be namespaced as `mcp__oasis__oasis_*` and duplicate existing DeepWeb tools;
- DeepWeb's request policy, workspace path guards, redaction, revision policy, and skill guidance would not automatically apply to the MCP session.

Recommendation: offer it as an optional separate bundle for exploration, but port the important capabilities into the core DeepWeb tools so one session keeps one policy, one revision space, and one artifact workflow.

## Risks and follow-up tests

- **Resolved in 0.19:** the guide's “all 22 Oasis.* methods through the Playwright bridge” claim is now true at runtime; keep the regression test and `deepweb_native` for the SDK backend features.
- The bridge depends on undocumented `session.browser` and the legacy `startPlaywrightCdpServer` runtime export; pin versions and add a compatibility test.
- `@oasiswww/playwright@0.19` public types describe `oasis.launch()`, `launchOasisServer()`, and `PlaywrightCdpServer`; our current import is a legacy runtime path. Plan a refactor or explicitly test it on every upgrade.
- Event handlers attached after navigation miss early navigation/request/console events; use `Oasis.open()` handlers or attach before `open()`.
- The new license is materially different from the old one; review the hosted/managed-service and OEM restrictions before distribution.
- `xslt-polyfill` is an optional peer dependency in 0.19; verify package installation behavior.
- Full MCP stdio handshake should be exercised in CI before documenting it as a supported DSH path.

## Source links

- [Oasis Developer Guide](https://www.oasiswww.com/guide/)
- [Reactive](https://www.oasiswww.com/guide/reactive/)
- [SDK](https://www.oasiswww.com/guide/sdk/)
- [Pools](https://www.oasiswww.com/guide/pools/)
- [MCP](https://www.oasiswww.com/guide/mcp/)
- [Playwright](https://www.oasiswww.com/guide/playwright/)
- [CLI](https://www.oasiswww.com/guide/cli/)
- [Spatial Protocol](https://www.oasiswww.com/spatial/protocol/)
- [License](https://www.oasiswww.com/license/)
- [TypeScript Library](https://www.oasiswww.com/library/)
- [Downloads](https://www.oasiswww.com/downloads/)
