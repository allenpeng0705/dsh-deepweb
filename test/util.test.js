import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { searchSceneNodes } from '../lib/browser.js'
import { cleanJson, normalizeNavigableUrl, normalizeUrl, resolveWorkspacePath, sanitizeSessionId, truncateText } from '../lib/util.js'

test('normalizeUrl and session ids reject unsafe shapes', () => {
  assert.equal(normalizeUrl('example.com'), 'https://example.com')
  assert.equal(normalizeUrl('https://example.com/a'), 'https://example.com/a')
  assert.equal(normalizeNavigableUrl('example.com'), 'https://example.com')
  assert.throws(() => normalizeNavigableUrl('file:///tmp/page.html'), /http or https/)
  assert.throws(() => normalizeNavigableUrl('https://user:pass@example.com/'), /credentials/)
  assert.equal(sanitizeSessionId(undefined), 'default')
  assert.throws(() => sanitizeSessionId('../bad'))
  assert.match(truncateText('abcdefghij', 6), /truncated/)
})

test('cleanJson removes undefined and non-finite values from tool output', () => {
  assert.deepEqual(cleanJson({ ok: true, missing: undefined, nested: [undefined, { keep: 1, drop: undefined }], nan: Number.NaN }), {
    ok: true,
    nested: [null, { keep: 1 }],
    nan: null,
  })
})

test('searchSceneNodes ranks headings and filters by kind', () => {
  const nodes = [
    { handle: '@e1', kind: 'LINK', name: 'Pricing', text: 'Pricing', cssRect: { x: 0, y: 100, w: 10, h: 10 }, visibility: 'visible' },
    { handle: '@e2', kind: 'HEADING', name: 'Pricing', text: 'Pricing', cssRect: { x: 0, y: 0, w: 10, h: 10 }, visibility: 'visible' },
    { handle: '@e3', kind: 'BUTTON', name: 'Buy', text: 'Buy', cssRect: { x: 0, y: 0, w: 10, h: 10 }, visibility: 'offscreen-below' },
  ]
  const result = searchSceneNodes(nodes, { query: 'pricing' })
  assert.equal(result.totalMatches, 2)
  assert.equal(result.matches[0].handle, '@e2')
  assert.equal(searchSceneNodes(nodes, { query: 'buy', kind: 'BUTTON' }).totalMatches, 1)
  assert.equal(searchSceneNodes(nodes, { query: 'nothing' }).totalMatches, 0)
})

test('workspace path resolution blocks symlink escapes', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-path-test-'))
  const outside = await mkdtemp(path.join(tmpdir(), 'deepweb-outside-test-'))
  t.after(async () => {
    await rm(cwd, { recursive: true, force: true })
    await rm(outside, { recursive: true, force: true })
  })
  await writeFile(path.join(outside, 'secret.txt'), 'nope')
  await symlink(outside, path.join(cwd, 'link'))
  await assert.rejects(resolveWorkspacePath('link/secret.txt', cwd, { mustExist: true }), /symlink|workspace/)
  await symlink(path.join(outside, 'secret.txt'), path.join(cwd, 'out.txt'))
  await assert.rejects(resolveWorkspacePath('out.txt', cwd, { ensureParent: true }), /symlink/)
  assert.equal(await resolveWorkspacePath('ok.txt', cwd, { ensureParent: true }), path.join(cwd, 'ok.txt'))
})
