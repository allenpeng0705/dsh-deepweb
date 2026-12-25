import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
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

test('browser navigation supports back, forward, and reload with fresh SDL', async t => {
  const pages = {
    '/a': '<!doctype html><title>Page A</title><h1>Page A</h1><a href="/b">Go to B</a>',
    '/b': '<!doctype html><title>Page B</title><h1>Page B</h1><a href="/a">Go to A</a>',
  }
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(pages[request.url] ?? pages['/a'])
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}`
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-navigation-test-'))
  const session = new BridgeBrowserSession({
    id: 'navigation',
    agentKey: 'test-agent',
    cwd,
    config: CONFIG,
    launchOptions: { viewport: CONFIG.defaultViewport, headless: true, allowPrivateNetwork: true },
  })
  t.after(async () => {
    await session.stop()
    await rm(cwd, { recursive: true, force: true })
  })
  await session.start()

  let result = await session.execute('open', { url: `${base}/a`, options: { allowPrivateNetwork: true } })
  assert.equal(result.ok, true)
  assert.match(result.sketch, /Page A/u)
  result = await session.execute('find', { query: 'Go to B', kind: 'LINK' })
  result = await session.execute('click', { handle: result.matches[0].handle, revision: result.revision })
  assert.equal(result.ok, true)
  assert.equal(result.url, `${base}/b`)

  result = await session.execute('back', {})
  assert.equal(result.ok, true)
  assert.equal(result.url, `${base}/a`)
  assert.equal(result.title, 'Page A')
  assert.match(result.sketch, /Page A/u)

  result = await session.execute('forward', {})
  assert.equal(result.ok, true)
  assert.equal(result.url, `${base}/b`)
  assert.equal(result.title, 'Page B')

  result = await session.execute('reload', {})
  assert.equal(result.ok, true)
  assert.equal(result.url, `${base}/b`)
  assert.equal(result.title, 'Page B')
  assert.match(result.sketch, /Page B/u)
})
