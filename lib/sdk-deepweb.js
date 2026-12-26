import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { waitForExit, withTimeout } from './util.js'

const CHILD_PATH = fileURLToPath(new URL('../sdk-oasis-child.mjs', import.meta.url))

/**
 * An Oasis SDK native session in a harness-owned child process. The Oasis
 * runtime runs in executionMode:"isolated" inside that child, so a browser
 * crash or hang is contained by the process boundary. The public shape matches
 * NativeDeepWebSession: start/send/open/close plus backend and isActive().
 */
export class SdkDeepWebSession {
  constructor({ id, agentKey, cwd, config, launchOptions = {}, logger = null }) {
    this.id = id
    this.agentKey = agentKey
    this.cwd = cwd
    this.config = config
    this.launchOptions = launchOptions
    this.logger = logger
    this.backend = 'sdk'
    this.child = null
    this.pending = new Map()
    this.nextId = 0
    this.outputTail = ''
    this.startedAt = Date.now()
    this.closing = false
    this.dead = false
    this.ready = false
    this._queue = Promise.resolve()
    this._readyPromise = null
    this._resolveReady = null
    this._rejectReady = null
  }

  get actionTimeoutMs() {
    return this.config.actionTimeoutMs ?? 30000
  }

  _childOptions() {
    const options = {
      ...this.launchOptions,
      blockedHostnames: this.config.blockedHostnames ?? [],
      actionTimeoutMs: this.actionTimeoutMs,
    }
    delete options.url
    delete options.backend
    delete options.locale
    delete options.timezone
    return options
  }

  async start() {
    if (this.child) throw new Error('SDK native DeepWeb session is already starting')
    this._readyPromise = new Promise((resolve, reject) => {
      this._resolveReady = resolve
      this._rejectReady = reject
    })
    const child = fork(CHILD_PATH, [], {
      cwd: this.cwd,
      env: { ...process.env, NODE_NO_WARNINGS: '1' },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      execArgv: [],
      detached: process.platform !== 'win32',
    })
    this.child = child
    child.stdout.on('data', chunk => {
      this.outputTail = (this.outputTail + chunk.toString()).slice(-16000)
    })
    child.stderr.on('data', chunk => {
      this.outputTail = (this.outputTail + chunk.toString()).slice(-16000)
    })
    child.on('message', message => this._onMessage(message))
    child.on('error', error => {
      this.dead = true
      this._rejectReady?.(error)
      this._rejectPending(error)
    })
    child.on('exit', (code, signal) => {
      this.dead = true
      this.ready = false
      const error = new Error(`SDK native DeepWeb child exited (code ${code}, signal ${signal}). ${this.outputTail.slice(-3000)}`)
      this._rejectReady?.(error)
      this._rejectPending(error)
      if (!this.closing) {
        this.logger?.warn?.(`SDK native DeepWeb session "${this.id}" exited unexpectedly (code ${code}, signal ${signal}).`)
        this._killTree('SIGKILL')
      }
    })
    try {
      await withTimeout(this._readyPromise, this.config.startupTimeoutMs ?? 30000, 'SDK native DeepWeb startup')
      const result = await this._request({
        type: 'start',
        url: this.launchOptions.url,
        options: this._childOptions(),
      })
      this.ready = true
      return result
    } catch (error) {
      await this.close()
      throw error
    }
  }

  _onMessage(message) {
    if (!message || typeof message !== 'object') return
    if (message.type === 'ready') {
      this._resolveReady?.()
      return
    }
    if (message.type !== 'response' || message.id === undefined) return
    const pending = this.pending.get(message.id)
    if (!pending) return
    this.pending.delete(message.id)
    if (message.ok) pending.resolve(message.result)
    else {
      const error = new Error(message.error?.message ?? 'SDK native DeepWeb request failed')
      if (message.error?.name) error.name = message.error.name
      if (message.error?.code !== undefined) error.code = message.error.code
      if (message.error?.stack) error.stack = message.error.stack
      pending.reject(error)
    }
  }

  _rejectPending(error) {
    for (const pending of this.pending.values()) pending.reject(error)
    this.pending.clear()
  }

  _send(message) {
    if (!this.child || this.child.connected !== true) {
      return Promise.reject(new Error('SDK native DeepWeb session is not connected. Use action "launch" or "open" first.'))
    }
    return new Promise((resolve, reject) => {
      try {
        this.child.send(message, error => {
          if (error) reject(error)
          else resolve()
        })
      } catch (error) {
        reject(error)
      }
    })
  }

  async _request(message) {
    const id = ++this.nextId
    const promise = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
    })
    try {
      await this._send({ ...message, id })
      return await withTimeout(promise, this.actionTimeoutMs, `SDK native DeepWeb ${message.type}`)
    } catch (error) {
      this.pending.delete(id)
      throw error
    }
  }

  _enqueue(fn) {
    const run = () => fn()
    const promise = this._queue.then(run, run)
    this._queue = promise.then(() => {}, () => {})
    return promise
  }

  async send(method, params = {}) {
    return this._enqueue(() => {
      if (typeof method !== 'string') throw new Error('Native method must be a string')
      if (method.startsWith('Oasis.')) {
        return this._request({ type: 'call', method, params })
      }
      return this._request({ type: 'action', action: method, params })
    })
  }

  async open(url) {
    return this._enqueue(() => this._request({ type: 'open', url }))
  }

  isActive() {
    return Boolean(!this.dead && this.ready && this.child?.connected === true)
  }

  _killTree(signal = 'SIGTERM') {
    const child = this.child
    if (!child) return
    try {
      if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, signal)
      else child.kill(signal)
    } catch {}
  }

  async close() {
    if (this.closing) return
    this.closing = true
    try {
      if (this.child?.connected) {
        try {
          await withTimeout(this._request({ type: 'close' }), 3000, 'SDK native DeepWeb close')
        } catch {}
      }
      if (this.child && this.child.exitCode === null) {
        this._killTree('SIGTERM')
        const stopped = await waitForExit(this.child, 2000)
        if (!stopped) {
          this._killTree('SIGKILL')
          await waitForExit(this.child, 1000)
        }
      }
    } finally {
      this.ready = false
      this.dead = true
      this._rejectPending(new Error('SDK native DeepWeb session closed'))
      this.child = null
    }
  }
}
