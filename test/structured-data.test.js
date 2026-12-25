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

const HTML = `<!doctype html><title>Structured data</title>
<table>
  <thead><tr><th>Name</th><th>Price</th></tr></thead>
  <tbody>
    <tr><td>Alpha</td><td>10</td></tr>
    <tr><td>Beta</td><td>20</td></tr>
  </tbody>
</table>`

test('Playwright can extract a table into structured rows with assertions', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'deepweb-structured-data-test-'))
  const session = new BridgeBrowserSession({
    id: 'structured',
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
  let result = await session.execute('open', { html: HTML })
  assert.equal(result.ok, true)
  result = await session.execute('playwright', {
    options: {
      code: `
        const rows = await page.locator('table tbody tr').evaluateAll(rows =>
          rows.map(row => [...row.querySelectorAll('td')].map(cell => cell.innerText.trim()))
        )
        assert.equal(rows.length, 2)
        assert.deepEqual(rows[0], ['Alpha', '10'])
        return rows
      `,
    },
  })
  assert.equal(result.ok, true)
  assert.deepEqual(result.value, [['Alpha', '10'], ['Beta', '20']])
})
