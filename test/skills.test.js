import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { apply } from '../index.js'

const root = path.resolve(new URL('..', import.meta.url).pathname)
const skillDir = path.join(root, 'skill')

function loadRegistration({ registerSkill = true } = {}) {
  const tools = new Map()
  const skills = []
  const disposers = []
  const ctx = {
    logger: { warn() {}, info() {}, error() {} },
    tools: { register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) } },
    get() { return undefined },
    on() { return () => {} },
    effect(factory) { const dispose = factory(); if (typeof dispose === 'function') disposers.push(dispose); return dispose },
    inject(_deps, callback) { callback({ skills: { register(skill) { skills.push(skill); return () => {} } } }) },
  }
  apply(ctx, {
    defaultViewport: { width: 900, height: 600 },
    actionTimeoutMs: 30000,
    printTimeoutMs: 120000,
    startupTimeoutMs: 30000,
    maxOutputChars: 24000,
    registerSkill,
  })
  return {
    tools,
    skills,
    async dispose() {
      for (const dispose of disposers.reverse()) await dispose()
    },
  }
}

test('all registered DeepWeb skills have unique names, descriptions, and non-empty content', async () => {
  const { skills, dispose } = loadRegistration()
  try {
    assert.equal(skills.length, 12)
    assert.equal(new Set(skills.map(skill => skill.name)).size, 12)
    assert.equal(new Set(skills.map(skill => skill.description)).size, 12)
    for (const skill of skills) {
      assert.equal(skill.provider, '@deepseek-ai/dsh-deepweb')
      assert.equal(skill.source, 'runtime')
      assert.ok(skill.description.length > 30)
      assert.ok(skill.content.length > 500)
      assert.match(skill.content, /^# DeepWeb/mu)
      assert.doesNotMatch(skill.content, /\b(?:TODO|TBD|FIXME)\b/u)
    }
  } finally {
    await dispose()
  }
})

test('skill files match the registered set and task skills point to the entry skill', async () => {
  const files = (await readdir(skillDir)).filter(file => file.endsWith('.md')).sort()
  const fileNames = files.map(file => file.slice(0, -3))
  const { skills, dispose } = loadRegistration()
  try {
    assert.deepEqual(skills.map(skill => skill.name).sort(), fileNames)
    const entry = skills.find(skill => skill.name === 'deepweb-browser')
    for (const skill of skills) {
      if (skill.name === 'deepweb-browser') continue
      assert.match(skill.content, /Load `deepweb-browser` first/u)
      assert.ok(entry.content.includes(skill.name), `${skill.name} is listed in the entry skill`)
    }
  } finally {
    await dispose()
  }
})

test('skill examples use supported browser actions and print formats', async () => {
  const { tools, skills, dispose } = loadRegistration()
  try {
    const browser = tools.get('deepweb_browser')
    const native = tools.get('deepweb_native')
    const print = tools.get('deepweb_print')
    const allowedActions = new Set(browser.parameters.properties.action.enum)
    const allowedNativeActions = new Set(native.parameters.properties.action.enum)
    const allowedFormats = new Set(print.parameters.properties.format.enum)
    for (const skill of skills) {
      for (const match of skill.content.matchAll(/action=(?:"([a-z_]+)"|'([a-z_]+)'|([a-z_]+))/gu)) {
        const action = match[1] ?? match[2] ?? match[3]
        assert.ok(allowedActions.has(action) || allowedNativeActions.has(action), `${skill.name} uses supported action ${action}`)
      }
      for (const match of skill.content.matchAll(/format=(?:"([a-z-]+)"|'([a-z-]+)'|([a-z-]+))/gu)) {
        const format = match[1] ?? match[2] ?? match[3]
        assert.ok(allowedFormats.has(format), `${skill.name} uses supported print format ${format}`)
      }
    }
  } finally {
    await dispose()
  }
})

test('README and USAGE mention every registered skill', async () => {
  const { skills, dispose } = loadRegistration()
  try {
    const readme = await readFile(path.join(root, 'README.md'), 'utf8')
    const usage = await readFile(path.join(root, 'docs/USAGE.md'), 'utf8')
    for (const skill of skills) {
      assert.ok(readme.includes(skill.name), `README mentions ${skill.name}`)
      assert.ok(usage.includes(skill.name), `USAGE mentions ${skill.name}`)
    }
  } finally {
    await dispose()
  }
})

test('registerSkill:false keeps tools but registers no skills', async () => {
  const { tools, skills, dispose } = loadRegistration({ registerSkill: false })
  try {
    assert.deepEqual([...tools.keys()].sort(), ['deepweb_browser', 'deepweb_markdown_pdf', 'deepweb_native', 'deepweb_print', 'deepweb_visual_diff'])
    assert.equal(skills.length, 0)
  } finally {
    await dispose()
  }
})
