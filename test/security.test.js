import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BridgeBrowserSession } from '../lib/browser.js'
import { createDeepWebRequestPolicy } from '../lib/request-policy.js'
import { redactSensitiveSketch, redactSensitiveSnapshot } from '../lib/redact.js'

test('request policy blocks credentials, non-web protocols, and configured hostnames', () => {
  const policy = createDeepWebRequestPolicy({ blockedHostnames: ['example.com'] })
  assert.equal(policy({ url: 'https://allowed.test/' }), 'allow')
  assert.equal(policy({ url: 'wss://allowed.test/socket' }), 'allow')
  assert.equal(policy({ url: 'about:blank' }), 'allow')
  assert.equal(policy({ url: 'file:///tmp/secret' }).action, 'deny')
  assert.equal(policy({ url: 'https://user:pass@allowed.test/' }).action, 'deny')
  assert.equal(policy({ url: 'https://sub.example.com/' }).action, 'deny')
  assert.equal(policy({ url: 'https://example.com./' }).action, 'deny')
  assert.equal(policy({ url: 'https://example.com.evil.test/' }), 'allow')
})

test('sensitive password and token-like values are removed from sketches and snapshots', () => {
  const nodes = [
    { handle: '@e1', name: 'Password', state: { inputType: 'password', value: 'secret' } },
    { handle: '@e2', name: 'Token', state: { value: 'token123' } },
    { handle: '@e3', name: 'Name', state: { value: 'Ada' } },
  ]
  const sketch = 'INPUT @e1 "Password" val="secret"\nINPUT @e2 "Token" val="token123"\nINPUT @e3 "Name" val="Ada"'
  const redacted = redactSensitiveSketch(sketch, nodes)
  assert.doesNotMatch(redacted, /secret|token123/)
  assert.match(redacted, /val="\[redacted\]"/)
  assert.match(redacted, /"Ada"/)
  const snapshot = redactSensitiveSnapshot({ nodes })
  assert.equal(snapshot.nodes[0].state.value, undefined)
  assert.equal(snapshot.nodes[1].state.value, undefined)
  assert.equal(snapshot.nodes[2].state.value, 'Ada')
})

test('DeepWeb browser redacts secrets in live SDL, diffs, and snapshots', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-redact-live-'))
  const config = {
    defaultViewport: { width: 900, height: 600 },
    allowPrivateNetwork: false,
    blockedHostnames: [],
    allowOutsideWorkspace: false,
    maxSessionsPerAgent: 2,
    actionTimeoutMs: 30000,
    scriptTimeoutMs: 120000,
    printTimeoutMs: 120000,
    startupTimeoutMs: 30000,
    maxOutputChars: 24000,
    registerSkill: true,
  }
  const session = new BridgeBrowserSession({ id: 'redact', agentKey: 'test-agent', cwd, config, launchOptions: { viewport: config.defaultViewport, headless: true, allowPrivateNetwork: false } })
  t.after(async () => {
    await session.stop()
    await rm(cwd, { recursive: true, force: true })
  })
  await session.start()
  let result = await session.execute('open', { html: '<label>Password <input id="p" type="password" value="initial-secret"></label><label>Token <input id="t" value="token-value"></label><a href="/reset?token=SECRET-IN-HREF">Password reset</a>' })
  assert.equal(result.ok, true)
  assert.doesNotMatch(result.text, /initial-secret|token-value|SECRET-IN-HREF/)
  result = await session.execute('observe', { options: { includeSnapshot: true } })
  assert.equal(result.ok, true)
  assert.doesNotMatch(result.text, /initial-secret|token-value|SECRET-IN-HREF/)
  assert.match(result.text, /Snapshot JSON/)
  assert.equal(result.snapshot.nodes.find(node => node.kind === 'INPUT' && node.name === 'Password').state.value, undefined)
  assert.equal(result.snapshot.nodes.find(node => node.kind === 'INPUT' && node.name === 'Token').state.value, undefined)
  assert.equal(result.snapshot.nodes.find(node => node.kind === 'LINK' && node.name === 'Password reset').state.href, undefined)

  result = await session.execute('find', { query: 'token-value' })
  assert.equal(result.ok, true)
  assert.equal(result.totalMatches, 0)
  result = await session.execute('find', { query: 'SECRET-IN-HREF' })
  assert.equal(result.ok, true)
  assert.equal(result.totalMatches, 0)

  result = await session.execute('playwright', { options: { code: "return await cdp.send('DeepWeb.observeSpatialScene', { mode: 'viewport', includeSnapshot: true })" } })
  assert.equal(result.ok, true)
  assert.doesNotMatch(JSON.stringify(result.value), /initial-secret|token-value/)
  const escapedSnapshot = result.value.snapshot ?? result.value.result?.snapshot
  assert.equal(escapedSnapshot.nodes.find(node => node.kind === 'INPUT' && node.name === 'Password').state.value, undefined)
  assert.equal(escapedSnapshot.nodes.find(node => node.kind === 'INPUT' && node.name === 'Token').state.value, undefined)

  result = await session.execute('find', { query: 'Password', kind: 'INPUT' })
  assert.equal(result.ok, true)
  result = await session.execute('type', { handle: result.matches[0].handle, revision: result.revision, text: 'hunter2-new-secret', options: { clear: true } })
  assert.equal(result.ok, true)
  assert.doesNotMatch(result.text, /hunter2-new-secret/)
})

test('DeepWeb browser blocks policy-bypassing new pages and download redirection', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-surface-live-'))
  const config = {
    defaultViewport: { width: 900, height: 600 },
    allowPrivateNetwork: false,
    blockedHostnames: [],
    allowOutsideWorkspace: false,
    maxSessionsPerAgent: 2,
    actionTimeoutMs: 30000,
    scriptTimeoutMs: 120000,
    printTimeoutMs: 120000,
    startupTimeoutMs: 30000,
    maxOutputChars: 24000,
    registerSkill: true,
  }
  const session = new BridgeBrowserSession({ id: 'surface', agentKey: 'test-agent', cwd, config, launchOptions: { viewport: config.defaultViewport, headless: true, allowPrivateNetwork: false } })
  t.after(async () => {
    await session.stop()
    await rm(cwd, { recursive: true, force: true })
  })
  await session.start()
  let result = await session.execute('open', { html: '<h1>Policy surface</h1>' })
  assert.equal(result.ok, true)

  result = await session.execute('playwright', { options: { code: `
    const attempt = async action => { try { await action(); return 'allowed' } catch (error) { return String(error) } }
    return {
      browserNewPage: await attempt(() => browser.newPage()),
      contextNewPage: await attempt(() => context.newPage()),
      hasSessionCdp: typeof session.cdp,
      hasSessionBrowser: typeof session.browser,
      safeCdpDownload: await attempt(() => cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: '/tmp' })),
    }
  ` } })
  assert.equal(result.ok, true)
  assert.match(result.value.browserNewPage, /disabled/)
  assert.match(result.value.contextNewPage, /disabled/)
  assert.equal(result.value.hasSessionCdp, 'undefined')
  assert.equal(result.value.hasSessionBrowser, 'undefined')
  assert.match(result.value.safeCdpDownload, /disabled/)

  result = await session.execute('cdp', { options: { method: 'Browser.setDownloadBehavior', params: { behavior: 'allow', downloadPath: '/tmp' } } })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'blocked-cdp-method')
  result = await session.execute('cdp', { options: { method: 'Target.createTarget', params: { url: 'about:blank' } } })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'blocked-cdp-method')
})
