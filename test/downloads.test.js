import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

test('downloads action copies captured downloads into the workspace downloadsDir', async t => {
  const server = http.createServer((request, response) => {
    if (request.url === '/download') {
      response.writeHead(200, {
        'content-type': 'text/plain',
        'content-disposition': 'attachment; filename="sample.txt"',
      })
      response.end('download-content')
      return
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end('<title>Download test</title><h1>Download</h1><a href="/download" download="sample.txt">Download sample</a>')
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}/`

  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-download-test-'))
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
  const exec = { signal: new AbortController().signal, agent: { id: 'download-agent', session: { header: { cwd } } } }

  let result = await browser.execute({ action: 'open', url: base, options: { allowPrivateNetwork: true, downloadsDir: 'downloads' } }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'find', query: 'Download sample', kind: 'LINK' }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'click', handle: result.matches[0].handle, revision: result.revision }, exec)
  assert.equal(result.ok, true)
  result = await browser.execute({ action: 'downloads' }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.downloads.length, 1)
  assert.equal(result.downloads[0].filename, 'sample.txt')
  assert.equal(result.downloads[0].path, path.join(cwd, 'downloads', 'sample.txt'))
  assert.equal(result.downloads[0].bytes, 16)
  assert.equal(await readFile(path.join(cwd, 'downloads', 'sample.txt'), 'utf8'), 'download-content')
  result = await browser.execute({ action: 'close' }, exec)
  assert.equal(result.ok, true)
})
