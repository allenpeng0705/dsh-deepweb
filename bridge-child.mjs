import * as DeepWeb from '@oasiswww/browser'
import { startPlaywrightCdpServer } from '@oasiswww/playwright'
import { createDeepWebRequestPolicy } from './lib/request-policy.js'

let session
let server
let closing = false

async function cleanup() {
  if (closing) return
  closing = true
  try { await server?.close() } catch {}
  try { await session?.close() } catch {}
}

async function shutdown() {
  await cleanup()
  process.exit(0)
}

try {
  const raw = process.env.DEEPWEB_BRIDGE_OPTIONS
  if (!raw) throw new Error('DEEPWEB_BRIDGE_OPTIONS is required')
  const options = JSON.parse(raw)
  const requestPolicy = createDeepWebRequestPolicy({
    allowPrivateNetwork: options.allowPrivateNetwork === true,
    blockedHostnames: options.blockedHostnames,
  })
  delete options.blockedHostnames
  session = await DeepWeb.launch({ ...options, requestPolicy })
  if (!session.browser) throw new Error('DeepWeb SDK session does not expose its runtime browser for the Playwright bridge')
  server = await startPlaywrightCdpServer({ browser: session.browser, port: 0 })
  const info = server.getInfo()
  process.stdout.write(JSON.stringify({ ready: true, wsEndpoint: info.browserWsUrl, httpBaseUrl: info.httpBaseUrl }) + '\n')
  process.stdin.resume()
  process.stdin.on('end', shutdown)
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
} catch (error) {
  process.stderr.write(`${error?.stack ?? error}\n`)
  await cleanup()
  process.exit(1)
}
