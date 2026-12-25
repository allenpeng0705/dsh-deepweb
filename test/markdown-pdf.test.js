import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'
import { markdownToHtml } from '../lib/markdown.js'

const MARKDOWN = `# Review report

A short review with a **table**, code, and a list.

| Item | Status |
| --- | --- |
| DeepWeb | Ready |
| Tests | Passing |

- First item
- Second item

\`\`\`js
const status = 'ready'
console.log(status)
\`\`\`

> This is a review note.

[Example](https://example.com)`

test('markdown renderer disables raw HTML and renders tables, code, and links', () => {
  const html = markdownToHtml('# Title\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n```js\nconst x = 1\n```\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1))', { title: 'Review' })
  assert.match(html, /^<!doctype html>/u)
  assert.match(html, /<title>Review<\/title>/u)
  assert.match(html, /<table>/u)
  assert.match(html, /<pre>/u)
  assert.doesNotMatch(html, /<script>/u)
  assert.match(html, /&lt;script&gt;/u)
  assert.doesNotMatch(html, /href="javascript:/u)
})

test('deepweb_markdown_pdf renders Markdown into a workspace PDF', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-markdown-pdf-test-'))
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
  const tool = tools.get('deepweb_markdown_pdf')
  const exec = { signal: new AbortController().signal, agent: { id: 'markdown-agent', session: { header: { cwd } } } }
  const result = await tool.execute({
    markdown: MARKDOWN,
    title: 'Review report',
    path: 'review.pdf',
    options: { paperFormat: 'A4', mediaType: 'screen' },
  }, exec)
  assert.equal(result.ok, true)
  assert.equal(result.outputPath, path.join(cwd, 'review.pdf'))
  assert.ok(result.bytes > 1000)
  assert.equal((await readFile(path.join(cwd, 'review.pdf'))).subarray(0, 5).toString(), '%PDF-')
})
