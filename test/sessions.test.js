import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

test('session manager isolates sessions and enforces the per-agent limit', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-session-test-'))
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
  apply(ctx, {
    defaultViewport: { width: 900, height: 600 },
    maxSessionsPerAgent: 2,
    actionTimeoutMs: 30000,
    printTimeoutMs: 120000,
    startupTimeoutMs: 30000,
    maxOutputChars: 24000,
  })
  const browser = tools.get('deepweb_browser')
  const exec = { signal: new AbortController().signal, agent: { id: 'session-agent', session: { header: { cwd } } } }

  let result = await browser.execute({ action: 'open', sessionId: 'one', html: '<title>One</title><h1>One</h1>' }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'open', sessionId: 'two', html: '<title>Two</title><h1>Two</h1>' }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'eval', sessionId: 'one', options: { expression: 'document.title' } }, exec)
  assert.equal(result.value, 'One')
  result = await browser.execute({ action: 'eval', sessionId: 'two', options: { expression: 'document.title' } }, exec)
  assert.equal(result.value, 'Two')

  result = await browser.execute({ action: 'open', sessionId: 'three', html: '<title>Three</title><h1>Three</h1>' }, exec)
  assert.equal(result.ok, false)
  assert.match(result.text, /already has 2 active DeepWeb session/u)

  result = await browser.execute({ action: 'close', sessionId: 'one' }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'open', sessionId: 'three', html: '<title>Three</title><h1>Three</h1>' }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'eval', sessionId: 'three', options: { expression: 'document.title' } }, exec)
  assert.equal(result.value, 'Three')
  result = await browser.execute({ action: 'close', sessionId: 'two' }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'close', sessionId: 'three' }, exec)
  assert.equal(result.ok, true)
})
