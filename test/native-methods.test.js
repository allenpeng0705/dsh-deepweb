import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

const ALL_NATIVE_METHODS = [
  'Oasis.back',
  'Oasis.captureViewportImage',
  'Oasis.clickHandle',
  'Oasis.clickPoint',
  'Oasis.diffSpatialScene',
  'Oasis.drag',
  'Oasis.fillForm',
  'Oasis.findInScene',
  'Oasis.forward',
  'Oasis.hoverHandle',
  'Oasis.listDownloads',
  'Oasis.observeSpatialScene',
  'Oasis.pressKey',
  'Oasis.resolveSceneHandle',
  'Oasis.scroll',
  'Oasis.scrollToHandle',
  'Oasis.selectOption',
  'Oasis.setDownloadBehavior',
  'Oasis.setInputFiles',
  'Oasis.stroke',
  'Oasis.strokeBatch',
  'Oasis.typeIntoHandle',
]

const PAGE = `<!doctype html>
<title>Native Methods Test</title>
<style>
  body { margin: 20px; font: 16px system-ui; }
  #scroller { height: 120px; overflow: auto; border: 1px solid #888; }
  #canvas { display: block; width: 300px; height: 150px; border: 1px solid #333; }
  #drag { width: 120px; height: 60px; background: #ccd; touch-action: none; }
</style>
<button id="button">Click Handle</button><div id="buttonLog">button:0</div>
<button id="pointButton">Click Point</button><div id="pointLog">point:0</div>
<input id="name" aria-label="Name input" placeholder="Name">
<select id="choice" aria-label="Choice"><option value="one">One</option><option value="two">Two</option></select>
<div id="selectLog">choice:one</div>
<input id="file" aria-label="Upload file" type="file" onchange="document.getElementById('fileLog').textContent='file:'+this.files.length+':'+(this.files[0]?.name||'none')">
<div id="fileLog">file:0</div>
<div id="hover" aria-label="Hover target">Hover target</div><div id="hoverLog">hover:0</div>
<div id="drag" aria-label="Drag target">Drag me</div><div id="dragLog">drag:0</div>
<div id="key" aria-label="Key target" tabindex="0">Key target</div><div id="keyLog">key:none</div>
<input id="typeInput" aria-label="Type input" placeholder="Type here">
<input id="fillA" aria-label="Fill A" placeholder="Fill A">
<input id="fillB" aria-label="Fill B" placeholder="Fill B">
<div id="fillLog">fill:none</div>
<div id="scroller"><div style="height:500px">Scroll area</div><button id="bottom">Bottom</button></div>
<div id="scrollLog">scroll:none</div>
<canvas id="canvas" width="300" height="150"></canvas>
<div id="pressure">maxPressure:0.00</div><div id="strokeLog">stroke:none</div>
<a id="downloadLink" href="/download">Download</a>
<a id="next" href="/next">Next</a>
<div style="height:1200px"></div>
<button id="tallButton">Tall Bottom</button>
<script>
  const buttonLog = document.getElementById('buttonLog')
  let buttonCount = 0
  document.getElementById('button').addEventListener('click', () => {
    buttonCount += 1
    buttonLog.textContent = 'button:' + buttonCount
  })
  const pointLog = document.getElementById('pointLog')
  let pointCount = 0
  document.getElementById('pointButton').addEventListener('click', () => {
    pointCount += 1
    pointLog.textContent = 'point:' + pointCount
  })
  document.getElementById('choice').addEventListener('change', event => {
    document.getElementById('selectLog').textContent = 'choice:' + event.target.value
  })
  let hoverCount = 0
  document.getElementById('hover').addEventListener('mouseover', () => {
    hoverCount += 1
    document.getElementById('hoverLog').textContent = 'hover:' + hoverCount
  })
  let dragCount = 0
  document.getElementById('drag').addEventListener('pointerdown', () => {
    dragCount += 1
    document.getElementById('dragLog').textContent = 'drag:' + dragCount
  })
  document.getElementById('key').addEventListener('keydown', event => {
    document.getElementById('keyLog').textContent = 'key:' + event.key
  })
  document.getElementById('typeInput').addEventListener('input', event => {
    document.getElementById('typeLog').textContent = 'type:' + event.target.value
  })
  document.getElementById('fillA').addEventListener('input', () => {
    document.getElementById('fillLog').textContent = 'fill:changed'
  })
  document.getElementById('tallButton').addEventListener('click', () => {
    document.getElementById('scrollLog').textContent = 'scroll:bottom-clicked'
  })
  const canvas = document.getElementById('canvas')
  let strokeCount = 0
  let maxPressure = 0
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    canvas.addEventListener(type, event => {
      if (event.pressure > maxPressure) maxPressure = event.pressure
      document.getElementById('strokeLog').textContent = type + ':' + event.pointerType + ':' + event.pressure.toFixed(2) + ':' + (++strokeCount)
      document.getElementById('pressure').textContent = 'maxPressure:' + maxPressure.toFixed(2)
    })
  }
</script>`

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

function execFor(cwd) {
  return { signal: new AbortController().signal, agent: { id: 'native-methods-agent', session: { header: { cwd } } } }
}

async function nativeCall(native, exec, method, params) {
  return native.execute({ action: 'call', sessionId: 'native', method, params }, exec)
}

function firstMatch(result, predicate = () => true) {
  assert.equal(result.ok, true, result.text)
  return result.result.matches.find(predicate)
}

test('deepweb_native covers the complete 22-method native DeepWeb CDP surface', async t => {
  const server = http.createServer((request, response) => {
    if (request.url === '/download') {
      response.writeHead(200, {
        'content-type': 'text/plain',
        'content-disposition': 'attachment; filename="native-download.txt"',
      })
      response.end('native download\n')
      return
    }
    if (request.url === '/next') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      response.end('<!doctype html><title>Native Methods Next</title><h1>Next Page</h1>')
      return
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(PAGE)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}/`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-native-methods-'))
  await writeFile(path.join(cwd, 'upload.txt'), 'native upload\n')
  const { native, disposers } = createContext(cwd)
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await rm(cwd, { recursive: true, force: true })
  })
  const exec = execFor(cwd)
  const called = new Set(['Oasis.observeSpatialScene', 'Oasis.findInScene', 'Oasis.captureViewportImage'])
  const call = (method, params) => {
    called.add(method)
    return nativeCall(native, exec, method, params)
  }

  let result = await native.execute({ action: 'launch', url, sessionId: 'native', options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true, result.text)

  // observeSpatialScene
  result = await native.execute({ action: 'observe', sessionId: 'native', params: { mode: 'viewport' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.match(result.text, /Native Methods Test/u)
  const initialRevision = result.result.revision

  // findInScene + resolveSceneHandle
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Click Handle', kind: 'BUTTON' } }, exec)
  const button = firstMatch(result, match => match.kind === 'BUTTON')
  assert.ok(button)
  result = await call('Oasis.resolveSceneHandle', { handle: button.handle, revision: result.result.revision })
  assert.equal(result.ok, true, result.text)
  assert.equal(result.result.ok, true, result.text)

  // clickHandle + diffSpatialScene
  result = await call('Oasis.clickHandle', { handle: button.handle, revision: result.result.currentRevisionToken ?? initialRevision })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'button:1' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)
  result = await call('Oasis.diffSpatialScene', { sinceRevision: initialRevision, mode: 'viewport' })
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.fromRevision || result.result.addedCount !== undefined || result.result.text, result.text)

  // clickPoint
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Click Point', kind: 'BUTTON' } }, exec)
  const pointButton = firstMatch(result, match => match.kind === 'BUTTON')
  result = await call('Oasis.clickPoint', {
    x: pointButton.cssRect.x + pointButton.cssRect.w / 2,
    y: pointButton.cssRect.y + pointButton.cssRect.h / 2,
    coordinateSpace: 'document',
  })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'point:1' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // selectOption
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Choice', kind: 'SELECT' } }, exec)
  const select = firstMatch(result, match => match.kind === 'SELECT')
  result = await call('Oasis.selectOption', { handle: select.handle, revision: result.result.revision, value: 'two' })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'choice:two' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // hoverHandle
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Hover target' } }, exec)
  const hover = firstMatch(result)
  result = await call('Oasis.hoverHandle', { handle: hover.handle, revision: result.result.revision })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'hover:1' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // drag
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Drag me' } }, exec)
  const drag = firstMatch(result)
  result = await call('Oasis.drag', {
    from: { x: drag.cssRect.x + drag.cssRect.w / 2, y: drag.cssRect.y + drag.cssRect.h / 2 },
    to: { x: drag.cssRect.x + drag.cssRect.w / 2 + 40, y: drag.cssRect.y + drag.cssRect.h / 2 + 20 },
    coordinateSpace: 'document',
    steps: 4,
  })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'drag:1' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // stroke
  result = await native.execute({ action: 'find', sessionId: 'native', params: { kind: 'CANVAS' } }, exec)
  const canvas = firstMatch(result, match => match.kind === 'CANVAS')
  result = await call('Oasis.stroke', {
    handle: canvas.handle,
    revision: result.result.revision,
    pointerType: 'pen',
    pressureProfile: 'taper-both',
    spacingPx: 4,
    points: [{ x: 15, y: 50 }, { x: 50, y: 25 }, { x: 85, y: 50 }],
  })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'pointerup:pen:' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // strokeBatch
  result = await native.execute({ action: 'find', sessionId: 'native', params: { kind: 'CANVAS' } }, exec)
  const canvas2 = firstMatch(result, match => match.kind === 'CANVAS')
  result = await call('Oasis.strokeBatch', {
    handle: canvas2.handle,
    revision: result.result.revision,
    defaults: { pointerType: 'pen', curve: 'catmull-rom', pressureProfile: 'taper-both', spacingPx: 4 },
    actions: [{ type: 'stroke', points: [{ x: 20, y: 60 }, { x: 50, y: 35 }, { x: 80, y: 60 }] }],
  })
  assert.equal(result.ok, true, result.text)
  assert.equal(result.result.ok, true, result.text)

  // pressKey
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Key target' } }, exec)
  const keyTarget = firstMatch(result)
  result = await call('Oasis.clickHandle', { handle: keyTarget.handle, revision: result.result.revision })
  assert.equal(result.ok, true, result.text)
  result = await call('Oasis.pressKey', { key: 'a' })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'key:a' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // typeIntoHandle
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Type input', kind: 'INPUT' } }, exec)
  const typeInput = firstMatch(result, match => match.kind === 'INPUT')
  result = await call('Oasis.typeIntoHandle', { handle: typeInput.handle, revision: result.result.revision, text: 'typed', clear: true })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'typed' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // fillForm
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Fill A', kind: 'INPUT' } }, exec)
  const fillA = firstMatch(result, match => match.kind === 'INPUT')
  const fillRevision = result.result.revision
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Fill B', kind: 'INPUT' } }, exec)
  const fillB = firstMatch(result, match => match.kind === 'INPUT')
  result = await call('Oasis.fillForm', {
    revision: fillRevision,
    fields: [
      { handle: fillA.handle, text: 'alpha', clear: true },
      { handle: fillB.handle, text: 'beta', clear: true },
    ],
  })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'alpha' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // setInputFiles
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Upload file', kind: 'INPUT' } }, exec)
  const fileInput = firstMatch(result, match => match.kind === 'INPUT')
  result = await call('Oasis.setInputFiles', {
    handle: fileInput.handle,
    revision: result.result.revision,
    files: [path.join(cwd, 'upload.txt')],
  })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'upload.txt' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.ok(result.result.totalMatches > 0, result.text)

  // setDownloadBehavior + click download + listDownloads
  result = await call('Oasis.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(cwd, 'native-downloads') })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Download', kind: 'LINK' } }, exec)
  const downloadLink = firstMatch(result, match => match.kind === 'LINK')
  result = await call('Oasis.clickHandle', { handle: downloadLink.handle, revision: result.result.revision })
  assert.equal(result.ok, true, result.text)
  result = await call('Oasis.listDownloads', { waitForPending: true })
  assert.equal(result.ok, true, result.text)
  assert.match(result.text, /native-download/u)

  // scroll
  result = await call('Oasis.scroll', { deltaY: 250 })
  assert.equal(result.ok, true, result.text)

  // scrollToHandle
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Tall Bottom', kind: 'BUTTON' } }, exec)
  const tallButton = firstMatch(result, match => match.kind === 'BUTTON')
  result = await call('Oasis.scrollToHandle', { handle: tallButton.handle, revision: result.result.revision, align: 'center' })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Tall Bottom', kind: 'BUTTON' } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.equal(firstMatch(result, match => match.kind === 'BUTTON').visibleInViewport, true, result.text)

  // captureViewportImage
  result = await native.execute({ action: 'capture', sessionId: 'native', path: 'page-grid.png', params: { fullDocument: true, grid: '10x10', scale: 0.5 } }, exec)
  assert.equal(result.ok, true, result.text)
  assert.equal((await readFile(path.join(cwd, 'page-grid.png'))).subarray(0, 8).toString('hex'), '89504e470d0a1a0a')

  // back + forward
  result = await native.execute({ action: 'find', sessionId: 'native', params: { query: 'Next', kind: 'LINK' } }, exec)
  const nextLink = firstMatch(result, match => match.kind === 'LINK')
  result = await call('Oasis.clickHandle', { handle: nextLink.handle, revision: result.result.revision })
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'observe', sessionId: 'native', params: { mode: 'viewport' } }, exec)
  assert.match(result.text, /Native Methods Next/u)
  result = await call('Oasis.back', {})
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'observe', sessionId: 'native', params: { mode: 'viewport' } }, exec)
  assert.match(result.text, /Native Methods Test/u)
  result = await call('Oasis.forward', {})
  assert.equal(result.ok, true, result.text)
  result = await native.execute({ action: 'observe', sessionId: 'native', params: { mode: 'viewport' } }, exec)
  assert.match(result.text, /Native Methods Next/u)

  // status + close
  result = await native.execute({ action: 'status', sessionId: 'native' }, exec)
  assert.equal(result.ok, true, result.text)
  assert.equal(result.active, true)
  result = await native.execute({ action: 'close', sessionId: 'native' }, exec)
  assert.equal(result.ok, true, result.text)
  assert.deepEqual([...called].sort(), ALL_NATIVE_METHODS)
})
