import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BridgeBrowserSession } from '../lib/browser.js'

const BASE_CONFIG = {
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

async function createSession(t, config = {}) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-spatial-refinement-'))
  const session = new BridgeBrowserSession({
    id: 'spatial-refinement',
    agentKey: 'test-agent',
    cwd,
    config: { ...BASE_CONFIG, ...config },
    launchOptions: { viewport: BASE_CONFIG.defaultViewport, headless: true, allowPrivateNetwork: false },
  })
  t.after(async () => {
    await session.stop()
    await rm(cwd, { recursive: true, force: true })
  })
  await session.start()
  return { session, cwd }
}

const FIND_HTML = `<!doctype html><title>Find filters</title>
<h1>Find filters</h1>
<button id="inside" style="width:140px;height:44px" onclick="this.textContent='Inside clicked'">Inside</button>
<button id="outside" style="width:60px;height:24px">Outside</button>
<div style="height:1200px"></div>
<button id="far" style="width:140px;height:44px">Far</button>`

test('compact observe returns geometry and labels without the full sketch or snapshot', async t => {
  const { session } = await createSession(t)
  let result = await session.execute('open', { html: FIND_HTML })
  assert.equal(result.ok, true)
  result = await session.execute('observe', { options: { compact: true, compactMaxNodes: 3 } })
  assert.equal(result.ok, true)
  assert.equal(result.sketch, undefined)
  assert.equal(result.snapshot, undefined)
  assert.equal(result.compactNodes.length, 3)
  assert.ok(result.compactTotalNodeCount > 3)
  const button = result.compactNodes.find(node => node.kind === 'BUTTON')
  assert.ok(button)
  assert.ok(button.sourceId)
  assert.ok(button.cssRect)
  assert.ok(button.viewportRect)
  assert.equal(button.viewportRect.w, button.cssRect.w)
})

test('find returns structured geometry and supports rect, visibleOnly, minWidth, and within filters', async t => {
  const { session } = await createSession(t)
  let result = await session.execute('open', { html: FIND_HTML })
  assert.equal(result.ok, true)
  result = await session.execute('find', { query: 'Inside', kind: 'BUTTON' })
  assert.equal(result.ok, true)
  const inside = result.matches[0]
  assert.ok(inside.sourceId)
  assert.ok(inside.viewportRect)
  assert.ok(inside.visibility)
  assert.equal(inside.viewportRect.x, inside.cssRect.x)
  assert.equal(inside.viewportRect.y, inside.cssRect.y)
  const revision = result.revision

  result = await session.execute('find', {
    query: '',
    kind: 'BUTTON',
    options: { rect: { x: inside.cssRect.x - 4, y: inside.cssRect.y - 4, w: inside.cssRect.w + 8, h: inside.cssRect.h + 8 } },
  })
  assert.equal(result.ok, true)
  assert.deepEqual(result.matches.map(match => match.name), ['Inside'])

  result = await session.execute('find', { query: '', kind: 'BUTTON', options: { visibleOnly: true } })
  assert.equal(result.ok, true)
  assert.equal(result.matches.some(match => match.name === 'Far'), false)
  result = await session.execute('find', { query: '', kind: 'BUTTON', options: { visibleOnly: false } })
  assert.equal(result.ok, true)
  assert.equal(result.matches.some(match => match.name === 'Far'), true)

  result = await session.execute('find', { query: '', kind: 'BUTTON', options: { minWidth: 100 } })
  assert.equal(result.ok, true)
  assert.equal(result.matches.every(match => match.cssRect.w >= 100), true)
  assert.equal(result.matches.some(match => match.name === 'Outside'), false)

  result = await session.execute('find', {
    query: '',
    kind: 'BUTTON',
    revision,
    options: { within: inside.handle },
  })
  assert.equal(result.ok, true)
  assert.deepEqual(result.matches.map(match => match.name), ['Inside'])
})

test('structured diff reports added, removed, and changed nodes', async t => {
  const { session } = await createSession(t)
  const html = '<!doctype html><title>Diff</title><h1>Diff</h1><button onclick="this.textContent=\'Clicked\'">Click</button><div id="out">Initial</div>'
  let result = await session.execute('open', { html })
  assert.equal(result.ok, true)
  const beforeRevision = result.revision
  result = await session.execute('eval', {
    options: {
      expression: "document.querySelector('#out').remove(); document.querySelector('button').textContent='Clicked'; document.body.insertAdjacentHTML('beforeend','<p id=added>Added</p>'); 'changed'",
    },
  })
  assert.equal(result.ok, true)
  result = await session.execute('diff', { options: { sinceRevision: beforeRevision, mode: 'viewport' } })
  assert.equal(result.ok, true)
  assert.ok(result.changes)
  assert.ok(result.changes.added.some(node => node.name === 'Added'))
  assert.ok(result.changes.removed.some(node => node.name === 'Initial'))
  assert.ok(result.changes.changed.some(change => change.fields.includes('name') || change.fields.includes('text')))
})

const TICK_HTML = `<!doctype html><title>Revision</title><h1>Revision</h1>
<button onclick="this.textContent='Clicked'">Click</button><div id="tick">0</div>`

test('strict policy rejects an old revision while recent policy accepts a stationary handle', async t => {
  for (const policy of ['strict', 'recent']) {
    const { session } = await createSession(t, { revisionPolicy: policy })
    let result = await session.execute('open', { html: TICK_HTML })
    assert.equal(result.ok, true)
    result = await session.execute('find', { query: 'Click', kind: 'BUTTON' })
    const handle = result.matches[0].handle
    const oldRevision = result.revision
    result = await session.execute('eval', { options: { expression: "document.querySelector('#tick').textContent='1'; 'tick'" } })
    assert.equal(result.ok, true)
    result = await session.execute('observe', {})
    assert.equal(result.ok, true)
    result = await session.execute('click', { handle, revision: oldRevision })
    if (policy === 'strict') {
      assert.equal(result.ok, false)
      assert.equal(result.reason, 'stale-revision')
    } else {
      assert.equal(result.ok, true)
      result = await session.execute('eval', { options: { expression: "document.querySelector('button').textContent" } })
      assert.equal(result.value, 'Clicked')
    }
  }
})

test('recent policy rejects a target whose text changed after the revision', async t => {
  const { session } = await createSession(t, { revisionPolicy: 'recent' })
  let result = await session.execute('open', { html: '<title>Revision change</title><h1>Revision</h1><button onclick="this.textContent=\'Clicked\'">Click</button>' })
  assert.equal(result.ok, true)
  result = await session.execute('find', { query: 'Click', kind: 'BUTTON' })
  const handle = result.matches[0].handle
  const oldRevision = result.revision
  result = await session.execute('eval', {
    options: { expression: "setTimeout(() => { document.querySelector('button').textContent='Changed' }, 100); 'scheduled'" },
  })
  assert.equal(result.ok, true)
  await new Promise(resolve => setTimeout(resolve, 250))
  result = await session.execute('observe', {})
  assert.equal(result.ok, true)
  result = await session.execute('click', { handle, revision: oldRevision })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'stale-revision')
})
