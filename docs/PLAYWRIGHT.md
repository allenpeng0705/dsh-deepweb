# Playwright automation with Oasis

Official Playwright bridge guide: [oasiswww.com/library/#playwright](https://www.oasiswww.com/library/#playwright).

The plugin exposes Oasis's Playwright bridge through the `oasis_browser` **`playwright`** action. This is the path for Playwright locators, page APIs, assertions, and automation scripts without downloading Chromium.

The browser session is still Oasis. Playwright is the protocol/locator client; the page is controlled by the Oasis engine.

For the model-facing task playbook, load the `oasis-playwright-testing` skill after `oasis-browser`.

## Inline automation

Open a page first, then run an async function body:

```text
oasis_browser action=open url=https://example.com
```

```js
// oasis_browser action=playwright options={code:"..."}
assert.equal(await page.title(), 'Example Domain')
assert.match(await page.locator('h1').textContent(), /Example/)
return 'assertions passed'
```

`page`, `context`, `browser`, `cdp`, `session`, `helpers`, and Node's strict `assert` are in scope. Use `return` for a JSON-safe result.

A typical locator workflow:

```js
const email = page.getByLabel('Email')
await email.fill('ada@example.com')
await page.getByRole('button', { name: 'Save' }).click()
assert.equal(await page.locator('#status').textContent(), 'Saved')
return 'saved'
```

## File-based test scripts

Keep the same async body in a workspace file, for example `tests/login.playwright.js`:

```js
const email = page.getByLabel('Email')
await email.fill('ada@example.com')
await page.getByRole('button', { name: 'Sign in' }).click()
assert.equal(await page.locator('#status').textContent(), 'Signed in')
return 'login passed'
```

Run it with:

```text
oasis_browser action=playwright options={file:"tests/login.playwright.js"}
```

The file is an async function body, not a standalone module. Use `await import(...)` inside it for other Node modules. `options.code` and `options.file` are mutually exclusive, and the file must be inside the session workspace unless `allowOutsideWorkspace` is enabled.

## When to use SDL vs Playwright

- Use **SDL handles + revisions** when geometry can shift, when you need visual truth (overlays, unnamed controls, styled swatches), or when you want fail-closed stale/occluded target checks.
- Use **Playwright locators** when selectors are stable, when you need accessibility-oriented selectors, or when you are reusing existing Playwright automation.
- Both can be used in one session. An `observe`/`find` gives you a revision; a `playwright` snippet can read the same page, and a later SDL action can validate a fresh handle.

## Assertions

`assert` is Node's strict assertion API:

```js
assert.equal(actual, expected)
assert.deepEqual(actual, expected)
assert.match(text, /pattern/)
assert.ok(value)
```

For richer Playwright-style assertions, install your own assertion library and import it inside the script body with `await import(...)`.

## Playwright Test runner

This bundle exposes the Playwright API through a policy-controlled session; it does not bundle the `@playwright/test` runner or a standalone browser launcher. For a Playwright Test suite, use the Oasis Playwright bridge (`@oasiswww/playwright` or `oasis serve --playwright`) in your test harness and connect it to Oasis. The plugin's `playwright` action is the DSH-native path for running Playwright automation directly.

## Limits

- The bridge exposes six native `Oasis.*` CDP methods: `Oasis.observeSpatialScene`, `Oasis.diffSpatialScene`, `Oasis.resolveSceneHandle`, `Oasis.back`, `Oasis.forward`, and `Oasis.listDownloads`. Standard Playwright page APIs and standard CDP domains are available.
- Creating additional pages/contexts and changing download behavior through the escape hatch are blocked because they would bypass the request policy or workspace guard.
- Timeouts stop waiting but do not forcibly cancel already-running page code. The plugin blocks subsequent page actions while a timed-out script is in flight; close the session if needed.
- Oasis is pre-alpha; some sites and browser features are not Chrome-compatible.
