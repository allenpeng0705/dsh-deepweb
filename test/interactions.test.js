import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BridgeBrowserSession } from '../lib/browser.js'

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

const HTML = `<!doctype html><html><body>
<h1>Interactions</h1>
<label>First <input id="a" value="a"></label>
<label>Second <input id="b" value="b"></label>
<button id="go" onclick="document.querySelector('#out').textContent=document.querySelector('#a').value+':'+document.querySelector('#b').value">Go</button>
<div id="out">none</div>
<canvas id="c" width="200" height="100" style="display:block;width:200px;height:100px;border:1px solid #333"></canvas>
<div style="height:1200px"></div>
<button id="far">Far</button>
<script>
window.__events = []
const c = document.getElementById('c')
for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
  c.addEventListener(type, e => window.__events.push([type, Math.round(e.clientX), Math.round(e.clientY)]))
}
</script>
</body></html>`

test('DeepWeb browser supports fill, press, hover, drag, scroll, wait, and diff', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-interaction-test-'))
  const session = new BridgeBrowserSession({
    id: 'interactions',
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
  let result = await session.execute('open', { html: HTML })
  assert.equal(result.ok, true)

  result = await session.execute('find', { kind: 'INPUT' })
  assert.equal(result.ok, true)
  assert.equal(result.matches.length, 2)
  const revision = result.revision
  result = await session.execute('fill', {
    revision,
    options: { fields: [{ handle: result.matches[0].handle, text: 'One', clear: true }, { handle: result.matches[1].handle, text: 'Two', clear: true }] },
  })
  assert.equal(result.ok, true)
  assert.equal(result.filledCount, 2)

  result = await session.execute('find', { query: 'Go', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  const buttonHandle = result.matches[0].handle
  result = await session.execute('press', { key: 'Tab', revision: result.revision })
  assert.equal(result.ok, true)

  result = await session.execute('find', { query: 'Go', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  result = await session.execute('hover', { handle: result.matches[0].handle, revision: result.revision })
  assert.equal(result.ok, true)

  result = await session.execute('find', { query: 'Go', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  result = await session.execute('click', { handle: result.matches[0].handle, revision: result.revision })
  assert.equal(result.ok, true)
  const afterClickRevision = result.revision

  result = await session.execute('diff', { options: { sinceRevision: afterClickRevision, mode: 'viewport' } })
  assert.equal(result.ok, true)
  assert.ok(result.revision)

  result = await session.execute('find', { kind: 'CANVAS' })
  assert.equal(result.ok, true)
  const canvas = result.matches[0]
  const revisionForDrag = result.revision
  result = await session.execute('drag', {
    revision: revisionForDrag,
    options: {
      from: { x: canvas.cssRect.x + 20, y: canvas.cssRect.y + 20 },
      to: { x: canvas.cssRect.x + 120, y: canvas.cssRect.y + 70 },
      steps: 4,
    },
  })
  assert.equal(result.ok, true)
  result = await session.execute('eval', { options: { expression: 'window.__events.map(e => e[0])' } })
  assert.equal(result.ok, true)
  assert.ok(result.value.includes('pointerdown'))
  assert.ok(result.value.includes('pointerup'))

  result = await session.execute('scroll', { options: { deltaY: 300 } })
  assert.equal(result.ok, true)
  assert.ok(result.scroll.y > 0)

  result = await session.execute('wait', { options: { ms: 20 } })
  assert.equal(result.ok, true)

  result = await session.execute('eval', { options: { expression: 'document.querySelector("#out").textContent' } })
  assert.equal(result.ok, true)
  assert.equal(result.value, 'One:Two')
})
