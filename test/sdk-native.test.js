import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

const PAGE = `<!doctype html><title>SDK Native Test</title>
<style>body{margin:20px;font:16px system-ui}#tall{height:1400px}</style>
<h1>SDK Native</h1>
<button id="go" onclick="this.textContent='Clicked';console.log('clicked')">Go</button>
<label>Name <input id="name" placeholder="Your name"></label>
<select id="choice"><option value="one">One</option><option value="two">Two</option></select>
<input id="upload" type="file" aria-label="Upload file" onchange="document.getElementById('uploaded').textContent=this.files[0]?.name ?? ''">
<div id="uploaded">none</div>
<a id="download" href="data:text/plain,hello" download="sdk.txt">Download</a>
<button id="dialog" onclick="window.__dialog = confirm('Proceed?')">Dialog</button>
<button id="bottom">Bottom</button>
<div id="banner" style="display:none">Banner</div>
<div id="tall"></div>
<iframe name="child" src="/frame"></iframe>
<script>console.log('boot'); setTimeout(() => { const b = document.getElementById('banner'); b.style.display = 'block'; b.textContent = 'Late Banner' }, 300)</script>`

const FRAME = `<!doctype html><title>Child Frame</title><h1>Child</h1>
<button id="ib" onclick="this.textContent='IframeClicked'">Child Go</button>
<input id="it" placeholder="child input">`

const NEXT = `<!doctype html><title>Next Page</title><h1>Next</h1>`

function createContext(cwd, config = {}) {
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

function execFor(cwd, id = 'sdk-native-agent') {
  return { signal: new AbortController().signal, agent: { id, session: { header: { cwd } } } }
}

function findButton(result, text) {
  assert.equal(result.ok, true, result.text)
  return result.result.matches.find(match => match.kind === 'BUTTON' && match.name.includes(text))
}

test('deepweb_native SDK backend covers core native actions, events, and captures', async t => {
  const server = http.createServer((request, response) => {
    const body = request.url === '/frame' ? FRAME : request.url === '/next' ? NEXT : PAGE
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(body)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-sdk-native-'))
  const { native, disposers } = createContext(cwd)
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await rm(cwd, { recursive: true, force: true })
  })
  const exec = execFor(cwd)
  const call = (action, params = {}, extra = {}) => native.execute({ action, sessionId: 'sdk', params, ...extra }, exec)
  const invoke = (method, params = {}) => native.execute({ action: 'call', sessionId: 'sdk', method, params }, exec)

  let result = await native.execute({ action: 'launch', sessionId: 'sdk', options: { backend: 'sdk', allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.equal(result.backend, 'sdk')
  result = await native.execute({ action: 'status', sessionId: 'sdk' }, exec)
  assert.equal(result.active, true)
  assert.equal(result.backend, 'sdk')
  result = await native.execute({ action: 'launch', sessionId: 'sdk', options: { backend: 'serve' }, url: base + '/' }, exec)
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'backend-mismatch')

  result = await native.execute({ action: 'open', sessionId: 'sdk', url: base + '/' }, exec)
  assert.equal(result.ok, true, result.text)
  result = await call('observe', { mode: 'viewport' })
  assert.equal(result.ok, true, result.text)
  assert.equal(result.result.title, 'SDK Native Test')
  assert.match(result.result.revision, /browser-navigation/u)
  assert.match(result.text, /SDK Native/u)

  result = await call('events', { limit: 50 })
  assert.equal(result.ok, true, result.text)
  const eventTypes = result.result.events.map(event => event.type)
  assert.ok(eventTypes.includes('request'), result.text)
  assert.ok(eventTypes.includes('response'), result.text)
  assert.ok(eventTypes.includes('ready'), result.text)
  assert.ok(result.result.events.some(event => event.type === 'console' && event.text === 'boot'), result.text)
  const cursor = result.result.cursor

  result = await call('find', { query: 'Go', kind: 'BUTTON' })
  const go = findButton(result, 'Go')
  assert.ok(go)
  result = await invoke('Oasis.clickHandle', { handle: go.handle, revision: result.result.revision, includeDiff: true })
  assert.equal(result.ok, true, result.text)
  assert.equal(result.result.ok, true, result.text)
  assert.ok(result.result.diff, 'SDK click should include a post-action diff')
  result = await call('events', { sinceSeq: cursor, types: ['console'] })
  assert.ok(result.result.events.some(event => event.type === 'console' && event.text === 'clicked'), result.text)

  result = await call('find', { query: 'Your name', kind: 'INPUT' })
  const nameInput = result.result.matches[0]
  assert.ok(nameInput)
  result = await invoke('Oasis.typeIntoHandle', { handle: nameInput.handle, revision: result.result.revision, text: 'Ada', clear: true })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'document.querySelector("#name").value' })
  assert.match(result.text, /Ada/u)

  result = await call('find', { kind: 'SELECT' })
  const select = result.result.matches[0]
  assert.ok(select, result.text)
  result = await invoke('Oasis.selectOption', { handle: select.handle, revision: result.result.revision, value: 'two' })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'document.querySelector("#choice").value' })
  assert.match(result.text, /two/u)

  result = await call('find', { query: 'Upload file', kind: 'INPUT' })
  const uploadInput = result.result.matches[0]
  assert.ok(uploadInput, result.text)
  const uploadPath = path.join(cwd, 'upload.txt')
  await writeFile(uploadPath, 'hello sdk')
  result = await invoke('Oasis.setInputFiles', { handle: uploadInput.handle, revision: result.result.revision, files: [uploadPath] })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'document.querySelector("#uploaded").textContent' })
  assert.match(result.text, /upload\.txt/u)

  result = await call('find', { query: 'Bottom', kind: 'BUTTON' })
  const bottom = result.result.matches[0]
  assert.ok(bottom)
  result = await invoke('Oasis.scrollToHandle', { handle: bottom.handle, revision: result.result.revision, align: 'center' })
  assert.equal(result.ok, true, result.text)
  result = await call('find', { query: 'Bottom', kind: 'BUTTON' })
  assert.equal(result.result.matches[0].visibleInViewport, true)

  result = await invoke('Oasis.pressKey', { key: 'Tab' })
  assert.equal(result.ok, true, result.text)
  result = await call('wait', { selector: '#go' })
  assert.equal(result.ok, true, result.text)
  result = await call('wait', { script: 'document.title.includes("SDK Native")' })
  assert.equal(result.ok, true, result.text)

  result = await call('html')
  assert.equal(result.ok, true, result.text)
  assert.match(result.text, /SDK Native/u)
  result = await call('capture', { scale: 0.5 }, { path: 'sdk-page.png' })
  assert.equal(result.ok, true, result.text)
  assert.equal((await readFile(path.join(cwd, 'sdk-page.png'))).subarray(0, 8).toString('hex'), '89504e470d0a1a0a')

  result = await call('history', { operation: 'reload' })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'open', sessionId: 'sdk', url: base + '/next' }, exec)
  assert.equal(result.ok, true, result.text)
  result = await call('observe', { mode: 'viewport' })
  assert.match(result.text, /Next Page/u)
  result = await call('history', { operation: 'back' })
  assert.equal(result.ok, true, result.text)
  result = await call('observe', { mode: 'viewport' })
  assert.match(result.text, /SDK Native Test/u)

  result = await call('load_html', { html: '<!doctype html><title>Inline SDK</title><h1>Inline</h1>' })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'document.title' })
  assert.match(result.text, /Inline SDK/u)

  result = await invoke('Oasis.strokeBatch', {})
  assert.equal(result.ok, false)
  assert.match(result.text, /requires the serve backend/u)
  result = await native.execute({ action: 'close', sessionId: 'sdk' }, exec)
  assert.equal(result.ok, true, result.text)
})

test('deepweb_native SDK backend exposes auth, frames, configuration, and dialogs', async t => {
  const server = http.createServer((request, response) => {
    if (request.url === '/headers') {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify(request.headers))
      return
    }
    const body = request.url === '/frame' ? FRAME : PAGE
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(body)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-sdk-features-'))
  const { native, disposers } = createContext(cwd)
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await rm(cwd, { recursive: true, force: true })
  })
  const exec = execFor(cwd, 'sdk-feature-agent')
  const call = (action, params = {}) => native.execute({ action, sessionId: 'sdk', params }, exec)
  const invoke = (method, params = {}) => native.execute({ action: 'call', sessionId: 'sdk', method, params }, exec)

  let result = await native.execute({ action: 'launch', url: base + '/', sessionId: 'sdk', options: { backend: 'sdk', allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true, result.text)
  await new Promise(resolve => setTimeout(resolve, 500))

  result = await call('auth', { operation: 'set-cookies', cookies: [{ name: 'sdk_cookie', value: 'abc', domain: '127.0.0.1', path: '/' }] })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'document.cookie' })
  assert.match(result.text, /sdk_cookie=abc/u)
  result = await call('auth', { operation: 'cookies' })
  assert.equal(result.ok, true, result.text)
  assert.equal(result.result.cookies[0].value, undefined)
  assert.equal(result.result.valuesRedacted, true)
  result = await call('auth', { operation: 'state' })
  assert.equal(result.ok, true, result.text)
  assert.equal(result.result.valuesRedacted, true)
  assert.ok(!JSON.stringify(result.result.state.cookies).includes('abc'))
  result = await call('auth', { operation: 'clear-cookies' })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'document.cookie' })
  assert.doesNotMatch(result.text, /sdk_cookie/u)

  result = await call('configure', { viewport: { width: 640, height: 480 }, colorScheme: 'dark' })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'innerWidth + "x" + innerHeight + ":" + matchMedia("(prefers-color-scheme: dark)").matches' })
  assert.match(result.text, /640x480:true/u)
  result = await call('configure', { headers: { 'x-sdk-test': 'yes' } })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'fetch("/headers").then(r => r.json())' })
  assert.match(result.text, /x-sdk-test/u)
  assert.match(result.text, /yes/u)
  result = await call('network', { operation: 'add', rule: { action: 'deny', match: { urlIncludes: '/blocked' } } })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'fetch("/blocked").then(r => "status:" + r.status).catch(() => "blocked")' })
  assert.match(result.text, /blocked/u)
  result = await call('network', { operation: 'add', rule: { action: 'fulfill', match: { urlIncludes: '/mock.json' }, status: 200, headers: { 'content-type': 'application/json' }, body: '{"mocked":true}' } })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'fetch("/mock.json").then(r => r.json())' })
  assert.match(result.text, /mocked/u)
  result = await call('network', { operation: 'add', rule: { action: 'headers', match: { urlIncludes: '/headers' }, headers: { 'x-sdk-network': 'yes' } } })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'fetch("/headers").then(r => r.json())' })
  assert.match(result.text, /x-sdk-network/u)
  result = await call('network', { operation: 'list' })
  assert.equal(result.result.rules.length, 3)
  result = await call('network', { operation: 'clear' })
  assert.equal(result.ok, true, result.text)
  result = await call('network', { operation: 'list' })
  assert.equal(result.result.rules.length, 0)

  result = await call('eval', { expression: 'document.querySelector("#dialog").click()' })
  assert.equal(result.ok, true, result.text)
  await new Promise(resolve => setTimeout(resolve, 300))
  result = await call('eval', { expression: 'window.__dialog' })
  assert.match(result.text, /false/u)
  result = await call('events', { types: ['dialog'] })
  assert.ok(result.result.events.some(event => event.type === 'dialog' && event.decision === 'dismiss'), result.text)

  result = await call('dialogs', { operation: 'set', action: 'accept' })
  assert.equal(result.ok, true, result.text)
  result = await call('eval', { expression: 'document.querySelector("#dialog").click()' })
  assert.equal(result.ok, true, result.text)
  await new Promise(resolve => setTimeout(resolve, 300))
  result = await call('events', { types: ['dialog'] })
  assert.ok(result.result.events.some(event => event.type === 'dialog' && event.decision === 'accept'), result.text)
  result = await call('eval', { expression: 'window.__dialog' })
  assert.match(result.text, /true/u)

  result = await call('frames', { operation: 'list' })
  assert.equal(result.ok, true, result.text)
  const frame = result.result.frames.find(item => item.name === 'child')
  assert.ok(frame, result.text)
  result = await call('frames', { operation: 'observe', frame: frame.name })
  assert.equal(result.ok, true, result.text)
  assert.equal(result.result.title, 'Child Frame')
  const frameButton = result.result.snapshot.nodes.find(node => node.kind === 'BUTTON')
  assert.ok(frameButton, result.text)
  result = await call('frames', { operation: 'click', frame: frame.name, handle: frameButton.handle, revision: result.result.revision })
  assert.equal(result.ok, true, result.text)
  result = await call('frames', { operation: 'evaluate', frame: frame.name, expression: 'document.querySelector("#ib").textContent' })
  assert.match(result.text, /IframeClicked/u)

  result = await call('watch', { operation: 'add', id: 'banner', target: 'css:#banner', on: 'appear' })
  assert.equal(result.ok, true, result.text)
  await new Promise(resolve => setTimeout(resolve, 300))
  result = await call('events', { types: ['watcher'] })
  assert.ok(result.result.events.some(event => event.watchId === 'banner' && event.phase === 'appear'), result.text)
  result = await call('watch', { operation: 'list' })
  assert.equal(result.result.watchers.length, 1)
  result = await call('watch', { operation: 'remove', id: 'banner' })
  assert.equal(result.ok, true, result.text)
  result = await call('watch', { operation: 'list' })
  assert.equal(result.result.watchers.length, 0)

  result = await call('events', { limit: 50 })
  assert.ok(result.result.events.some(event => event.type === 'console' && event.text === 'boot'), result.text)
  result = await invoke('Oasis.strokeBatch', {})
  assert.equal(result.ok, false)
  assert.match(result.text, /requires the serve backend/u)
  result = await native.execute({ action: 'close', sessionId: 'sdk' }, exec)
  assert.equal(result.ok, true, result.text)
})

test('nativeBackend default and auto selection choose SDK, while locale requires serve', async t => {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end('<!doctype html><title>Backend Selection</title><h1>Backend Selection</h1>')
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}/`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-sdk-selection-'))
  const { native, disposers } = createContext(cwd, { nativeBackend: 'sdk' })
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await rm(cwd, { recursive: true, force: true })
  })
  const exec = execFor(cwd, 'sdk-selection-agent')

  let result = await native.execute({ action: 'launch', url, sessionId: 'configured', options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.equal(result.backend, 'sdk')
  result = await native.execute({ action: 'close', sessionId: 'configured' }, exec)
  assert.equal(result.ok, true, result.text)

  result = await native.execute({ action: 'launch', url, sessionId: 'auto', options: { backend: 'auto', allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.equal(result.backend, 'sdk')
  result = await native.execute({ action: 'close', sessionId: 'auto' }, exec)
  assert.equal(result.ok, true, result.text)

  result = await native.execute({ action: 'launch', url, sessionId: 'locale', options: { backend: 'sdk', locale: 'en-US', allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'launch-failed')
  assert.match(result.text, /locale\/timezone launch options require the serve backend/u)
})
