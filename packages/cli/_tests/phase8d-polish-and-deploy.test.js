import { applyArchetype } from '#lib/quire/archetypes.js'
import { buildGitHubActionsWorkflow, buildNetlifyConfig } from '#lib/quire/deploy-templates.js'
import { ejectProject } from '#src/commands/eject.js'
import { MODERN_CSS } from '#lib/quire/modern-theme.js'
import { streamStaticFile } from '#lib/http/static.js'
import { validateContentPages } from '#src/validators/utils.js'
import fs from 'fs-extra'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import yaml from 'js-yaml'

test('validateContentPages accepts custom project-root _layouts in decoupled .quire-engine/ projects', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8d-val-'))
  t.teardown(() => fs.removeSync(tmpDir))

  fs.ensureDirSync(path.join(tmpDir, '.quire-engine', '_layouts'))
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', '.eleventy.js'), 'export default () => {}')
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', '_layouts', 'essay.liquid'), '')
  fs.ensureDirSync(path.join(tmpDir, '_layouts'))
  fs.writeFileSync(path.join(tmpDir, '_layouts', 'custom-exhibition.liquid'), '')
  fs.ensureDirSync(path.join(tmpDir, 'content'))
  fs.writeFileSync(path.join(tmpDir, 'content', 'show.md'), '---\ntitle: Exhibition\nlayout: custom-exhibition\n---\nHello\n')

  const errors = validateContentPages(tmpDir, { publication: {}, objects: {}, figures: {} })
  t.deepEqual(errors, [])
})

test('ejectProject merges colliding project-root and engine eleventyComputed.js safely', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8d-eject-'))
  t.teardown(() => fs.removeSync(tmpDir))

  fs.ensureDirSync(path.join(tmpDir, '.quire-engine', 'content', '_computed'))
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', '.eleventy.js'), 'export default () => {}')
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', 'content', '_computed', 'eleventyComputed.js'), 'export default { order: () => 1 }\n')

  fs.ensureDirSync(path.join(tmpDir, 'content', '_computed'))
  fs.writeFileSync(path.join(tmpDir, 'content', '_computed', 'eleventyComputed.js'), 'export default { badge: () => "ok" }\n')

  const report = ejectProject(tmpDir)
  t.false(report.alreadyEjected)
  t.true(fs.existsSync(path.join(tmpDir, 'content', '_computed', 'eleventyComputed.engine.js')))
  t.true(fs.existsSync(path.join(tmpDir, 'content', '_computed', 'eleventyComputed.custom.js')))

  const merged = fs.readFileSync(path.join(tmpDir, 'content', '_computed', 'eleventyComputed.js'), 'utf8')
  t.true(merged.includes('./eleventyComputed.engine.js'))
  t.true(merged.includes('./eleventyComputed.custom.js'))
})

test('streamStaticFile sends sandbox CSP and nosniff headers for SVG responses', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8d-svg-'))
  t.teardown(() => fs.removeSync(tmpDir))

  const svgFile = path.join(tmpDir, 'icon.svg')
  fs.writeFileSync(svgFile, '<svg xmlns="http://www.w3.org/2000/svg"></svg>')

  const server = http.createServer((req, res) => streamStaticFile(res, svgFile))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.teardown(() => server.close())

  const { port } = server.address()
  const resp = await fetch(`http://127.0.0.1:${port}/icon.svg`)
  t.is(resp.status, 200)
  t.is(resp.headers.get('content-type'), 'image/svg+xml')
  t.is(resp.headers.get('x-content-type-options'), 'nosniff')
  t.is(resp.headers.get('content-security-policy'), "default-src 'none'; sandbox")
})

test('deploy templates build with pinned engine, wire QUIRE_PUBLICATION_URL, and emit .nojekyll', (t) => {
  const gha = buildGitHubActionsWorkflow({ branch: 'main', decoupled: true })
  t.false(gha.includes('@thegetty/quire-cli'), 'deploy.yml must not depend on upstream CLI')
  t.true(gha.includes('id: pages'))
  t.true(gha.includes('QUIRE_PUBLICATION_URL: ${{ inputs.site_url || steps.pages.outputs.base_url }}'))
  t.true(gha.includes('.quire-engine/node_modules/@11ty/eleventy/cmd.cjs'))
  t.true(gha.includes('touch _site/.nojekyll'))

  const netlify = buildNetlifyConfig({ decoupled: true })
  t.false(netlify.includes('@thegetty/quire-cli'))
  t.true(netlify.includes("command = '"))
  t.true(netlify.includes('QUIRE_PUBLICATION_URL='))
  t.true(netlify.includes('.quire-engine/node_modules/@11ty/eleventy/cmd.cjs'))
})

test('applyArchetype applies standalone --author on demo template', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8d-demo-author-'))
  t.teardown(() => fs.removeSync(tmpDir))

  const dataDir = path.join(tmpDir, 'content', '_data')
  fs.ensureDirSync(dataDir)
  fs.writeFileSync(
    path.join(dataDir, 'publication.yaml'),
    yaml.dump({ title: 'Demo', contributor: [{ id: 'jkeller', first_name: 'Judith', last_name: 'Keller' }] })
  )

  applyArchetype(tmpDir, { author: 'Ada Lovelace', template: 'demo' })
  const updated = yaml.load(fs.readFileSync(path.join(dataDir, 'publication.yaml'), 'utf8'))
  t.is(updated.contributor[0].first_name, 'Ada')
  t.is(updated.contributor[0].last_name, 'Lovelace')
})

test('MODERN_CSS uses descendant side-by-side, grid TOC list, and adjacent-sibling print page breaks', (t) => {
  t.true(MODERN_CSS.includes('.quire-entry .side-by-side'))
  t.true(MODERN_CSS.includes('.quire-contents-list.grid .table-of-contents-list'))
  t.true(MODERN_CSS.includes('.quire-page + .quire-page {\n      break-before: page;\n    }'))
})
