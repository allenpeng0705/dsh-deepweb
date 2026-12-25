import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { runPrint } from '../lib/print.js'

const CONFIG = { printTimeoutMs: 120000 }
const HTML = `<!doctype html><html><head><title>Print test</title><style>
body { font: 20px system-ui; }
@page { size: A4; margin: 0.5in; }
</style></head><body><h1>Print test</h1><p>Hello VMPrint</p></body></html>`

test('deepweb print produces PDF, PNG, SDL, SDL JSON, and HTML from native SDK', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-print-test-'))
  t.after(async () => { await rm(cwd, { recursive: true, force: true }) })
  for (const format of ['pdf', 'png', 'sdl', 'sdl-json', 'html']) {
    const outputPath = path.join(cwd, `out.${format === 'sdl-json' ? 'json' : format}`)
    const request = {
      html: HTML,
      format,
      outputPath,
      viewport: { width: 900, height: 600 },
      allowPrivateNetwork: false,
      ...(format === 'pdf' ? { options: { format: 'A4' } } : {}),
    }
    const result = await runPrint({ request, cwd, config: CONFIG })
    assert.equal(result.ok, true)
    if (format === 'pdf') assert.equal((await readFile(outputPath)).subarray(0, 5).toString(), '%PDF-')
    if (format === 'png') assert.equal((await readFile(outputPath)).subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    if (format === 'sdl') assert.match(result.text, /SCENE 100x100/)
    if (format === 'sdl-json') assert.ok(Array.isArray(result.json.nodes))
    if (format === 'html') assert.match(result.text, /Print test/)
  }
})

test('deepweb print redacts password and token-like values in SDL and SDL JSON', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-print-redact-'))
  t.after(async () => { await rm(cwd, { recursive: true, force: true }) })
  const html = '<label>Password <input type="password" value="initial-secret"></label><label>Token <input value="token-value"></label>'
  for (const format of ['sdl', 'sdl-json']) {
    const result = await runPrint({
      request: { html, format, viewport: { width: 900, height: 600 }, allowPrivateNetwork: false },
      cwd,
      config: CONFIG,
    })
    assert.equal(result.ok, true)
    const rendered = format === 'sdl' ? result.text : JSON.stringify(result.json)
    assert.doesNotMatch(rendered, /initial-secret|token-value/)
    if (format === 'sdl-json') {
      assert.equal(result.json.nodes.find(node => node.kind === 'INPUT' && node.name === 'Password').state.value, undefined)
      assert.equal(result.json.nodes.find(node => node.kind === 'INPUT' && node.name === 'Token').state.value, undefined)
    }
  }
})

test('deepweb print renders a timeline PDF deck when frames are requested', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-print-timeline-'))
  t.after(async () => { await rm(cwd, { recursive: true, force: true }) })
  const html = `<!doctype html><html><head><title>Timeline</title><style>
  @keyframes slide { from { transform: translateX(0); } to { transform: translateX(120px); } }
  .card { width: 120px; height: 80px; background: #1a2b4c; animation: slide 1s linear infinite; }
  </style></head><body><h1>Timeline</h1><div class="card"></div></body></html>`
  const outputPath = path.join(cwd, 'deck.pdf')
  const result = await runPrint({
    request: {
      html,
      format: 'pdf',
      outputPath,
      viewport: { width: 900, height: 600 },
      allowPrivateNetwork: false,
      frames: 2,
      intervalMs: 50,
      startMs: 0,
      options: { format: 'A4' },
    },
    cwd,
    config: CONFIG,
  })
  assert.equal(result.ok, true)
  const bytes = await readFile(outputPath)
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-')
  assert.ok(bytes.length > 1000)
})
