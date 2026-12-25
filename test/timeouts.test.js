import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BridgeBrowserSession } from '../lib/browser.js'

const CONFIG = {
  defaultViewport: { width: 900, height: 600 },
  allowPrivateNetwork: false,
  allowOutsideWorkspace: false,
  maxSessionsPerAgent: 2,
  actionTimeoutMs: 30000,
  scriptTimeoutMs: 120000,
  printTimeoutMs: 120000,
  startupTimeoutMs: 30000,
  maxOutputChars: 24000,
  registerSkill: true,
}

test('timed-out eval and Playwright scripts block overlap then recover when settled', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-timeout-test-'))
  const session = new BridgeBrowserSession({
    id: 'timeouts',
    agentKey: 'test-agent',
    cwd,
    config: CONFIG,
    launchOptions: { viewport: CONFIG.defaultViewport, headless: true, allowPrivateNetwork: false },
  })
  t.after(async () => {
    await session.stop()
    await rm(cwd, { recursive: true, force: true })
  })
  await session.start()
  let result = await session.execute('open', { html: '<title>Timeout test</title><h1>Timeout</h1>' })
  assert.equal(result.ok, true)

  result = await session.execute('eval', {
    options: {
      expression: "new Promise(resolve => setTimeout(() => { window.__lateEval = 1; resolve('late') }, 200))",
      timeoutMs: 50,
    },
  })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'eval-timeout')
  result = await session.execute('eval', { options: { expression: 'window.__lateEval' } })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'script-in-flight')
  await new Promise(resolve => setTimeout(resolve, 350))
  result = await session.execute('eval', { options: { expression: 'window.__lateEval' } })
  assert.equal(result.ok, true)
  assert.equal(result.value, 1)

  result = await session.execute('playwright', {
    options: {
      code: "await new Promise(resolve => setTimeout(resolve, 200)); await page.evaluate(() => { window.__latePlaywright = 2 }); return 'late'",
      timeoutMs: 50,
    },
  })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'playwright-timeout')
  result = await session.execute('eval', { options: { expression: 'window.__latePlaywright' } })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'script-in-flight')
  await new Promise(resolve => setTimeout(resolve, 350))
  result = await session.execute('eval', { options: { expression: 'window.__latePlaywright' } })
  assert.equal(result.ok, true)
  assert.equal(result.value, 2)
})
