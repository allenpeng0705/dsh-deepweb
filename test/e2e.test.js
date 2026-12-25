import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

const APP = `<!doctype html><html><head><title>DeepWeb E2E App</title><style>
body { margin: 20px; font: 16px system-ui; }
label { display: inline-block; margin: 8px; }
#dialog { display: none; width: 360px; padding: 20px; background: white; border: 2px solid #333; margin-top: 12px; }
#dialog.open { display: block; }
#pad { display: block; width: 240px; height: 100px; border: 1px solid #333; margin-top: 12px; }
#far { margin-top: 1400px; }
</style></head><body>
<h1>DeepWeb E2E App</h1>
<label>Email <input id="email"></label>
<label>Name <input id="name"></label>
<label>Color <select id="color"><option value="red">Red</option><option value="blue">Blue</option></select></label>
<button id="openDialog" onclick="document.querySelector('#dialog').classList.add('open')">Open dialog</button>
<div id="dialog" role="dialog" aria-label="Confirm dialog">
  <p>Dialog ready</p>
  <button id="confirm" onclick="document.querySelector('#status').textContent='Confirmed '+document.querySelector('#name').value+' '+document.querySelector('#email').value+' '+document.querySelector('#color').value; document.querySelector('#dialog').classList.remove('open')">Confirm</button>
</div>
<div id="status">Waiting</div>
<canvas id="pad" width="240" height="100"></canvas>
<div id="events">0</div>
<a href="/second.html">Second page</a>
<div id="far"><button id="farBtn" onclick="this.textContent='Far clicked'">Far action</button></div>
<script>
window.__events = []
const pad = document.getElementById('pad')
for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
  pad.addEventListener(type, () => {
    window.__events.push(type)
    document.getElementById('events').textContent = String(window.__events.length)
  })
}
</script>
</body></html>`

const SECOND = '<!doctype html><title>Second page</title><h1>Second page</h1><a href="/">Back home</a>'

test('end-to-end tool flow: form, modal, select, drag, scroll, screenshot, PDF, and one-shot print', async t => {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(request.url === '/second.html' ? SECOND : APP)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}/`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-e2e-'))
  const tools = new Map()
  const disposers = []
  const ctx = {
    logger: { warn() {}, info() {}, error() {} },
    tools: { register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) } },
    get() { return undefined },
    on() { return () => {} },
    effect(factory) { const dispose = factory(); if (typeof dispose === 'function') disposers.push(dispose); return dispose },
    inject(_deps, callback) { callback({ skills: { register() { return () => {} } } }) },
  }
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await new Promise(resolve => server.close(resolve))
    await rm(cwd, { recursive: true, force: true })
  })
  apply(ctx, { defaultViewport: { width: 1000, height: 700 }, actionTimeoutMs: 30000, printTimeoutMs: 120000, startupTimeoutMs: 30000, maxOutputChars: 24000 })
  const browser = tools.get('deepweb_browser')
  const print = tools.get('deepweb_print')
  const exec = { signal: new AbortController().signal, agent: { id: 'e2e-agent', session: { header: { cwd } } } }

  let result = await browser.execute({ action: 'open', url: base, options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true)
  assert.match(result.sketch, /DeepWeb E2E App/)

  result = await browser.execute({ action: 'find', query: 'Email', kind: 'INPUT' }, exec)
  const email = result.matches[0].handle
  result = await browser.execute({ action: 'find', query: 'Name', kind: 'INPUT' }, exec)
  const name = result.matches[0].handle
  const fillRevision = result.revision
  result = await browser.execute({
    action: 'fill',
    revision: fillRevision,
    options: { fields: [{ handle: email, text: 'ada@example.com', clear: true }, { handle: name, text: 'Ada', clear: true }] },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.filledCount, 2)

  result = await browser.execute({ action: 'find', query: 'Color', kind: 'SELECT' }, exec)
  result = await browser.execute({ action: 'select', handle: result.matches[0].handle, revision: result.revision, options: { label: 'Blue' } }, exec)
  assert.equal(result.ok, true)

  result = await browser.execute({ action: 'find', query: 'Open dialog', kind: 'BUTTON' }, exec)
  result = await browser.execute({ action: 'click', handle: result.matches[0].handle, revision: result.revision }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'find', query: 'Confirm', kind: 'BUTTON' }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'click', handle: result.matches[0].handle, revision: result.revision }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'eval', options: { expression: "document.querySelector('#status').textContent" } }, exec)
  assert.equal(result.value, 'Confirmed Ada ada@example.com blue')

  result = await browser.execute({
    action: 'playwright',
    options: { code: "assert.equal(await page.locator('#status').textContent(), 'Confirmed Ada ada@example.com blue'); return 'playwright-assert-ok'" },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.value, 'playwright-assert-ok')

  await writeFile(path.join(cwd, 'playwright-body.js'), "assert.equal(await page.title(), 'DeepWeb E2E App')\nreturn 'playwright-file-ok'\n")
  result = await browser.execute({ action: 'playwright', options: { file: 'playwright-body.js' } }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.value, 'playwright-file-ok')
  result = await browser.execute({ action: 'playwright', options: { code: 'return 1', file: 'playwright-body.js' } }, exec)
  assert.equal(result.ok, false)
  assert.match(result.text, /not both/)

  result = await browser.execute({ action: 'find', kind: 'CANVAS' }, exec)
  assert.equal(result.ok, true)
  const pad = result.matches[0]
  result = await browser.execute({
    action: 'drag',
    revision: result.revision,
    options: { from: { x: pad.cssRect.x + 12, y: pad.cssRect.y + 12 }, to: { x: pad.cssRect.x + 120, y: pad.cssRect.y + 60 }, steps: 4 },
  }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'eval', options: { expression: 'window.__events.length' } }, exec)
  assert.ok(result.value > 0)

  result = await browser.execute({ action: 'find', query: 'Far action', kind: 'BUTTON' }, exec)
  assert.equal(result.matches[0].visibleInViewport, false)
  result = await browser.execute({ action: 'scroll_to', handle: result.matches[0].handle, revision: result.revision }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'find', query: 'Far action', kind: 'BUTTON' }, exec)
  result = await browser.execute({ action: 'click', handle: result.matches[0].handle, revision: result.revision }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'eval', options: { expression: "document.querySelector('#farBtn').textContent" } }, exec)
  assert.equal(result.value, 'Far clicked')

  result = await browser.execute({ action: 'screenshot', path: 'e2e.png' }, exec)
  assert.equal(result.ok, true)
  assert.equal((await readFile(path.join(cwd, 'e2e.png'))).subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  result = await browser.execute({ action: 'pdf', path: 'e2e.pdf', options: { paperFormat: 'A4', mediaType: 'screen' } }, exec)
  assert.equal(result.ok, true)
  assert.equal((await readFile(path.join(cwd, 'e2e.pdf'))).subarray(0, 5).toString(), '%PDF-')

  result = await print.execute({ url: base, format: 'pdf', path: 'print-e2e.pdf', options: { allowPrivateNetwork: true, paperFormat: 'A4', mediaType: 'screen' } }, exec)
  assert.equal(result.ok, true)
  assert.equal((await readFile(path.join(cwd, 'print-e2e.pdf'))).subarray(0, 5).toString(), '%PDF-')
  result = await print.execute({ url: base, format: 'sdl', options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true)
  assert.match(result.text, /DeepWeb E2E App/)

  result = await browser.execute({ action: 'close' }, exec)
  assert.equal(result.ok, true)
})
