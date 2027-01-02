import { PDFDocument } from 'pdf-lib'
import fs from 'fs-extra'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import {
  createStudioServer,
  isAllowedHost,
  isAllowedOrigin,
  resolveSafeCatalogueEntryPath,
  resolveSafeImagePath
} from '../src/lib/studio/server.js'
import {
  backupDecoupledEngineDir,
  detectDecoupledEngineCustomizations
} from '../src/commands/update.js'
import { applyModernCssTheme } from '../src/lib/quire/modern-theme.js'
import { quire, resolveStarterPath } from '../src/lib/quire/index.js'
import { splitPdf } from '../src/lib/pdf/split.js'

function makeTempDir(prefix = 'quire-p8a-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function seedStudioProject(rootDir) {
  const dataDir = path.join(rootDir, 'content', '_data')
  const figsDir = path.join(rootDir, 'content', '_assets', 'images', 'figures')
  const catDir = path.join(rootDir, 'content', 'catalogue')
  fs.ensureDirSync(dataDir)
  fs.ensureDirSync(figsDir)
  fs.ensureDirSync(catDir)
  fs.writeFileSync(path.join(dataDir, 'publication.yaml'), 'title: "Test Book"\nurl: "http://localhost:8080"\n')
  fs.writeFileSync(path.join(dataDir, 'config.yaml'), 'pdf:\n  filename: "publication"\n  outputDir: "/_assets/downloads"\n')
  fs.writeFileSync(path.join(dataDir, 'figures.yaml'), 'figure_list: []\n')
  fs.writeFileSync(path.join(dataDir, 'objects.yaml'), 'object_list: []\n')
  fs.writeFileSync(path.join(dataDir, 'references.yaml'), 'entries: []\n')
  fs.writeFileSync(path.join(figsDir, 'diagram.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
  fs.writeFileSync(path.join(rootDir, 'content', 'keep-me.md'), '# Important page\n')
}

async function startStudio(rootDir) {
  const server = createStudioServer(rootDir)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return { port, server }
}

test('Phase 8A Studio path helpers block traversal and escape attempts', (t) => {
  const dir = makeTempDir('quire-p8a-path-')
  t.teardown(() => fs.removeSync(dir))
  fs.ensureDirSync(path.join(dir, 'content', '_assets', 'images', 'figures'))
  fs.ensureDirSync(path.join(dir, 'content', 'catalogue'))

  t.truthy(resolveSafeImagePath(dir, 'figures/photo.jpg'))
  t.is(resolveSafeImagePath(dir, '../../../../etc/passwd'), null)
  t.is(resolveSafeImagePath(dir, '../styles/custom.css'), null)
  t.is(resolveSafeImagePath(dir, 'figures/bad\0.png'), null)

  t.truthy(resolveSafeCatalogueEntryPath(dir, 'cat-1'))
  t.is(resolveSafeCatalogueEntryPath(dir, '../keep-me'), null)
  t.is(resolveSafeCatalogueEntryPath(dir, 'sub/nested'), null)
})

test('Phase 8A Studio Host & port-exact Origin checks block DNS rebinding and cross-port CSRF', (t) => {
  t.true(isAllowedHost({ headers: { host: '127.0.0.1:4180' } }, 4180))
  t.true(isAllowedHost({ headers: { host: 'localhost:4180' } }, 4180))
  t.false(isAllowedHost({ headers: { host: 'evil.example.com:4180' } }, 4180))
  t.false(isAllowedHost({ headers: { host: 'localhost:9999' } }, 4180))

  t.true(isAllowedOrigin({ headers: { origin: 'http://127.0.0.1:4180' } }, 4180))
  t.true(isAllowedOrigin({ headers: { origin: 'http://localhost:4180' } }, 4180))
  t.false(isAllowedOrigin({ headers: { origin: 'http://localhost:9999' } }, 4180))
  t.false(isAllowedOrigin({ headers: { origin: 'https://attacker.example' } }, 4180))
})

test('Phase 8A Studio blocks POST /api/objects image_src traversal, sandboxes SVG, and preserves chunked UTF-8', async (t) => {
  const outerDir = makeTempDir('quire-p8a-studio-')
  t.teardown(() => fs.removeSync(outerDir))

  const secretFile = path.join(outerDir, 'outside-secret.txt')
  fs.writeFileSync(secretFile, 'TOP_SECRET_DATA')

  const projectDir = path.join(outerDir, 'book')
  seedStudioProject(projectDir)

  const { port, server } = await startStudio(projectDir)
  t.teardown(() => new Promise((resolve) => server.close(() => resolve())))

  // 1. Path traversal attempt on POST /api/objects must fail with 400 and not copy secretFile
  const travRes = await fetch(`http://127.0.0.1:${port}/api/objects`, {
    body: JSON.stringify({
      image_src: '../../../../outside-secret.txt',
      title: 'Traversal Attempt'
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })
  t.is(travRes.status, 400)
  t.false(fs.existsSync(path.join(projectDir, 'content', '_assets', 'images', 'figures', 'outside-secret.txt')))

  // 2. DNS rebinding Host header and cross-port Origin header must be blocked with 403
  const badOriginRes = await fetch(`http://127.0.0.1:${port}/api/references`, {
    body: JSON.stringify({ full: 'Test ref', id: 'Ref 1' }),
    headers: {
      'Content-Type': 'application/json',
      Origin: `http://localhost:${port + 1}`
    },
    method: 'POST'
  })
  t.is(badOriginRes.status, 403)

  // 3. SVG served from /content-images/ must carry sandbox CSP + nosniff
  const svgRes = await fetch(`http://127.0.0.1:${port}/content-images/figures/diagram.svg`)
  t.is(svgRes.status, 200)
  t.true((svgRes.headers.get('content-security-policy') || '').includes('sandbox'))
  t.is(svgRes.headers.get('x-content-type-options'), 'nosniff')

  // 4. Multi-byte UTF-8 split mid-character across TCP chunks must decode cleanly without \uFFFD
  const utf8Text = 'Édition critique — 日本語 — “Curatorial Notes”'
  const payloadBytes = Buffer.from(JSON.stringify({ full: utf8Text, id: 'UTF8 2027' }), 'utf8')
  const splitAt = payloadBytes.indexOf(0xe6) + 1 // Split inside the 3-byte UTF-8 sequence for '日'
  t.true(splitAt > 1)

  const chunkedResult = await new Promise((resolve, reject) => {
    const req = http.request({
      headers: {
        'Content-Length': payloadBytes.length,
        'Content-Type': 'application/json'
      },
      host: '127.0.0.1',
      method: 'POST',
      path: '/api/references',
      port
    }, (res) => {
      const bufs = []
      res.on('data', (d) => bufs.push(d))
      res.on('end', () => resolve({ body: Buffer.concat(bufs).toString('utf8'), status: res.statusCode }))
    })
    req.on('error', reject)
    req.write(payloadBytes.subarray(0, splitAt))
    setTimeout(() => {
      req.write(payloadBytes.subarray(splitAt))
      req.end()
    }, 10)
  })

  t.is(chunkedResult.status, 201)
  const savedRefs = fs.readFileSync(path.join(projectDir, 'content', '_data', 'references.yaml'), 'utf8')
  t.true(savedRefs.includes(utf8Text))
  t.false(savedRefs.includes('\uFFFD'))
})

test('Phase 8A resolveStarterPath handles relative local paths without __dirname ReferenceError', (t) => {
  t.is(resolveStarterPath('https://github.com/thegetty/quire-starter-default'), 'https://github.com/thegetty/quire-starter-default')
  t.is(resolveStarterPath('/abs/path/to/starter'), '/abs/path/to/starter')
  const rel = resolveStarterPath('./my-local-starter')
  t.is(rel, path.resolve(process.cwd(), './my-local-starter'))
})

test('Phase 8A splitPdf uses copyPages so split chapters drop unreferenced full-book assets', async (t) => {
  const fullDoc = await PDFDocument.create()
  // Create 5 pages; embed a large incompressible stream only on page 4 (index 4)
  for (let i = 0; i < 5; i += 1) {
    const page = fullDoc.addPage([400, 600])
    if (i === 4) {
      // Embed a large random stream attached to page 4 only
      const bigBytes = Buffer.alloc(120 * 1024)
      for (let b = 0; b < bigBytes.length; b += 1) {
        bigBytes[b] = (b * 37 + 13) % 256
      }
      const stream = fullDoc.context.stream(bigBytes)
      const ref = fullDoc.context.register(stream)
      page.node.set(fullDoc.context.obj('CustomBigData'), ref)
    }
  }
  const fullBytes = await fullDoc.save()

  const coversDoc = await PDFDocument.create()
  coversDoc.addPage([400, 600])
  const coversBytes = await coversDoc.save()

  const files = await splitPdf(
    fullBytes,
    coversBytes,
    { 'page-essay': { coverPage: 0, endPage: 1, startPage: 0 } },
    { filename: 'book', outputDir: '/_assets/downloads' }
  )

  const entries = Object.entries(files)
  t.is(entries.length, 1)
  const [, sectionBytes] = entries[0]
  const sectionDoc = await PDFDocument.load(sectionBytes)
  t.is(sectionDoc.getPageCount(), 3, 'Should contain 1 cover page + 2 body pages')
  t.true(
    sectionBytes.length < fullBytes.length * 0.25,
    `Split PDF (${sectionBytes.length} B) should not retain unreferenced page-4 payload from full PDF (${fullBytes.length} B)`
  )
})

test('Phase 8A syncEngineAssets preserves --modern-css application/index.js imports on update', (t) => {
  const dir = makeTempDir('quire-p8a-update-modern-')
  t.teardown(() => fs.removeSync(dir))

  const engineDir = path.join(dir, 'engine')
  const projectDir = path.join(dir, 'project')

  // Seed engine with legacy SCSS imports in application/index.js
  fs.ensureDirSync(path.join(engineDir, 'content', '_assets', 'javascript', 'application'))
  fs.writeFileSync(
    path.join(engineDir, 'content', '_assets', 'javascript', 'application', 'index.js'),
    [
      "import '../../fonts/index.scss'",
      "import '../../styles/application.scss'",
      "import '../../styles/screen.scss'",
      "import '../../styles/custom.css'",
      "console.log('engine-v2')"
    ].join('\n')
  )

  // Seed modern-css project
  fs.ensureDirSync(path.join(projectDir, 'content', '_assets', 'javascript', 'application'))
  fs.ensureDirSync(path.join(projectDir, 'content', '_assets', 'styles'))
  fs.writeFileSync(
    path.join(projectDir, 'content', '_assets', 'javascript', 'application', 'index.js'),
    "import '../../styles/application.scss'\n"
  )
  applyModernCssTheme(projectDir)

  // Simulate `quire update` calling syncEngineAssets
  quire.syncEngineAssets(engineDir, projectDir, { preserveCustomJs: true })

  const afterJs = fs.readFileSync(
    path.join(projectDir, 'content', '_assets', 'javascript', 'application', 'index.js'),
    'utf8'
  )
  t.true(afterJs.includes("import '../../styles/modern.css'"))
  t.true(afterJs.includes("console.log('engine-v2')"))
  t.false(afterJs.includes('.scss'))
})

test('Phase 8A detectDecoupledEngineCustomizations & backupDecoupledEngineDir protect local .quire-engine/ edits', (t) => {
  const dir = makeTempDir('quire-p8a-decoupled-bak-')
  t.teardown(() => fs.removeSync(dir))

  const engineDir = path.join(dir, '.quire-engine')
  const targetEngineDir = path.join(dir, '.quire-engine.tmp')
  fs.ensureDirSync(path.join(engineDir, '_layouts'))
  fs.ensureDirSync(path.join(engineDir, 'node_modules', 'dummy'))
  fs.ensureDirSync(path.join(targetEngineDir, '_layouts'))

  fs.writeFileSync(path.join(engineDir, '_layouts', 'base.11ty.js'), 'export default () => ""')
  fs.writeFileSync(path.join(targetEngineDir, '_layouts', 'base.11ty.js'), 'export default () => ""')
  fs.writeFileSync(path.join(engineDir, '_layouts', 'custom-exhibition.liquid'), '<section>Custom</section>')
  fs.writeFileSync(path.join(engineDir, 'node_modules', 'dummy', 'index.js'), '')

  const custom = detectDecoupledEngineCustomizations(dir, engineDir, targetEngineDir)
  t.is(custom.length, 1)
  t.is(custom[0].path, '.quire-engine/_layouts/custom-exhibition.liquid')

  const relBackup = backupDecoupledEngineDir(dir, engineDir)
  t.true(fs.existsSync(path.join(dir, relBackup, '.quire-engine', '_layouts', 'custom-exhibition.liquid')))
  t.false(fs.existsSync(path.join(dir, relBackup, '.quire-engine', 'node_modules')))
})
