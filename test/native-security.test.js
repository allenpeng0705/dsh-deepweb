import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

const PAGE = `<!doctype html><title>Native Redaction Test</title>
<label>Password <input id="p" type="password" value="initial-secret"></label>
<label>Token <input id="t" value="token-value"></label>
<a href="/reset?token=SECRET-IN-HREF">Password reset</a>`

function createContext(cwd) {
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
  apply(ctx, { defaultViewport: { width: 900, height: 600 }, actionTimeoutMs: 30000, startupTimeoutMs: 30000, maxOutputChars: 24000 })
  return { native: tools.get('deepweb_native'), disposers }
}

test('deepweb_native redacts secrets and validates native file/download parameters', async t => {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(PAGE)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}/`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-native-security-'))
  const { native, disposers } = createContext(cwd)
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await rm(cwd, { recursive: true, force: true })
  })
  const exec = { signal: new AbortController().signal, agent: { id: 'native-security-agent', session: { header: { cwd } } } }

  let result = await native.execute({ action: 'launch', url, sessionId: 'native', options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true, result.text)

  result = await native.execute({ action: 'observe', sessionId: 'native', params: { includeSnapshot: true } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.doesNotMatch(result.text, /initial-secret|token-value|SECRET-IN-HREF/u)
  assert.match(result.text, /Snapshot JSON/u)
  const snapshot = result.result.snapshot
  assert.equal(snapshot.nodes.find(node => node.kind === 'INPUT' && node.name === 'Password').state.value, undefined)
  assert.equal(snapshot.nodes.find(node => node.kind === 'INPUT' && node.name === 'Token').state.value, undefined)
  assert.equal(snapshot.nodes.find(node => node.kind === 'LINK' && node.name === 'Password reset').state.href, undefined)

  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'token-value' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0)
  assert.doesNotMatch(result.text, /token-value/u)
  assert.equal(result.result.matches[0].value, undefined)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'SECRET-IN-HREF' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0)
  assert.doesNotMatch(result.text, /SECRET-IN-HREF/u)
  result = await native.execute({ action: 'call', sessionId: 'native', method: 'Oasis.findInScene', params: { query: 'SECRET-IN-HREF' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0)
  assert.doesNotMatch(result.text, /SECRET-IN-HREF/u)

  result = await native.execute({
    action: 'call',
    sessionId: 'native',
    method: 'Oasis.observeSpatialScene',
    params: { mode: 'viewport', includeSnapshot: true },
  }, exec)
  assert.equal(result.ok, true, result.text)
  assert.doesNotMatch(result.text, /initial-secret|token-value|SECRET-IN-HREF/u)
  const callSnapshot = result.result.snapshot
  assert.equal(callSnapshot.nodes.find(node => node.kind === 'INPUT' && node.name === 'Password').state.value, undefined)
  assert.equal(callSnapshot.nodes.find(node => node.kind === 'INPUT' && node.name === 'Token').state.value, undefined)

  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Password', kind: 'INPUT' } }, exec)
  assert.equal(result.ok, true, result.text)
  const passwordInput = result.result.matches.find(match => match.kind === 'INPUT')
  assert.ok(passwordInput)

  result = await native.execute({
    action: 'call',
    sessionId: 'native',
    method: 'Oasis.setInputFiles',
    params: { handle: passwordInput.handle, revision: result.result.revision, files: '/etc/passwd' },
  }, exec)
  assert.equal(result.ok, false)
  assert.match(result.text, /params\.files to be an array/u)

  result = await native.execute({
    action: 'call',
    sessionId: 'native',
    method: 'Oasis.setDownloadBehavior',
    params: { behavior: 'allow' },
  }, exec)
  assert.equal(result.ok, false)
  assert.match(result.text, /requires a downloadPath/u)

  result = await native.execute({ action: 'close', sessionId: 'native' }, exec)
  assert.equal(result.ok, true, result.text)
})
