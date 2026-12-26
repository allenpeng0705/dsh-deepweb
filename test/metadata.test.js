import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(new URL('..', import.meta.url).pathname)

test('bundle follows the scoped DSH naming convention and ships display metadata', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  const patch = await readFile(path.join(root, 'cordis.patch.yml'), 'utf8')
  const english = JSON.parse(await readFile(path.join(root, 'locale/en.json'), 'utf8'))
  const chinese = JSON.parse(await readFile(path.join(root, 'locale/zh.json'), 'utf8'))
  const icon = await readFile(path.join(root, 'icon.svg'), 'utf8')
  const skillFiles = [
    'deepweb-browser.md',
    'deepweb-native.md',
    'deepweb-photopea.md',
    'deepweb-playwright-testing.md',
    'deepweb-print-publishing.md',
    'deepweb-profile-sessions.md',
    'deepweb-report-builder.md',
    'deepweb-spatial-apps.md',
    'deepweb-structured-data.md',
    'deepweb-visual-qa.md',
    'deepweb-web-debug.md',
    'deepweb-web-research.md',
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
  for (const skill of skills) assert.match(skill, /^# DeepWeb/mu)
})

test('README language pair, Oasis positioning, license, and package entries stay linked', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  const english = await readFile(path.join(root, 'README.md'), 'utf8')
  const chinese = await readFile(path.join(root, 'README.zh.md'), 'utf8')
  assert.match(english, /href="README\.zh\.md"/u)
  assert.match(chinese, /href="README\.md"/u)
  assert.match(english, /Oasis browser engine/u)
  assert.match(chinese, /Oasis 浏览器引擎/u)
  assert.match(english, /Chrome \+ Playwright/u)
  assert.match(chinese, /Chrome \+ Playwright/u)
  assert.match(english, /Oasis Pre-Alpha Proprietary Evaluation & Binary License/u)
  assert.match(chinese, /Oasis Pre-Alpha Proprietary Evaluation & Binary License/u)
  assert.doesNotMatch(english, /Cosmic Iron/u)
  assert.doesNotMatch(chinese, /Cosmic Iron/u)
  assert.match(english, /https:\/\/www\.oasiswww\.com\//u)
  assert.match(chinese, /https:\/\/www\.oasiswww\.com\//u)
  assert.match(english, /0 vision tokens/u)
  assert.match(chinese, /0 个视觉 token/u)
  assert.match(english, /2\.7×/u)
  assert.match(chinese, /2\.7×/u)
  assert.ok(english.indexOf('## Oasis vs Chrome + Playwright') < english.indexOf('## Features'))
  assert.ok(chinese.indexOf('## Oasis 与 Chrome + Playwright 的区别') < chinese.indexOf('## 功能'))
  assert.match(english, /docs\/assets\/photopea-native-painting\.png/u)
  assert.match(chinese, /docs\/assets\/photopea-native-painting\.png/u)
  assert.match(english, /docs\/assets\/photopea-prompt-demo\.mp4/u)
  assert.match(chinese, /docs\/assets\/photopea-prompt-demo\.mp4/u)
  assert.match(english, /https:\/\/github\.com\/user-attachments\/assets\/78640361-5a95-4ef4-a540-fcab9f761325/u)
  assert.match(chinese, /https:\/\/github\.com\/user-attachments\/assets\/78640361-5a95-4ef4-a540-fcab9f761325/u)
  assert.match(english, /https:\/\/github\.com\/user-attachments\/assets\/3b7d0f45-e7f1-4472-a460-29f2ab6281fe/u)
  assert.match(chinese, /https:\/\/github\.com\/user-attachments\/assets\/3b7d0f45-e7f1-4472-a460-29f2ab6281fe/u)
  assert.doesNotMatch(english, /Scripted Photopea demo|photopea-alpine-twilight\.png|photopea-aurora-fjord\.png/u)
  assert.doesNotMatch(chinese, /脚本化 Photopea 演示|photopea-alpine-twilight\.png|photopea-aurora-fjord\.png/u)
  assert.ok(manifest.files.includes('README.zh.md'))
  assert.ok(manifest.files.includes('OASIS_LICENSE.md'))
  assert.ok(manifest.files.includes('OASIS_THIRD_PARTY_NOTICES.txt'))
  for (const asset of [
    'OASIS_LICENSE.md',
    'OASIS_THIRD_PARTY_NOTICES.txt',
    'docs/assets/deepseek-logo.svg',
    'docs/assets/photopea-native-painting.png',
    'docs/assets/photopea-prompt-demo.mp4',
    'docs/assets/photopea-prompt-demo-poster.png',
    'docs/assets/photopea-aurora-fjord-v2.png',
    'docs/assets/photopea-aurora-fjord-v2-first.png',
    'docs/assets/oasis-photopea-study-print.pdf',
    'docs/assets/oasis-photopea-study-print-first.pdf',
    'docs/assets/oasis-photopea-study-chrome.pdf',
    'docs/assets/oasis-photopea-study-chrome-scale08.pdf',
    'docs/assets/print-web-demo.mp4',
    'docs/assets/print-web-demo-poster.png',
    'docs/assets/oasis-photopea-study-site.png',
    'docs/assets/oasis-photopea-study-site-full.png',
    'examples/print-web-prompt-brief.md',
    'examples/print-web-report.md',
  ]) {
    assert.ok((await readFile(path.join(root, asset))).length > 0, `${asset} exists`)
  }
  for (const gone of ['oasis.jpg', 'docs/assets/oasis.jpg']) {
    await assert.rejects(access(path.join(root, gone)), `${gone} removed`)
  }
  const license = await readFile(path.join(root, 'OASIS_LICENSE.md'), 'utf8')
  assert.match(license, /Oasis Pre-Alpha Proprietary Evaluation & Binary License/u)
  assert.match(license, /Copyright \(c\) 2026 Cosmic Iron/u)
  for (const dir of ['docs', 'skill', 'examples']) {
    for (const file of await readdir(path.join(root, dir))) {
      if (!file.endsWith('.md') && !file.endsWith('.js')) continue
      const content = await readFile(path.join(root, dir, file), 'utf8')
      assert.doesNotMatch(content, /dsh-oasis-browser/iu, `${dir}/${file} has no old project name`)
    }
  }
})
