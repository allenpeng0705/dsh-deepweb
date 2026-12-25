import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(new URL('..', import.meta.url).pathname)

test('bundle follows the scoped DSH naming convention and ships display metadata', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  const patch = await readFile(path.join(root, 'cordis.patch.yml'), 'utf8')
  const english = JSON.parse(await readFile(path.join(root, 'locale/en.json'), 'utf8'))
  const chinese = JSON.parse(await readFile(path.join(root, 'locale/zh.json'), 'utf8'))
  const icon = await readFile(path.join(root, 'icon.svg'), 'utf8')
  const skillFiles = [
    'oasis-browser.md',
    'oasis-native.md',
    'oasis-photopea.md',
    'oasis-playwright-testing.md',
    'oasis-print-publishing.md',
    'oasis-profile-sessions.md',
    'oasis-report-builder.md',
    'oasis-spatial-apps.md',
    'oasis-structured-data.md',
    'oasis-visual-qa.md',
    'oasis-web-debug.md',
    'oasis-web-research.md',
  ]
  const skills = await Promise.all(skillFiles.map(file => readFile(path.join(root, 'skill', file), 'utf8')))

  assert.match(manifest.name, /^@deepseek-ai\/dsh-[a-z0-9-]+$/u)
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.match(patch, new RegExp(`id: '@${manifest.name.slice(1)}:host'`, 'u'))
  assert.match(patch, new RegExp(`name: '${manifest.name}'`, 'u'))
  assert.ok(manifest.engines.dsh)
  assert.ok(manifest.engines.node)
  assert.ok(manifest.dependencies.pngjs)
  assert.ok(manifest.dependencies.pixelmatch)
  assert.ok(manifest.dependencies['markdown-it'])
  assert.equal(manifest.exports['./icon'], './icon.svg')
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json')
  assert.ok(english.meta.title && english.meta.description)
  assert.ok(chinese.meta.title && chinese.meta.description)
  assert.match(icon, /<svg[^>]+viewBox="0 0 36 36"/u)
  assert.equal(skills.length, 12)
  for (const skill of skills) assert.match(skill, /^# Oasis/mu)
})

test('README language pair, logos, native demo, and package entries stay linked', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  const english = await readFile(path.join(root, 'README.md'), 'utf8')
  const chinese = await readFile(path.join(root, 'README.zh.md'), 'utf8')
  assert.match(english, /href="README\.zh\.md"/u)
  assert.match(chinese, /href="README\.md"/u)
  assert.match(english, /docs\/assets\/oasis\.jpg/u)
  assert.match(chinese, /docs\/assets\/oasis\.jpg/u)
  assert.match(english, /docs\/assets\/photopea-native-painting\.png/u)
  assert.match(chinese, /docs\/assets\/photopea-native-painting\.png/u)
  assert.doesNotMatch(english, /Scripted Photopea demo|photopea-alpine-twilight\.png|photopea-aurora-fjord\.png/u)
  assert.doesNotMatch(chinese, /脚本化 Photopea 演示|photopea-alpine-twilight\.png|photopea-aurora-fjord\.png/u)
  assert.ok(manifest.files.includes('README.zh.md'))
  for (const asset of [
    'docs/assets/oasis.jpg',
    'docs/assets/deepseek-logo.svg',
    'docs/assets/photopea-native-painting.png',
  ]) {
    assert.ok((await readFile(path.join(root, asset))).length > 0, `${asset} exists`)
  }
})
