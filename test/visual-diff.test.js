import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

const HTML = `<!doctype html><title>Visual QA</title>
<style>
  body { margin: 20px; font: 18px system-ui; }
  #box { width: 160px; height: 100px; background: #1a2b4c; }
</style>
<h1>Visual QA</h1>
<div id="box"></div>
<button onclick="document.querySelector('#box').style.background='#e85d04'">Change color</button>`

test('visual diff detects a changed region and supports identical and dimension-mismatch cases', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-visual-diff-test-'))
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
  apply(ctx, { defaultViewport: { width: 900, height: 600 }, actionTimeoutMs: 30000, printTimeoutMs: 120000, startupTimeoutMs: 30000, maxOutputChars: 24000 })
  const browser = tools.get('deepweb_browser')
  const visual = tools.get('deepweb_visual_diff')
  const exec = { signal: new AbortController().signal, agent: { id: 'visual-agent', session: { header: { cwd } } } }

  let result = await browser.execute({ action: 'open', html: HTML }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'screenshot', path: 'before.png' }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'find', query: 'Change color', kind: 'BUTTON' }, exec)
  result = await browser.execute({ action: 'click', handle: result.matches[0].handle, revision: result.revision }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'screenshot', path: 'after.png' }, exec)
  assert.equal(result.ok, true)

  result = await visual.execute({ baseline: 'before.png', current: 'after.png', diff: 'diff.png' }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.identical, false)
  assert.ok(result.changedPixels > 0)
  assert.ok(result.percent > 0)
  assert.deepEqual(Object.keys(result.bounds).sort(), ['h', 'w', 'x', 'y'])
  assert.equal(result.diffPath, path.join(cwd, 'diff.png'))
  assert.equal((await readFile(path.join(cwd, 'diff.png'))).subarray(0, 8).toString('hex'), '89504e470d0a1a0a')

  result = await visual.execute({ baseline: 'before.png', current: 'before.png' }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.identical, true)
  assert.equal(result.changedPixels, 0)
  assert.equal(result.bounds, null)

  result = await browser.execute({ action: 'playwright', options: { code: 'await page.setViewportSize({ width: 600, height: 400 }); return "resized"' } }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'screenshot', path: 'small.png' }, exec)
  assert.equal(result.ok, true)
  result = await visual.execute({ baseline: 'before.png', current: 'small.png' }, exec)
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'dimensions-mismatch')
  assert.deepEqual(result.baseline, { width: 900, height: 600 })
  assert.deepEqual(result.current, { width: 600, height: 400 })
  result = await browser.execute({ action: 'close' }, exec)
  assert.equal(result.ok, true)
})
