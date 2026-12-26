# Oasis SDK native backend

This document records the design and implementation of the second backend for `deepweb_native`.

## Goal

Keep the existing `serve` backend for CDP-only capabilities while adding an isolated Oasis SDK backend for the capabilities introduced in Oasis 0.18 and current in 0.19: event streams, reactive watchers, auth portability, frame control, runtime configuration, dialogs, and network rules.

The session backend is fixed for the lifetime of the session. Switching backends requires closing the session and launching a new one.

## Architecture

```text
deepweb_native
  └── NativeDeepWebManager (one sessionId, one fixed backend)
        ├── serve: NativeDeepWebSession → oasis serve → CDP WebSocket
        └── sdk:   SdkDeepWebSession → sdk-oasis-child.mjs (Node IPC)
                                      └── Oasis.open({ executionMode: "isolated" })
                                            └── Oasis SDK worker

deepweb_browser
  └── BridgeBrowserSession → bridge-child.mjs → Oasis in-process + Playwright bridge
```

The SDK child is deliberately separate from the Playwright bridge child:

- the SDK backend runs Oasis in `executionMode: "isolated"`, so the browser worker is a separate process;
- the Playwright bridge depends on in-process `session.browser` and therefore remains in `bridge-child.mjs` with `--experimental-vm-modules`;
- the Playwright bridge now exposes all 22 native `Oasis.*` methods in 0.19; `deepweb_native` remains the higher-level serve/sdk native tool and the SDK-only feature surface.

## Backend selection

`deepweb_native` accepts `options.backend`:

- `serve`: the existing full 22-method native CDP server.
- `sdk`: the isolated Oasis SDK child.
- `auto`: `serve` when `locale` or `timezone` is requested, otherwise `sdk`.

The host config `nativeBackend` sets the default (`serve` during rollout). An explicit `options.backend` overrides it. A request to switch an existing session's backend returns `reason: "backend-mismatch"`; the session is never silently recreated.

`launch` with the SDK backend may omit `url` and start at `about:blank`. This allows auth state to be restored before the first navigation. `serve` still requires a URL.

## Common session interface

Both `NativeDeepWebSession` and `SdkDeepWebSession` provide:

- `backend`
- `start()`
- `send(method, params)`
- `open(url)`
- `isActive()`
- `close()`

`SdkDeepWebSession` serializes requests through a per-session queue, assigns request IDs over Node IPC, and kills the child process group on shutdown (Unix). The child calls `session.close()` on close, disconnect, SIGTERM, and SIGINT.

## SDK method mapping

| Native call | SDK implementation |
| --- | --- |
| `observeSpatialScene`, `diffSpatialScene`, `findInScene` | Direct SDK methods |
| `resolveSceneHandle` | `resolveSceneHandle(handle, revision)` |
| `clickHandle` | `clickHandle`; `includeDiff` is implemented by observing before and diffing after |
| `typeIntoHandle`, `fillForm`, `pressKey` | Direct SDK methods |
| `hoverHandle` | `hover()` |
| `selectOption`, `drag` | Direct SDK methods |
| `scroll` | Direct SDK method |
| `scrollToHandle` | Resolve the handle, read the scene viewport, then scroll to the requested alignment |
| `setInputFiles`, `listDownloads` | Direct SDK methods |
| `captureViewportImage` | `renderPng()`; ordinary and cropped captures only |
| `back`, `forward` | Direct SDK methods |
| `clickPoint`, `stroke`, `strokeBatch`, `setDownloadBehavior` | `serve` only |
| `captureViewportImage` with `grid` | `serve` only |

SDK observations return `provenance.revisionToken` instead of a top-level `revision`. The adapter adds a top-level `revision`, `url`, and `title` for compatibility. Click results already carry a top-level revision.

## SDK actions

All new actions are SDK-only; `serve` returns `reason: "backend-unsupported"` with a clear message.

| Action | Purpose |
| --- | --- |
| `events` | Cursor-based console/pageerror/request/response/requestfailed/download/dialog/navigate/load/ready/changed stream |
| `auth` | Cookie metadata, set/clear cookies, storageState export/import with value redaction by default |
| `network` | Add/list/remove/clear deny, fulfill, and per-request header rules |
| `watch` | Add/list/remove/clear record-only reactive watchers for appear/change/disappear |
| `frames` | List, observe, click, type, and evaluate in iframes |
| `configure` | Viewport, color scheme, extra headers, dialog policy |
| `dialogs` | Set accept/dismiss policy; list dialog events |
| `wait` | Wait for ms, selector, script, or an event |
| `history` | Back, forward, reload |
| `eval` | Evaluate page JavaScript |
| `html` | Return settled HTML |
| `load_html` | Load inline HTML with an optional policy-checked baseUrl |
| `viewer` | Show/hide the native viewer for human handoff |

`events` uses a bounded ring buffer: 500 events and 1 MiB per session. Each event has a sequence number and timestamp. Responses include the cursor and whether older events were dropped. Headers, sensitive query parameters, and token-like text are redacted before buffering. Dialog events record the policy decision; the actual accept/dismiss is controlled with `setDialogHandler()`.

Network rules run after the mandatory DeepWeb policy (protocol, credential URL, blocked hostnames, private-network rules). `fulfill` bodies are limited to 256 KiB. Header rules are per request; `configure.headers` is global and should be used only when narrower scoping is not needed.

Watchers are record-only in this milestone: they emit `watcher` events and do not perform automatic actions. This avoids the permission-context and stale-handle risks of background actuation. The watcher limit is 20 per session.

## Security boundaries

- The initial launch/open URL is checked by the parent before any child starts.
- The SDK child installs the shared `createDeepWebRequestPolicy` policy and composes agent network rules after it; agent rules cannot bypass protocol, credential, hostname, or private-network restrictions.
- `blockedHostnames` are passed to the SDK child and applied to all requests, not just the initial URL.
- File inputs and capture/download paths are resolved through the existing workspace guard in `index.js`.
- Event buffers redact authorization/cookie headers, sensitive query parameters, and common token-like console text.
- Auth cookie listings redact values by default. `includeValues: true` is explicit.
- The SDK child is terminated with its process group on Unix; its own `session.close()` runs on graceful close.
- Watchers are record-only, so they cannot mutate the page after a tool call returns.

## Deferred

- Full background watcher actions with permission revalidation.
- Tabs as named sessions.
- Warm `Oasis.createPool()` pools and `deepweb_batch`.
- Optional `oasis mcp` integration.
- Playwright accessibility/storage/routing convenience actions.
- Print presets and multi-format export actions.
- Saved authentication outside the workspace with opaque names.

## Verification

`test/sdk-native.test.js` covers:

- backend selection, SDK launch without a URL, backend mismatch, status, and close;
- observe/find/click with inline diff, type, select, file upload, scrollToHandle, pressKey, wait, html, capture, reload, open/back, load_html;
- early console/request/response/ready events and cursor reads;
- cookie set/list/clear, storageState redaction, viewport/color-scheme/header configuration;
- deny/mock/header network rules;
- accept dialogs and dialog event decisions;
- iframe list/observe/click/evaluate;
- reactive watcher appear events and lifecycle;
- serve-only native methods returning a clear SDK backend error.

The existing 44 tests continue to run against the `serve` backend, the three new SDK tests raise the total to 47, and the bridge 22-method regression test brings the total to 48 tests.
