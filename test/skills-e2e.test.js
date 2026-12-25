import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

const DEBUG_PAGE = `<!doctype html><title>DeepWeb Debug Page</title><h1>Debug page</h1>
<script>
console.error('console-boom')
console.warn('console-warn')
Promise.reject(new Error('rejection-boom'))
setTimeout(() => { throw new Error('pageerror-boom') }, 100)
fetch('/missing').catch(() => {})
</script>`

const PROFILE_PAGE = `<!doctype html><title>DeepWeb Profile Test</title><h1 id="state">...</h1>
<script>
document.getElementById('state').textContent = document.cookie.includes('deepweb_session=abc') ? 'Logged in' : 'Logged out'
</script>`

async function makeHarness(t) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-skill-e2e-'))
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
  apply(ctx, { defaultViewport: { width: 1000, height: 700 }, actionTimeoutMs: 30000, printTimeoutMs: 120000, startupTimeoutMs: 30000, maxOutputChars: 24000 })
  return {
    cwd,
    browser: tools.get('deepweb_browser'),
    exec: { signal: new AbortController().signal, agent: { id: 'skill-e2e-agent', session: { header: { cwd } } } },
  }
}

test('web-debug skill workflow captures console, page errors, and failed responses', async t => {
  const server = http.createServer((request, response) => {
    if (request.url === '/missing') {
      response.writeHead(404, { 'content-type': 'text/plain' })
      response.end('missing')
      return
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(DEBUG_PAGE)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}/`
  const { browser, exec, cwd } = await makeHarness(t)

  let result = await browser.execute({ action: 'open', url: base, options: { allowPrivateNetwork: true } }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({
    action: 'playwright',
    options: { code: `
      await page.addInitScript(() => {
        window.__deepwebDebug = { console: [], errors: [], requests: [] }
        const originalError = console.error.bind(console)
        console.error = (...args) => {
          window.__deepwebDebug.console.push({ type: 'error', text: args.map(String).join(' ') })
          originalError(...args)
        }
        const originalWarn = console.warn.bind(console)
        console.warn = (...args) => {
          window.__deepwebDebug.console.push({ type: 'warning', text: args.map(String).join(' ') })
          originalWarn(...args)
        }
        window.addEventListener('error', event => {
          window.__deepwebDebug.errors.push({ type: 'error', message: event.message })
        }, true)
        window.addEventListener('unhandledrejection', event => {
          window.__deepwebDebug.errors.push({ type: 'unhandledrejection', message: String(event.reason?.message ?? event.reason) })
        })
        const originalFetch = window.fetch.bind(window)
        window.fetch = async (...args) => {
          try {
            const response = await originalFetch(...args)
            if (!response.ok) window.__deepwebDebug.requests.push({ type: 'http', url: String(args[0]), status: response.status })
            return response
          } catch (error) {
            window.__deepwebDebug.requests.push({ type: 'fetch', url: String(args[0]), error: String(error) })
            throw error
          }
        }
      })
      await page.reload({ waitUntil: 'load' })
      await page.waitForTimeout(500)
      return { title: await page.title(), ...await page.evaluate(() => window.__deepwebDebug) }
    ` },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.value.title, 'DeepWeb Debug Page')
  const logText = result.value.console.map(entry => entry.text).join('\n')
  assert.match(logText, /console-boom/u)
  assert.match(logText, /console-warn/u)
  assert.match(result.value.errors.map(entry => entry.message).join('\n'), /pageerror-boom/u)
  assert.match(result.value.errors.map(entry => entry.message).join('\n'), /rejection-boom/u)
  assert.ok(result.value.requests.some(entry => entry.status === 404 && entry.url === '/missing'))

  result = await browser.execute({ action: 'screenshot', path: 'debug.png' }, exec)
  assert.equal(result.ok, true)
  assert.equal((await readFile(path.join(cwd, 'debug.png'))).subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  result = await browser.execute({ action: 'observe', options: { includeSnapshot: true } }, exec)
  assert.equal(result.ok, true)
  assert.match(result.text, /Debug page/u)
  result = await browser.execute({ action: 'close' }, exec)
  assert.equal(result.ok, true)
})

test('profile-sessions skill workflow persists one account and isolates another', async t => {
  const server = http.createServer((request, response) => {
    const headers = { 'content-type': 'text/html; charset=utf-8' }
    if (request.url.startsWith('/login')) headers['set-cookie'] = 'deepweb_session=abc; Path=/; Max-Age=3600'
    response.writeHead(200, headers)
    response.end(PROFILE_PAGE)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}/`
  const { browser, exec } = await makeHarness(t)

  const readState = async sessionId => {
    const result = await browser.execute({ action: 'eval', sessionId, options: { expression: "document.querySelector('#state').textContent" } }, exec)
    assert.equal(result.ok, true)
    return result.value
  }
  let result = await browser.execute({
    action: 'open',
    sessionId: 'profile-a-1',
    url: `${base}login`,
    options: { allowPrivateNetwork: true, profileDir: '.deepweb/profiles/account-a' },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal(await readState('profile-a-1'), 'Logged in')
  result = await browser.execute({ action: 'close', sessionId: 'profile-a-1' }, exec)
  assert.equal(result.ok, true)

  result = await browser.execute({
    action: 'open',
    sessionId: 'profile-a-2',
    url: base,
    options: { allowPrivateNetwork: true, profileDir: '.deepweb/profiles/account-a' },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal(await readState('profile-a-2'), 'Logged in')
  result = await browser.execute({ action: 'close', sessionId: 'profile-a-2' }, exec)
  assert.equal(result.ok, true)

  result = await browser.execute({
    action: 'open',
    sessionId: 'profile-b-1',
    url: base,
    options: { allowPrivateNetwork: true, profileDir: '.deepweb/profiles/account-b' },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal(await readState('profile-b-1'), 'Logged out')
  result = await browser.execute({ action: 'close', sessionId: 'profile-b-1' }, exec)
  assert.equal(result.ok, true)
})
