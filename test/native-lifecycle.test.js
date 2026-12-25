import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'
import { NativeDeepWebSession } from '../lib/native-deepweb.js'

const PAGE = '<!doctype html><title>Native Lifecycle Test</title><h1>Native lifecycle</h1>'

function createContext(cwd, config) {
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
  apply(ctx, {
    defaultViewport: { width: 900, height: 600 },
    actionTimeoutMs: 30000,
    startupTimeoutMs: 30000,
    maxOutputChars: 24000,
    ...config,
  })
  return { native: tools.get('deepweb_native'), disposers }
}

test('deepweb_native lifecycle: no-session errors, URL policy, session limit, and close/reopen', async t => {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(PAGE)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}/`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-native-lifecycle-'))
  const { native, disposers } = createContext(cwd, { maxNativeSessionsPerAgent: 1, blockedHostnames: ['blocked.example'] })
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await rm(cwd, { recursive: true, force: true })
  })
  const exec = { signal: new AbortController().signal, agent: { id: 'native-lifecycle-agent', session: { header: { cwd } } } }

  let result = await native.execute({ action: 'status', sessionId: 'native' }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.active, false)
  result = await native.execute({ action: 'call', sessionId: 'native', method: 'Oasis.observeSpatialScene', params: {} }, exec)
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'no-session')
  result = await native.execute({ action: 'close', sessionId: 'native' }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.active, false)

  await assert.rejects(
    native.execute({ action: 'launch', url: 'https://blocked.example/', sessionId: 'blocked' }, exec),
    /hostname blocked by policy/u,
  )
  await assert.rejects(
    native.execute({ action: 'launch', url: 'file:///etc/passwd', sessionId: 'bad-url' }, exec),
    /http or https/u,
  )

  result = await native.execute({ action: 'launch', url, sessionId: 'first', options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'status', sessionId: 'first' }, exec)
  assert.equal(result.active, true)
  result = await native.execute({ action: 'launch', url, sessionId: 'second', options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'launch-failed')
  assert.match(result.text, /maxNativeSessionsPerAgent/u)

  result = await native.execute({ action: 'close', sessionId: 'first' }, exec)
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'status', sessionId: 'first' }, exec)
  assert.equal(result.active, false)
  result = await native.execute({ action: 'launch', url, sessionId: 'second', options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'close', sessionId: 'second' }, exec)
  assert.equal(result.ok, true, result.text)
})

test('NativeDeepWebSession uses an ephemeral profile unless profileDir is provided', () => {
  const ephemeral = new NativeDeepWebSession({
    id: 'ephemeral',
    agentKey: 'agent',
    cwd: process.cwd(),
    config: {},
    launchOptions: {},
  })
  assert.ok(ephemeral._args().includes('--ephemeral'))
  const persistent = new NativeDeepWebSession({
    id: 'persistent',
    agentKey: 'agent',
    cwd: process.cwd(),
    config: {},
    launchOptions: { profileDir: path.join(process.cwd(), '.deepweb/profiles/native-lifecycle') },
  })
  const args = persistent._args()
  assert.ok(args.includes('--profile-dir=' + path.join(process.cwd(), '.deepweb/profiles/native-lifecycle')))
  assert.equal(args.includes('--ephemeral'), false)
})

test('deepweb_native persistent profile keeps cookies across sessions and ephemeral does not', async t => {
  const server = http.createServer((request, response) => {
    const set = request.url?.startsWith('/set')
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(`<!doctype html><title>Native Profile Test</title><div id="cookie"></div><script>
      ${set ? "document.cookie='native=persist; Max-Age=3600; Path=/';" : ''}
      document.getElementById('cookie').textContent = 'cookie:' + document.cookie
    </script>`)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-native-profile-'))
  const { native, disposers } = createContext(cwd, {})
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await rm(cwd, { recursive: true, force: true })
  })
  const exec = { signal: new AbortController().signal, agent: { id: 'native-profile-agent', session: { header: { cwd } } } }
  const profileDir = path.join(cwd, 'profile')

  let result = await native.execute({
    action: 'launch',
    url: `${url}/set`,
    sessionId: 'persist1',
    options: { allowPrivateNetwork: true, profileDir },
  }, exec)
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'observe', sessionId: 'persist1', params: { mode: 'viewport' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.match(result.text, /native=persist/u)
  result = await native.execute({ action: 'close', sessionId: 'persist1' }, exec)
  assert.equal(result.ok, true, result.text)

  result = await native.execute({
    action: 'launch',
    url: `${url}/show`,
    sessionId: 'persist2',
    options: { allowPrivateNetwork: true, profileDir },
  }, exec)
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'observe', sessionId: 'persist2', params: { mode: 'viewport' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.match(result.text, /native=persist/u)
  result = await native.execute({ action: 'close', sessionId: 'persist2' }, exec)
  assert.equal(result.ok, true, result.text)

  result = await native.execute({
    action: 'launch',
    url: `${url}/show`,
    sessionId: 'ephemeral',
    options: { allowPrivateNetwork: true },
  }, exec)
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'observe', sessionId: 'ephemeral', params: { mode: 'viewport' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.doesNotMatch(result.text, /native=persist/u)
  result = await native.execute({ action: 'close', sessionId: 'ephemeral' }, exec)
  assert.equal(result.ok, true, result.text)
})
