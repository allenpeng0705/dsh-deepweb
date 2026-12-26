import * as Oasis from '@oasiswww/browser'
import { createDeepWebRequestPolicy } from './lib/request-policy.js'

const MAX_EVENTS = 500
const MAX_EVENT_BYTES = 1024 * 1024
const SENSITIVE_HEADER_RE = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token)$/iu
const SENSITIVE_QUERY_RE = /(access[_-]?token|auth|authorization|code|key|password|passwd|secret|session|token)$/iu
const SENSITIVE_TEXT_RE = /\b(authorization|password|passwd|secret|token|api[_-]?key)\b\s*[:=]\s*([^\s,;]+)|\bBearer\s+[A-Za-z0-9._~+/=-]+/giu

let session = null
let started = false
let closing = false
let dialogPolicy = { accept: false }
let eventSeq = 1
let eventBytes = 0
let droppedEvents = 0
let baselineRequestPolicy = null
let networkRules = []
let nextNetworkRuleId = 1
const watchers = new Map()
let nextWatchId = 1
const events = []

function now() {
  return Date.now()
}

function truncate(value, limit = 2000) {
  const text = String(value ?? '')
  return text.length > limit ? `${text.slice(0, limit)}…[truncated]` : text
}

function redactText(value) {
  return truncate(String(value ?? '').replace(SENSITIVE_TEXT_RE, match => {
    if (/^Bearer\s/iu.test(match)) return 'Bearer [redacted]'
    const index = match.search(/[:=]/u)
    return index === -1 ? '[redacted]' : `${match.slice(0, index + 1)}[redacted]`
  }), 2000)
}

function redactHeaders(headers) {
  if (!headers || typeof headers !== 'object') return undefined
  const result = {}
  for (const [name, value] of Object.entries(headers)) {
    result[name] = SENSITIVE_HEADER_RE.test(name) ? '[redacted]' : truncate(value, 500)
  }
  return result
}

function redactUrl(value) {
  try {
    const url = new URL(String(value))
    for (const name of [...url.searchParams.keys()]) {
      if (SENSITIVE_QUERY_RE.test(name)) url.searchParams.set(name, '[redacted]')
    }
    return url.toString()
  } catch {
    return truncate(value, 2000)
  }
}

function requestMatches(rule, request) {
  const match = rule.match ?? {}
  if (match.url !== undefined && request.url !== match.url) return false
  if (match.urlIncludes !== undefined && !request.url.includes(match.urlIncludes)) return false
  if (match.method !== undefined && String(request.method).toUpperCase() !== String(match.method).toUpperCase()) return false
  if (match.resourceType !== undefined && request.resourceType !== match.resourceType) return false
  if (match.frameUrlIncludes !== undefined && !(request.frameUrl ?? '').includes(match.frameUrlIncludes)) return false
  return true
}

function composedRequestPolicy(request) {
  const baseline = baselineRequestPolicy ? baselineRequestPolicy(request) : 'allow'
  if (baseline !== 'allow' && baseline?.action !== 'allow') return baseline
  const rule = networkRules.find(candidate => requestMatches(candidate, request))
  if (!rule) return baseline
  if (rule.action === 'deny') return { action: 'deny', reason: rule.reason ?? 'blocked by SDK network rule' }
  if (rule.action === 'fulfill') {
    return {
      action: 'fulfill',
      status: rule.status ?? 200,
      ...(rule.headers === undefined ? {} : { headers: rule.headers }),
      ...(rule.body === undefined ? {} : { body: rule.body }),
    }
  }
  if (rule.action === 'headers') return { action: 'allow', headers: rule.headers ?? {} }
  return baseline
}

function summarizeDiff(diff) {
  if (!diff || typeof diff !== 'object') return undefined
  return {
    addedCount: diff.addedCount,
    removedCount: diff.removedCount,
    changedCount: diff.changedCount,
    scrollChanged: diff.scrollChanged,
    focusChanged: diff.focusChanged,
    baselineMissing: diff.baselineMissing,
    text: typeof diff.text === 'string' ? truncate(diff.text, 4000) : undefined,
  }
}

function pushEvent(type, payload = {}) {
  if (closing) return
  const event = {
    seq: eventSeq++,
    type,
    timestamp: now(),
    ...payload,
  }
  let serialized
  try {
    serialized = JSON.stringify(event)
  } catch {
    serialized = JSON.stringify({ ...event, payload: '[unserializable]' })
  }
  let size = Buffer.byteLength(serialized, 'utf8')
  if (size > 64 * 1024) {
    event.text = truncate(event.text, 2000)
    event.message = truncate(event.message, 2000)
    serialized = JSON.stringify(event)
    size = Buffer.byteLength(serialized, 'utf8')
  }
  events.push(event)
  eventBytes += size
  while (events.length > MAX_EVENTS || (eventBytes > MAX_EVENT_BYTES && events.length > 1)) {
    const removed = events.shift()
    eventBytes -= Buffer.byteLength(JSON.stringify(removed), 'utf8')
    droppedEvents += 1
  }
}

function installEventListeners() {
  session.on('console', event => {
    pushEvent('console', {
      level: event.type,
      text: redactText(event.text),
      url: redactUrl(event.url),
      argCount: Array.isArray(event.args) ? event.args.length : 0,
    })
  })
  session.on('pageerror', event => {
    pushEvent('pageerror', {
      name: event.name,
      message: redactText(event.message),
      filename: redactUrl(event.filename),
      lineno: event.lineno,
      colno: event.colno,
      url: redactUrl(event.url),
    })
  })
  session.on('request', event => {
    pushEvent('request', {
      requestId: event.requestId,
      url: redactUrl(event.url),
      method: event.method,
      resourceType: event.resourceType,
      headers: redactHeaders(event.headers),
    })
  })
  session.on('response', event => {
    pushEvent('response', {
      requestId: event.requestId,
      url: redactUrl(event.url),
      method: event.method,
      resourceType: event.resourceType,
      status: event.status,
      statusText: event.statusText,
      headers: redactHeaders(event.headers),
    })
  })
  session.on('requestfailed', event => {
    pushEvent('requestfailed', {
      requestId: event.requestId,
      url: redactUrl(event.url),
      method: event.method,
      resourceType: event.resourceType,
      errorText: redactText(event.errorText),
    })
  })
  session.on('download', event => {
    pushEvent('download', {
      id: event.id,
      url: redactUrl(event.url),
      suggestedFilename: event.suggestedFilename,
      savedPath: event.savedPath,
      mimeType: event.mimeType,
      byteLength: event.byteLength,
    })
  })
  session.on('dialog', event => {
    const decision = dialogPolicy.accept ? 'accept' : 'dismiss'
    pushEvent('dialog', {
      dialogType: event.type,
      message: redactText(event.message),
      defaultValue: event.defaultValue,
      url: redactUrl(event.url),
      decision,
    })
  })
  session.on('navigate', event => {
    pushEvent('navigate', { url: redactUrl(event.url) })
  })
  session.on('load', event => {
    pushEvent('load', { url: redactUrl(event.url), title: event.title })
  })
  session.on('ready', event => {
    pushEvent('ready', {
      url: redactUrl(event.url),
      title: event.title,
      revision: event.revision,
      pageGeneration: event.pageGeneration,
    })
  })
  session.on('changed', event => {
    pushEvent('changed', {
      url: redactUrl(event.url),
      title: event.title,
      revision: event.revision,
      pageGeneration: event.pageGeneration,
      diff: summarizeDiff(event.diff),
    })
  })
}

function normalizeObservation(result, fallback = {}) {
  if (!result || typeof result !== 'object') return result
  const revision = result.revision ?? result.provenance?.revisionToken ?? result.snapshot?.provenance?.revisionToken ?? fallback.revision
  const url = result.url ?? result.snapshot?.url ?? fallback.url
  const title = result.title ?? result.snapshot?.title ?? fallback.title
  return {
    ...result,
    ...(revision === undefined ? {} : { revision }),
    ...(url === undefined ? {} : { url }),
    ...(title === undefined ? {} : { title }),
  }
}

function normalizeHandleResult(result) {
  if (!result || typeof result !== 'object') return result
  const revision = result.revision ?? result.provenance?.revisionToken
  return revision === undefined || result.revision !== undefined ? result : { ...result, revision }
}

function pngDimensions(buffer) {
  if (!buffer || buffer.length < 24) return undefined
  const signature = buffer.subarray(0, 8).toString('hex')
  if (signature !== '89504e470d0a1a0a') return undefined
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

function unsupportedServeOnly(method) {
  return new Error(
    `${method} requires the serve backend. This session uses the SDK backend. ` +
    `Launch a new session with options.backend="serve" for pen strokes, coordinate clicks, grid captures, or runtime download-path changes.`,
  )
}

async function captureViewportImage(params = {}) {
  const { grid, ...options } = params
  if (grid !== undefined) throw unsupportedServeOnly('Oasis.captureViewportImage with grid')
  const data = await session.renderPng(options)
  const buffer = Buffer.from(data)
  const dimensions = pngDimensions(buffer)
  return {
    data: buffer.toString('base64'),
    byteLength: buffer.byteLength,
    ...(dimensions ?? {}),
    ...(options.rect ? { rect: options.rect } : {}),
    ...(options.handle ? { handle: options.handle } : {}),
  }
}

async function scrollToHandle(params = {}) {
  const { handle, revision, align = 'center', ...rest } = params
  if (typeof handle !== 'string' || handle.length === 0) throw new Error('Oasis.scrollToHandle requires params.handle')
  const resolved = session.resolveSceneHandle(handle, revision)
  if (!resolved?.ok) return resolved
  const observation = await session.observeSpatialScene({ mode: 'viewport' })
  const viewportHeight = observation?.snapshot?.viewport?.height ?? 800
  const rect = resolved.cssRect
  let target
  if (align === 'start' || align === 'top') target = rect.y
  else if (align === 'end' || align === 'bottom') target = rect.y + rect.h - viewportHeight
  else if (align === 'nearest') {
    const current = observation?.snapshot?.scroll?.y ?? 0
    if (rect.y < current) target = rect.y
    else if (rect.y + rect.h > current + viewportHeight) target = rect.y + rect.h - viewportHeight
    else target = current
  } else target = rect.y + rect.h / 2 - viewportHeight / 2
  const result = await session.scroll({ ...rest, y: Math.max(0, target) })
  return { ...result, handle, align }
}

async function callNative(method, params = {}) {
  const name = method.startsWith('Oasis.') ? method.slice('Oasis.'.length) : method
  if (name === 'observeSpatialScene') return normalizeObservation(await session.observeSpatialScene(params), { url: session.url, title: session.title })
  if (name === 'diffSpatialScene') return session.diffSpatialScene(params)
  if (name === 'findInScene') return session.findInScene(params)
  if (name === 'resolveSceneHandle') return normalizeHandleResult(session.resolveSceneHandle(params.handle, params.revision))
  if (name === 'clickHandle') {
    const includeDiff = params.includeDiff === true
    const baseline = includeDiff ? await session.observeSpatialScene({ mode: 'viewport' }) : null
    const { includeDiff: _includeDiff, ...clickParams } = params
    const result = await session.clickHandle(clickParams)
    if (includeDiff && result?.ok && baseline) {
      const baselineRevision = baseline.provenance?.revisionToken
      if (baselineRevision) {
        const diff = await session.diffSpatialScene({ sinceRevision: baselineRevision, mode: 'viewport' })
        return { ...result, diff }
      }
    }
    return result
  }
  if (name === 'typeIntoHandle') return session.typeIntoHandle(params)
  if (name === 'fillForm') return session.fillForm(params)
  if (name === 'pressKey') return session.pressKey(params)
  if (name === 'scroll') return session.scroll(params)
  if (name === 'setInputFiles') return session.setInputFiles(params)
  if (name === 'listDownloads') return session.listDownloads(params)
  if (name === 'hoverHandle') return session.hover(params)
  if (name === 'selectOption') return session.selectOption(params)
  if (name === 'drag') return session.drag(params)
  if (name === 'captureViewportImage') return captureViewportImage(params)
  if (name === 'scrollToHandle') return scrollToHandle(params)
  if (name === 'back') return session.back()
  if (name === 'forward') return session.forward()
  if (name === 'reload') return session.reload()
  if (name === 'clickPoint' || name === 'stroke' || name === 'strokeBatch' || name === 'setDownloadBehavior') {
    throw unsupportedServeOnly(`Oasis.${name}`)
  }
  throw new Error(`The SDK backend does not support native method "Oasis.${name}". Use options.backend="serve" for the full 22-method native CDP surface.`)
}

function getEvents(params = {}) {
  const sinceSeq = Number.isInteger(params.sinceSeq) ? Math.max(0, params.sinceSeq) : 0
  const limit = Number.isInteger(params.limit) ? Math.max(1, Math.min(500, params.limit)) : 100
  const types = Array.isArray(params.types) ? new Set(params.types) : null
  const oldestSeq = events[0]?.seq ?? eventSeq
  const dropped = sinceSeq > 0 && sinceSeq < oldestSeq - 1
  let selected = events.filter(event => event.seq > sinceSeq && (!types || types.has(event.type)))
  selected = selected.slice(0, limit)
  const lastSeq = selected.length > 0 ? selected[selected.length - 1].seq : sinceSeq
  if (params.clear === true) {
    events.length = 0
    eventBytes = 0
    droppedEvents = 0
  }
  return {
    events: selected,
    cursor: lastSeq,
    nextSeq: eventSeq,
    oldestSeq,
    dropped,
    buffered: events.length,
    sessionUrl: session?.url,
    sessionTitle: session?.title,
  }
}

function cookieMetadata(cookie, includeValues = false) {
  if (!cookie || typeof cookie !== 'object') return cookie
  if (includeValues) return cookie
  const result = { ...cookie }
  delete result.value
  return result
}

function stateForOutput(state, includeValues = false) {
  if (!state || typeof state !== 'object') return state
  if (includeValues) return state
  return {
    ...state,
    cookies: Array.isArray(state.cookies) ? state.cookies.map(cookie => cookieMetadata(cookie, false)) : state.cookies,
    origins: Array.isArray(state.origins)
      ? state.origins.map(origin => ({
          ...origin,
          localStorage: Array.isArray(origin.localStorage)
            ? origin.localStorage.map(item => ({ ...item, value: '[redacted]' }))
            : origin.localStorage,
        }))
      : state.origins,
  }
}

async function handleAuth(params = {}) {
  const operation = params.operation
  if (operation === 'cookies' || operation === 'list-cookies') {
    const cookies = await session.getCookies(params.urls)
    return { cookies: cookies.map(cookie => cookieMetadata(cookie, params.includeValues === true)), valuesRedacted: params.includeValues !== true }
  }
  if (operation === 'set-cookies') {
    if (!Array.isArray(params.cookies)) throw new Error('auth operation "set-cookies" requires params.cookies to be an array')
    await session.setCookies(params.cookies)
    return { ok: true, count: params.cookies.length }
  }
  if (operation === 'clear-cookies') {
    await session.clearCookies()
    return { ok: true }
  }
  if (operation === 'state' || operation === 'storage-state') {
    const state = await session.storageState()
    return { state: stateForOutput(state, params.includeValues === true), valuesRedacted: params.includeValues !== true }
  }
  if (operation === 'set-state' || operation === 'set-storage-state') {
    if (!params.state || typeof params.state !== 'object') throw new Error('auth operation "set-state" requires params.state')
    await session.setStorageState(params.state)
    return { ok: true }
  }
  throw new Error('auth operation must be one of: cookies, set-cookies, clear-cookies, state, set-state')
}

function validateHeadersObject(headers, label) {
  if (headers === undefined) return
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) throw new Error(`${label} must be an object`)
  for (const [name, value] of Object.entries(headers)) {
    if (typeof value !== 'string') throw new Error(`${label}.${name} must be a string`)
  }
}

function validateNetworkRule(rule) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) throw new Error('network rule must be an object')
  if (!['deny', 'fulfill', 'headers'].includes(rule.action)) throw new Error('network rule action must be deny, fulfill, or headers')
  if (rule.match !== undefined) {
    if (!rule.match || typeof rule.match !== 'object' || Array.isArray(rule.match)) throw new Error('network rule match must be an object')
    for (const key of ['url', 'urlIncludes', 'method', 'resourceType', 'frameUrlIncludes']) {
      if (rule.match[key] !== undefined && typeof rule.match[key] !== 'string') throw new Error(`network rule match.${key} must be a string`)
    }
  }
  if (rule.action === 'deny' && rule.reason !== undefined && typeof rule.reason !== 'string') throw new Error('network rule reason must be a string')
  if (rule.action === 'headers') {
    if (!rule.headers) throw new Error('network rule action "headers" requires headers')
    validateHeadersObject(rule.headers, 'network rule headers')
  }
  if (rule.action === 'fulfill') {
    if (rule.status !== undefined && (!Number.isInteger(rule.status) || rule.status < 100 || rule.status > 599)) throw new Error('network rule status must be an integer from 100 to 599')
    validateHeadersObject(rule.headers, 'network rule headers')
    if (rule.body !== undefined) {
      if (typeof rule.body !== 'string') throw new Error('network rule body must be a string')
      if (Buffer.byteLength(rule.body, 'utf8') > 256 * 1024) throw new Error('network rule body exceeds 256 KiB')
    }
  }
  return rule
}

function networkRuleForOutput(rule) {
  return {
    ...rule,
    ...(rule.headers === undefined ? {} : { headers: redactHeaders(rule.headers) }),
  }
}

async function handleNetwork(params = {}) {
  const operation = params.operation ?? 'list'
  if (operation === 'list') return { rules: networkRules.map(networkRuleForOutput) }
  if (operation === 'add') {
    if (networkRules.length >= 50) throw new Error('network rule limit reached (50)')
    const rule = validateNetworkRule({ ...(params.rule ?? {}), id: params.rule?.id ?? `net-${nextNetworkRuleId++}` })
    networkRules.push(rule)
    session?.setRequestPolicy(composedRequestPolicy)
    return { ok: true, rule: networkRuleForOutput(rule) }
  }
  if (operation === 'remove') {
    if (typeof params.id !== 'string' || params.id.length === 0) throw new Error('network remove requires params.id')
    const index = networkRules.findIndex(rule => rule.id === params.id)
    if (index === -1) return { ok: false, reason: 'not-found', id: params.id }
    const [removed] = networkRules.splice(index, 1)
    session?.setRequestPolicy(composedRequestPolicy)
    return { ok: true, removed: networkRuleForOutput(removed) }
  }
  if (operation === 'clear') {
    const count = networkRules.length
    networkRules = []
    session?.setRequestPolicy(composedRequestPolicy)
    return { ok: true, count }
  }
  if (operation === 'set') {
    if (!Array.isArray(params.rules)) throw new Error('network set requires params.rules to be an array')
    if (params.rules.length > 50) throw new Error('network rule limit reached (50)')
    networkRules = params.rules.map((rule, index) => validateNetworkRule({ ...rule, id: rule.id ?? `net-${nextNetworkRuleId++}-${index}` }))
    session?.setRequestPolicy(composedRequestPolicy)
    return { ok: true, count: networkRules.length, rules: networkRules.map(networkRuleForOutput) }
  }
  throw new Error('network operation must be list, add, remove, clear, or set')
}

function watchElementPayload(element) {
  return {
    handle: element?.handle,
    kind: element?.kind,
    name: element?.name,
    text: element?.text,
    revision: element?.revision,
  }
}

function recordWatch(watchId, phase, element, extra = {}) {
  pushEvent('watcher', {
    watchId,
    phase,
    ...watchElementPayload(element),
    ...extra,
  })
}

async function handleWatch(params = {}) {
  const operation = params.operation ?? 'list'
  if (operation === 'list') {
    return {
      watchers: [...watchers.values()].map(({ id, target, on, immediate }) => ({ id, target, on, immediate })),
      limit: 20,
    }
  }
  if (operation === 'add') {
    if (watchers.size >= 20) throw new Error('watcher limit reached (20)')
    const id = typeof params.id === 'string' && params.id.length > 0 ? params.id : `watch-${nextWatchId++}`
    if (watchers.has(id)) throw new Error(`watcher id already exists: ${id}`)
    if (!(typeof params.target === 'string' || (params.target && typeof params.target === 'object' && !Array.isArray(params.target)))) {
      throw new Error('watch add requires params.target as a string or matcher object')
    }
    const on = params.on ?? 'appear'
    if (!['appear', 'change', 'disappear', 'all'].includes(on)) throw new Error('watch on must be appear, change, disappear, or all')
    const handlers = {}
    if (on === 'appear' || on === 'all') handlers.onAppear = element => recordWatch(id, 'appear', element)
    if (on === 'change' || on === 'all') handlers.onChange = (element, changes) => recordWatch(id, 'change', element, { changes })
    if (on === 'disappear' || on === 'all') handlers.onDisappear = element => recordWatch(id, 'disappear', element)
    const dispose = session.watch(params.target, handlers, { immediate: params.immediate !== false })
    watchers.set(id, { id, target: params.target, on, immediate: params.immediate !== false, dispose })
    return { ok: true, watcher: { id, target: params.target, on, immediate: params.immediate !== false } }
  }
  if (operation === 'remove') {
    if (typeof params.id !== 'string' || params.id.length === 0) throw new Error('watch remove requires params.id')
    const watcher = watchers.get(params.id)
    if (!watcher) return { ok: false, reason: 'not-found', id: params.id }
    try { watcher.dispose() } catch {}
    watchers.delete(params.id)
    return { ok: true, removed: params.id }
  }
  if (operation === 'clear') {
    const count = watchers.size
    for (const watcher of watchers.values()) {
      try { watcher.dispose() } catch {}
    }
    watchers.clear()
    return { ok: true, count }
  }
  throw new Error('watch operation must be list, add, remove, or clear')
}

async function handleFrames(params = {}) {
  const operation = params.operation ?? 'list'
  if (operation === 'list') return { frames: await session.frames() }
  const target = params.frame
  if (target === undefined || target === null) throw new Error('frames action requires params.frame for this operation')
  const { operation: _operation, frame: _frame, ...rest } = params
  if (operation === 'observe') {
    const result = await session.observeFrameScene(target, rest)
    const frame = session.frame(target)
    return normalizeObservation(result, { url: frame.url, title: frame.title, revision: frame.revision })
  }
  if (operation === 'click') return session.clickInFrame(target, rest)
  if (operation === 'type') return session.typeInFrame(target, rest)
  if (operation === 'evaluate') {
    const { expression, options, ...evaluateOptions } = rest
    return { value: await session.evaluateInFrame(target, expression, Object.keys(evaluateOptions).length > 0 ? evaluateOptions : options) }
  }
  throw new Error('frames operation must be one of: list, observe, click, type, evaluate')
}

async function setDialogPolicy(action, promptText) {
  if (!['accept', 'dismiss'].includes(action)) throw new Error('dialog action must be "accept" or "dismiss"')
  dialogPolicy = { accept: action === 'accept', ...(promptText === undefined ? {} : { promptText }) }
  if (session) {
    await session.setDialogHandler({
      accept: dialogPolicy.accept,
      ...(dialogPolicy.promptText === undefined ? {} : { promptText: dialogPolicy.promptText }),
    })
  }
}

async function handleConfigure(params = {}) {
  const result = { ok: true }
  if (params.viewport !== undefined) {
    await session.setViewport(params.viewport)
    result.viewport = params.viewport
  }
  if (params.colorScheme !== undefined) {
    await session.setColorScheme(params.colorScheme)
    result.colorScheme = params.colorScheme
  }
  if (params.headers !== undefined) {
    await session.setExtraHTTPHeaders(params.headers)
    result.headersSet = true
  }
  if (params.dialogPolicy !== undefined) {
    await setDialogPolicy(params.dialogPolicy?.action, params.dialogPolicy?.promptText)
    result.dialogPolicy = params.dialogPolicy
  }
  if (Object.keys(result).length === 1) throw new Error('configure requires viewport, colorScheme, headers, or dialogPolicy')
  return result
}

async function handleDialogs(params = {}) {
  const operation = params.operation ?? 'set'
  if (operation === 'set') {
    await setDialogPolicy(params.action, params.promptText)
    return { ok: true, action: params.action, promptText: params.promptText }
  }
  if (operation === 'list') return getEvents({ types: ['dialog'], sinceSeq: params.sinceSeq, limit: params.limit })
  throw new Error('dialogs operation must be set or list')
}

async function handleWait(params = {}) {
  const timeoutMs = params.timeoutMs
  const options = timeoutMs === undefined ? undefined : { timeoutMs }
  if (Number.isFinite(params.ms)) {
    await session.wait(params.ms)
    return { ok: true, waitedMs: params.ms }
  }
  if (typeof params.selector === 'string') {
    await session.waitForSelector(params.selector, options)
    return { ok: true, selector: params.selector }
  }
  if (typeof params.script === 'string') {
    await session.waitForScript(params.script, options)
    return { ok: true, script: params.script }
  }
  if (typeof params.event === 'string') {
    const event = await session.once(params.event, options)
    return { ok: true, event }
  }
  throw new Error('wait requires ms, selector, script, or event')
}

async function handleHistory(params = {}) {
  const operation = params.operation
  if (operation === 'back') return session.back()
  if (operation === 'forward') return session.forward()
  if (operation === 'reload') return session.reload()
  throw new Error('history operation must be back, forward, or reload')
}

async function handleLoadHtml(params = {}) {
  if (typeof params.html !== 'string' || params.html.length === 0) throw new Error('load_html requires params.html')
  const options = params.baseUrl === undefined ? undefined : { baseUrl: params.baseUrl }
  return session.loadHtml(params.html, options)
}

async function handleViewer(params = {}) {
  if (params.show === false) await session.hide()
  else await session.show()
  return { ok: true, visible: params.show !== false }
}

async function handleOpen(url) {
  if (typeof url !== 'string' || url.length === 0) throw new Error('open requires a non-empty url')
  return session.open(url)
}

async function handleMessage(message) {
  if (!message || typeof message !== 'object') return
  if (message.type === 'close') {
    await cleanup()
    send({ type: 'response', id: message.id, ok: true, result: { closed: true } })
    return
  }
  if (message.type === 'start') {
    if (started) throw new Error('SDK session is already started')
    const { url, options = {} } = message
    baselineRequestPolicy = createDeepWebRequestPolicy({
      allowPrivateNetwork: options.allowPrivateNetwork === true,
      blockedHostnames: options.blockedHostnames,
    })
    const launchOptions = { ...options, executionMode: 'isolated', requestPolicy: composedRequestPolicy }
    delete launchOptions.blockedHostnames
    if (options.callTimeoutMs === undefined && options.actionTimeoutMs !== undefined) launchOptions.callTimeoutMs = options.actionTimeoutMs
    delete launchOptions.actionTimeoutMs
    delete launchOptions.backend
    delete launchOptions.storageState
    delete launchOptions.locale
    delete launchOptions.timezone
    session = await Oasis.open(launchOptions)
    started = true
    await session.setDialogHandler({ accept: false })
    installEventListeners()
    if (options.storageState) await session.setStorageState(options.storageState)
    if (url) await session.open(url)
    send({ type: 'response', id: message.id, ok: true, result: { url: session.url, title: session.title, revision: session.revision } })
    return
  }
  if (!started) throw new Error('SDK session has not been started')
  if (message.type === 'open') {
    const result = await handleOpen(message.url)
    send({ type: 'response', id: message.id, ok: true, result })
    return
  }
  if (message.type === 'call') {
    const result = await callNative(message.method, message.params ?? {})
    send({ type: 'response', id: message.id, ok: true, result })
    return
  }
  if (message.type === 'action') {
    const action = message.action
    let result
    if (action === 'events') result = getEvents(message.params ?? {})
    else if (action === 'auth') result = await handleAuth(message.params ?? {})
    else if (action === 'network') result = await handleNetwork(message.params ?? {})
    else if (action === 'watch') result = await handleWatch(message.params ?? {})
    else if (action === 'frames') result = await handleFrames(message.params ?? {})
    else if (action === 'configure') result = await handleConfigure(message.params ?? {})
    else if (action === 'dialogs') result = await handleDialogs(message.params ?? {})
    else if (action === 'wait') result = await handleWait(message.params ?? {})
    else if (action === 'history') result = await handleHistory(message.params ?? {})
    else if (action === 'load_html') result = await handleLoadHtml(message.params ?? {})
    else if (action === 'eval') result = await session.evaluate(message.params?.expression, message.params?.options)
    else if (action === 'html') result = await session.html()
    else if (action === 'viewer') result = await handleViewer(message.params ?? {})
    else throw new Error(`Unknown SDK action: ${action}`)
    send({ type: 'response', id: message.id, ok: true, result })
    return
  }
  throw new Error(`Unknown SDK request type: ${message.type}`)
}

function send(message) {
  if (process.connected) process.send(message)
}

function serializeError(error) {
  return {
    name: error?.name ?? 'Error',
    message: String(error?.message ?? error),
    code: error?.code,
    stack: typeof error?.stack === 'string' ? error.stack : undefined,
  }
}

async function cleanup() {
  if (closing) return
  closing = true
  for (const watcher of watchers.values()) {
    try { watcher.dispose() } catch {}
  }
  watchers.clear()
  try { await session?.close() } catch {}
  session = null
  started = false
}

process.on('message', message => {
  const id = message?.id
  Promise.resolve()
    .then(() => handleMessage(message))
    .catch(error => {
      send({ type: 'response', id, ok: false, error: serializeError(error) })
      if (!started) process.exitCode = 1
    })
})

process.on('disconnect', () => {
  void cleanup().finally(() => process.exit(0))
})
process.on('SIGTERM', () => {
  void cleanup().finally(() => process.exit(0))
})
process.on('SIGINT', () => {
  void cleanup().finally(() => process.exit(0))
})

send({ type: 'ready' })
