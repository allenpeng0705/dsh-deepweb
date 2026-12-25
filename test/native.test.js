import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

const PAGE = `<!doctype html><title>Native Canvas Test</title>
<style>body{margin:20px;font:18px system-ui}#c{display:block;width:300px;height:150px;border:1px solid #333}</style>
<canvas id="c" width="300" height="150"></canvas><div id="log">none</div><div id="pressure">maxPressure:0.00</div>
<script>
const canvas = document.getElementById('c')
const log = document.getElementById('log')
const pressure = document.getElementById('pressure')
let count = 0
let maxPressure = 0
for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
  canvas.addEventListener(type, event => {
    count += 1
    if (event.pressure > maxPressure) maxPressure = event.pressure
    log.textContent = type + ':' + event.pointerType + ':' + event.pressure.toFixed(2) + ':' + count
    pressure.textContent = 'maxPressure:' + maxPressure.toFixed(2)
  })
}
</script>`

test('deepweb_native exposes the native DeepWeb CDP surface for strokeBatch and grid capture', async t => {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(PAGE)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}/`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-native-test-'))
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
    await rm(cwd, { recursive: true, force: true })
  })
  apply(ctx, { defaultViewport: { width: 900, height: 600 }, actionTimeoutMs: 30000, startupTimeoutMs: 30000, maxOutputChars: 24000 })
  const native = tools.get('deepweb_native')
  const exec = { signal: new AbortController().signal, agent: { id: 'native-agent', session: { header: { cwd } } } }

  let result = await native.execute({ action: 'launch', url, sessionId: 'native', options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true)
  result = await native.execute({ action: 'call', sessionId: 'native', method: 'Runtime.evaluate', params: { expression: '1+1' } }, exec)
  assert.equal(result.ok, false)
  assert.match(result.text, /native DeepWeb methods only/u)
  result = await native.execute({ action: 'open', sessionId: 'native', url }, exec)
  assert.equal(result.ok, true)
  result = await native.execute({ action: 'call', sessionId: 'native', method: 'DeepWeb.observeSpatialScene', params: { mode: 'viewport' } }, exec)
  assert.equal(result.ok, true)
  result = await native.execute({ action: 'call', sessionId: 'native', method: 'observeSpatialScene', params: { mode: 'viewport' } }, exec)
  assert.equal(result.ok, true)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { kind: 'CANVAS' } }, exec)
  assert.equal(result.ok, true)
  const canvas = result.result.matches.find(match => match.kind === 'CANVAS')
  assert.ok(canvas, 'native find should return the canvas handle')
  const revision = result.result.revision
  result = await native.execute({ action: 'call', sessionId: 'native', method: 'Oasis.setDownloadBehavior', params: { behavior: 'allow', downloadPath: '/tmp/native-escape' } }, exec)
  assert.equal(result.ok, false)
  assert.match(result.text, /inside the session workspace/u)
  result = await native.execute({ action: 'call', sessionId: 'native', method: 'Oasis.setInputFiles', params: { handle: canvas.handle, revision, files: ['/etc/passwd'] } }, exec)
  assert.equal(result.ok, false)
  assert.match(result.text, /inside the session workspace/u)
  result = await native.execute({
    action: 'capture',
    sessionId: 'native',
    path: '/tmp/native-capture-escape.png',
    params: { handle: canvas.handle, revision, grid: '10x10' },
  }, exec)
  assert.equal(result.ok, false)
  assert.match(result.text, /inside the session workspace/u)

  result = await native.execute({
    action: 'call',
    sessionId: 'native',
    method: 'Oasis.strokeBatch',
    params: {
      handle: canvas.handle,
      revision,
      defaults: { pointerType: 'pen', curve: 'catmull-rom', pressureProfile: 'taper-both', spacingPx: 4 },
      actions: [{ type: 'stroke', points: [{ x: 20, y: 50 }, { x: 50, y: 30 }, { x: 80, y: 50 }] }],
    },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.result?.ok, true)

  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'pointerup' } }, exec)
  assert.equal(result.ok, true)
  assert.ok(result.result.totalMatches > 0, 'strokeBatch should dispatch pointerdown events')
  assert.match(result.text, /pointerup:pen:/u)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'maxPressure' } }, exec)
  assert.equal(result.ok, true)
  const pressureMatch = /maxPressure:([0-9.]+)/u.exec(result.text)
  assert.ok(pressureMatch, 'strokeBatch should report pressure')
  assert.ok(Number(pressureMatch[1]) > 0, 'pen pressure should be above zero')

  result = await native.execute({
    action: 'capture',
    sessionId: 'native',
    path: 'grid.png',
    params: { handle: canvas.handle, revision, grid: '10x10', scale: 0.5 },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal((await readFile(path.join(cwd, 'grid.png'))).subarray(0, 8).toString('hex'), '89504e470d0a1a0a')

  result = await native.execute({ action: 'close', sessionId: 'native' }, exec)
  assert.equal(result.ok, true)
})
