import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

function hasUndefined(value) {
  if (value === undefined) return true
  if (Array.isArray(value)) return value.some(hasUndefined)
  if (value && typeof value === 'object') return Object.values(value).some(hasUndefined)
  return false
}

test('apply registers all five tools and all DeepWeb runtime skills; tool boundary rejects unknown options and sanitizes output', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-tool-test-'))
  const tools = new Map()
  const skills = []
  const disposers = []
  const ctx = {
    logger: { warn() {}, info() {}, error() {} },
    tools: { register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) } },
    get() { return undefined },
    on() { return () => {} },
    effect(factory) { const dispose = factory(); if (typeof dispose === 'function') disposers.push(dispose); return dispose },
    inject(_deps, callback) { callback({ skills: { register(skill) { skills.push(skill); return () => {} } } }) },
  }
  t.after(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await rm(cwd, { recursive: true, force: true })
  })
  apply(ctx, { defaultViewport: { width: 900, height: 600 }, actionTimeoutMs: 30000, printTimeoutMs: 120000, startupTimeoutMs: 30000, maxOutputChars: 24000 })
  assert.deepEqual([...tools.keys()].sort(), ['deepweb_browser', 'deepweb_markdown_pdf', 'deepweb_native', 'deepweb_print', 'deepweb_visual_diff'])
  assert.deepEqual(skills.map(skill => skill.name).sort(), [
    'deepweb-browser',
    'deepweb-native',
    'deepweb-photopea',
    'deepweb-playwright-testing',
    'deepweb-print-publishing',
    'deepweb-profile-sessions',
    'deepweb-report-builder',
    'deepweb-spatial-apps',
    'deepweb-structured-data',
    'deepweb-visual-qa',
    'deepweb-web-debug',
    'deepweb-web-research',
  ])
  for (const skill of skills) {
    assert.equal(skill.provider, '@deepseek-ai/dsh-deepweb')
    assert.equal(skill.source, 'runtime')
    assert.ok(skill.content.length > 100)
  }

  const signal = new AbortController().signal
  const exec = { signal, agent: { id: 'test-agent', session: { header: { cwd } } } }
  const browser = tools.get('deepweb_browser')
  const print = tools.get('deepweb_print')

  let result = await browser.execute({ action: 'open', html: '<h1>Tool surface</h1>' }, exec)
  assert.equal(result.ok, true)
  assert.equal(hasUndefined(result), false)

  await assert.rejects(browser.execute({ action: 'observe', options: { includeSnapshots: true } }, exec), /not supported/)
  result = await browser.execute({ action: 'close' }, exec)
  assert.equal(result.ok, true)

  result = await print.execute({ html: '<h1>Print tool</h1>', format: 'pdf', path: 'out.pdf', options: { paperFormat: 'A4', mediaType: 'screen' } }, exec)
  assert.equal(result.ok, true)
  assert.equal(hasUndefined(result), false)
  assert.equal((await readFile(path.join(cwd, 'out.pdf'))).subarray(0, 5).toString(), '%PDF-')

  const pendingOpen = browser.execute({ action: 'open', html: '<h1>Dispose during startup</h1>' }, exec)
  await disposers[0]()
  await pendingOpen
  const statusAfterDispose = await browser.execute({ action: 'status' }, exec)
  assert.equal(statusAfterDispose.active, false)
})
