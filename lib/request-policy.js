/**
 * Request policy shared by the SDK-launched Playwright bridge and the
 * one-shot native print worker. DeepWeb itself denies private-network egress by
 * default; this adds credential-in-URL and configured-hostname refusals before
 * any bytes are sent.
 */
export function createDeepWebRequestPolicy({ allowPrivateNetwork = false, blockedHostnames = [] } = {}) {
  const blocked = (Array.isArray(blockedHostnames) ? blockedHostnames : [])
    .map(value => String(value).trim().toLowerCase())
    .filter(Boolean)

  return (request) => {
    try {
      const url = new URL(request.url)
      if (url.protocol === 'about:' || url.protocol === 'data:' || url.protocol === 'blob:') return 'allow'
      if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) {
        return { action: 'deny', reason: `blocked protocol: ${url.protocol}` }
      }
      if (url.username || url.password) {
        return { action: 'deny', reason: 'credentials in browser URLs are not allowed' }
      }
      const host = url.hostname.toLowerCase().replace(/\.$/u, '')
      const hit = blocked.find(entry => host === entry || host.endsWith(`.${entry}`))
      if (hit !== undefined) return { action: 'deny', reason: `hostname blocked by policy: ${host}` }
      return 'allow'
    } catch {
      return { action: 'deny', reason: 'invalid browser request URL' }
    }
  }
}
