import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BridgeBrowserSession } from '../lib/browser.js'
import { NATIVE_METHODS } from '../lib/native-methods.js'

const CONFIG = {
  defaultViewport: { width: 900, height: 600 },
  allowPrivateNetwork: false,
  allowOutsideWorkspace: false,
  maxSessionsPerAgent: 2,
  actionTimeoutMs: 30000,
  scriptTimeoutMs: 120000,
  printTimeoutMs: 120000,
  startupTimeoutMs: 30000,
  maxOutputChars: 24000,
  registerSkill: true,
}

async function createSession(t) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-browser-test-'))
  const session = new BridgeBrowserSession({
    id: 'test',
    agentKey: 'test-agent',
    cwd,
    config: CONFIG,
    launchOptions: { viewport: CONFIG.defaultViewport, headless: true, allowPrivateNetwork: false },
  })
  t.after(async () => {
    await session.stop()
    await rm(cwd, { recursive: true, force: true })
  })
  await session.start()
  return { session, cwd }
}

const HTML = `<!doctype html><html><head><title>Browser test</title><style>
body { margin: 20px; font: 18px system-ui; }
button { padding: 10px 16px; }
#far { margin-top: 1300px; }
</style></head><body>
<h1>Browser test</h1>
<button id="btn" onclick="this.textContent='Clicked'">Click me</button>
<label>Name <input id="name" value="Ada"></label>
<label>Color <select id="sel"><option value="red">Red</option><option value="blue">Blue</option></select></label>
<div id="far"><button id="farBtn">Far target</button></div>
</body></html>`

test('DeepWeb browser observes SDL, validates revisions, and drives page actions', async t => {
  const { session, cwd } = await createSession(t)

  let result = await session.execute('open', { html: HTML })
  assert.equal(result.ok, true)
  assert.match(result.sketch, /BUTTON @e\d+ .*"Click me"/)
  assert.ok(result.revision)

  result = await session.execute('find', { query: 'Click me', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  assert.equal(result.totalMatches, 1)
  const buttonHandle = result.matches[0].handle
  const firstRevision = result.revision
  assert.ok(result.matches[0].cssRect.w > 0)

  result = await session.execute('click', { handle: buttonHandle, revision: firstRevision })
  assert.equal(result.ok, true)
  assert.match(result.text, /Clicked @e\d+ \(BUTTON/)
  const afterClickRevision = result.revision
  assert.notEqual(afterClickRevision, firstRevision)

  result = await session.execute('click', { handle: buttonHandle, revision: firstRevision })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'stale-revision')
  result = await session.execute('resolve', { handle: buttonHandle, revision: firstRevision })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'stale-revision')

  result = await session.execute('find', { query: 'Name', kind: 'INPUT' })
  assert.equal(result.ok, true)
  const inputHandle = result.matches[0].handle
  result = await session.execute('type', { handle: inputHandle, revision: result.revision, text: 'Grace', options: { clear: true } })
  assert.equal(result.ok, true)

  result = await session.execute('find', { query: 'Color', kind: 'SELECT' })
  assert.equal(result.ok, true)
  result = await session.execute('select', { handle: result.matches[0].handle, revision: result.revision, options: { label: 'Blue' } })
  assert.equal(result.ok, true)

  result = await session.execute('eval', { options: { expression: '({ button: document.querySelector("#btn").textContent, name: document.querySelector("#name").value, color: document.querySelector("#sel").value })' } })
  assert.equal(result.ok, true)
  assert.deepEqual(result.value, { button: 'Clicked', name: 'Grace', color: 'blue' })

  result = await session.execute('find', { query: 'Far target', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  assert.equal(result.matches[0].visibleInViewport, false)
  const farHandle = result.matches[0].handle
  const farRevision = result.revision
  result = await session.execute('scroll_to', { handle: farHandle, revision: farRevision })
  assert.equal(result.ok, true)
  result = await session.execute('find', { query: 'Far target', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  result = await session.execute('scroll_to', { handle: result.matches[0].handle, revision: result.revision, options: { align: 'start' } })
  assert.equal(result.ok, true)
  assert.equal(result.align, 'start')

  result = await session.execute('find', { query: 'Far target', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  assert.equal(result.matches[0].visibleInViewport, true)
  result = await session.execute('screenshot', { handle: result.matches[0].handle, revision: result.revision, path: 'crop.png', options: { padding: 12 } })
  assert.equal(result.ok, true)
  const crop = await readFile(path.join(cwd, 'crop.png'))
  assert.equal(crop.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.ok(result.width > 0 && result.height > 0)

  result = await session.execute('screenshot', { path: 'full.png', options: { fullDocument: true, scale: 0.5 } })
  assert.equal(result.ok, true)
  const full = await readFile(path.join(cwd, 'full.png'))
  assert.equal(full.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')

  result = await session.execute('pdf', { path: 'page.pdf', options: { paperFormat: 'A4', mediaType: 'screen', layoutMode: 'paged' } })
  assert.equal(result.ok, true)
  const pdf = await readFile(path.join(cwd, 'page.pdf'))
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')

  result = await session.execute('playwright', { options: { code: 'return await page.locator("#btn").textContent()' } })
  assert.equal(result.ok, true)
  assert.equal(result.value, 'Clicked')

  result = await session.execute('cdp', { options: { method: 'Page.getFrameTree', params: {} } })
  assert.equal(result.ok, true)
  assert.ok(result.result.frameTree)

  result = await session.execute('cdp', { options: { method: 'DeepWeb.observeSpatialScene', params: { mode: 'viewport' } } })
  assert.equal(result.ok, true)
  assert.equal(result.method, 'DeepWeb.observeSpatialScene')

  result = await session.execute('close', {})
  assert.equal(result.ok, true)
})

test('DeepWeb browser rejects offscreen handle actions until the target is scrolled into view', async t => {
  const { session } = await createSession(t)
  let result = await session.execute('open', { html: '<h1>Top</h1><div style="height:1500px"></div><button>Far</button>' })
  assert.equal(result.ok, true)
  result = await session.execute('find', { query: 'Far', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  const handle = result.matches[0].handle
  const revision = result.revision
  result = await session.execute('click', { handle, revision })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'not-visible')
})

test('Playwright bridge dispatches all 22 Oasis methods and runs strokeBatch and grid capture', async t => {
  const { session } = await createSession(t)
  const html = `<!doctype html><title>Bridge Native</title>
    <style>#c{display:block;width:300px;height:150px}</style>
    <canvas id="c" width="300" height="150"></canvas>
    <div id="log">none</div><div id="pressure">0</div>
    <script>
      const c = document.getElementById('c'), log = document.getElementById('log'), pressure = document.getElementById('pressure')
      let n = 0, max = 0
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) c.addEventListener(type, event => {
        n += 1
        if (event.pressure > max) max = event.pressure
        log.textContent = type + ':' + event.pointerType + ':' + n
        pressure.textContent = max.toFixed(2)
      })
    </script>`
  let result = await session.execute('open', { html })
  assert.equal(result.ok, true)

  result = await session.execute('cdp', { options: { method: 'Oasis.findInScene', params: { kind: 'CANVAS' } } })
  assert.equal(result.ok, true)
  const canvas = result.result.matches[0]
  assert.ok(canvas)
  result = await session.execute('cdp', {
    options: {
      method: 'Oasis.strokeBatch',
      params: {
        handle: canvas.handle,
        revision: result.result.revision,
        defaults: { pointerType: 'pen', curve: 'catmull-rom', pressureProfile: 'taper-both', spacingPx: 4 },
        actions: [{ type: 'stroke', points: [{ x: 20, y: 50 }, { x: 50, y: 30 }, { x: 80, y: 50 }] }],
      },
    },
  })
  assert.equal(result.ok, true, result.text)
  assert.equal(result.result.ok, true)
  const strokeRevision = result.result.revision
  result = await session.execute('eval', { options: { expression: 'document.getElementById("log").textContent + " / " + document.getElementById("pressure").textContent' } })
  assert.match(result.text, /pointerup:pen/u)
  const pressure = Number(result.text.match(/pointerup:pen:\d+ \/ ([0-9.]+)/u)?.[1] ?? 0)
  assert.ok(pressure > 0)

  result = await session.execute('cdp', {
    options: {
      method: 'Oasis.captureViewportImage',
      params: { handle: canvas.handle, revision: strokeRevision, grid: '10x10', scale: 0.5 },
    },
  })
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.width > 0)
  assert.ok(result.result.height > 0)

  for (const method of NATIVE_METHODS) {
    result = await session.execute('cdp', { options: { method: `Oasis.${method}`, params: {} } })
    if (method === 'setDownloadBehavior') {
      assert.equal(result.ok, false)
      assert.equal(result.reason, 'blocked-cdp-method')
    } else {
      assert.doesNotMatch(String(result.text ?? ''), /wasn't found/u, `${method} should be dispatched by the bridge`)
    }
  }

  result = await session.execute('close', {})
  assert.equal(result.ok, true)
})
