# Verification

Date: 2026-12-26. DSH `0.3.0-rc.4`; profile `web`; Node `24.11.1`; macOS arm64.

## DeepWeb package and live install

- Bundle: `@deepseek-ai/dsh-deepweb@0.1.0`
- Source: linked local checkout (installed via `plugin_manager` with the checkout directory)
- `plugin_manager` result: `application: applied`, `enabled: true`
- Tools exposed: `deepweb_browser`, `deepweb_print`, `deepweb_native`, `deepweb_visual_diff`, `deepweb_markdown_pdf`
- Runtime skills exposed: `deepweb-browser`, `deepweb-playwright-testing`, `deepweb-print-publishing`, `deepweb-spatial-apps`, `deepweb-photopea`, `deepweb-web-research`, `deepweb-structured-data`, `deepweb-visual-qa`, `deepweb-report-builder`, `deepweb-web-debug`, `deepweb-profile-sessions`, `deepweb-native`

Live checks after reinstalling the renamed bundle:

1. `deepweb_browser action=open` rendered an HTML page and returned a viewport SDL sketch, revision, and `@eN` handles.
2. `deepweb_browser action=click` accepted the matching handle and revision and returned the updated button text.
3. `deepweb_browser action=playwright` asserted the page title and button text with Node `assert`, then returned both values.
4. `deepweb_browser action=close` closed the session.
5. `deepweb_print` with `format=sdl` returned a settled SDL scene and heading from HTML input.

## Automated tests

`npm test` passed **47/47** tests (0 failed, about 53 s). The suite uses real browser subprocesses and covers:

- SDL `observe`/`find`/`diff`, compact nodes, geometry filters, revision policies, and fail-closed handle validation.
- `click`, `type`, `fill`, `press`, `hover`, `select`, `drag`, `scroll`, `scroll_to`, `wait`, navigation, downloads, and multi-field editing.
- Playwright locators, assertions, inline/file script bodies, `page.evaluate`, and standard CDP domains.
- All 22 native `DeepWeb.*` CDP methods, including `strokeBatch`, `clickPoint`, gridded captures, file inputs, and download behavior.
- The isolated SDK native backend: events, auth/cookies, storageState redaction, network rules, record-only watchers, frames, runtime configuration, dialogs, and serve-only errors.
- VMPrint vector PDF, PNG, SDL, SDL JSON, HTML, timeline decks, Markdown-to-PDF, and visual diff.
- Request policy, private-network blocking, hostname policy, workspace path guards, secret redaction, session limits, timeout recovery, and blocked page creation/download redirection.
- Persistent profiles, cookie isolation, structured extraction, web debugging, Photopea workflows, skill integrity, metadata, and bilingual README links.

## Environment

- Browser engine: `0.1.0-prealpha.18` (pinned in `package.json`)
- Playwright bridge: `0.1.0-prealpha.18` (pinned in `package.json`)
- Node.js `>=22.12`; the Playwright bridge and print workers use `--experimental-vm-modules`, while the SDK native child runs plain Node and Oasis in `executionMode: "isolated"`. The DSH Host needs no flags.
- The old brand logo image files were removed from the repository.
