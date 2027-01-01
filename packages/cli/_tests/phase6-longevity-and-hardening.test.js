import { applyArchetype } from '../src/lib/quire/archetypes.js'
import { backupLegacyEngineEntries, detectLegacyCustomizations } from '../src/commands/update.js'
import { checkForDuplicateIds, validateOutlinePaths } from '../src/validators/utils.js'
import { createStudioServer } from '../src/lib/studio/server.js'
import { execa } from 'execa'
import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import { resolveProjectPaths } from '../src/lib/11ty/paths.js'
import { resolveStaticPath } from '../src/lib/http/static.js'
import test from 'ava'
import yaml from 'js-yaml'
import yamlValidation from '../src/validators/validate-yaml.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CLI_BIN = path.resolve(__dirname, '..', 'bin', 'cli.js')

const makeTempDir = (t, prefix = 'quire-p6-') => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.teardown(() => fs.rmSync(dir, { force: true, recursive: true }))
  return dir
}

test('detectLegacyCustomizations and backupLegacyEngineEntries preserve customized legacy engine files', (t) => {
  const projectDir = makeTempDir(t, 'quire-p6-legacy-')
  const targetEngine = makeTempDir(t, 'quire-p6-engine-')

  // Baseline target engine
  fs.ensureDirSync(path.join(targetEngine, '_layouts'))
  fs.ensureDirSync(path.join(targetEngine, '_includes', 'components'))
  fs.ensureDirSync(path.join(targetEngine, 'content', '_computed'))
  fs.writeFileSync(path.join(targetEngine, '_layouts', 'essay.liquid'), 'BASE ESSAY\n')
  fs.writeFileSync(path.join(targetEngine, 'content', '_computed', 'eleventyComputed.js'), 'export default {}\n')
  fs.writeFileSync(path.join(targetEngine, 'package.json'), JSON.stringify({
    name: '@thegetty/quire-11ty',
    scripts: { build: 'eleventy' },
    dependencies: { bulma: '^0.9.3' }
  }))

  // Customized legacy project
  fs.ensureDirSync(path.join(projectDir, '_layouts'))
  fs.ensureDirSync(path.join(projectDir, '_includes', 'components'))
  fs.ensureDirSync(path.join(projectDir, 'content', '_computed'))
  fs.writeFileSync(path.join(projectDir, '_layouts', 'essay.liquid'), 'BASE ESSAY\n<!-- CUSTOM CURATOR -->\n')
  fs.writeFileSync(path.join(projectDir, '_includes', 'components', 'custom-colophon.js'), 'export default () => ""\n')
  fs.writeFileSync(path.join(projectDir, 'content', '_computed', 'eleventyComputed.js'), 'export default { custom: true }\n')
  fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({
    name: 'legacy-book',
    scripts: { build: 'eleventy', 'deploy-museum': 'echo custom' },
    dependencies: { bulma: '^0.9.3' }
  }))

  const custom = detectLegacyCustomizations(projectDir, targetEngine)
  const paths = custom.map((c) => c.path)
  t.true(paths.includes('_layouts/essay.liquid'))
  t.true(paths.includes('_includes/components/custom-colophon.js'))
  t.true(paths.includes('content/_computed/eleventyComputed.js'))
  t.true(paths.includes('package.json'))

  const relBackup = backupLegacyEngineEntries(projectDir)
  t.truthy(relBackup)
  t.true(relBackup.startsWith('.quire-migration-backup/'))
  t.true(fs.existsSync(path.join(projectDir, relBackup, '_layouts', 'essay.liquid')))
  t.true(fs.existsSync(path.join(projectDir, relBackup, '_includes', 'components', 'custom-colophon.js')))
  t.true(fs.existsSync(path.join(projectDir, relBackup, 'content', '_computed', 'eleventyComputed.js')))
  t.true(fs.existsSync(path.join(projectDir, relBackup, 'package.json')))
})

test('quire info is strictly read-only on legacy plain-text .quire and never prints starter undefined', async (t) => {
  const dir = makeTempDir(t, 'quire-p6-info-')
  fs.writeFileSync(path.join(dir, '.quire'), '1.0.0-rc.5\n', 'utf8')

  const { exitCode, stdout } = await execa(process.execPath, [CLI_BIN, 'info'], {
    cwd: dir,
    reject: false
  })

  t.is(exitCode, 0)
  t.is(fs.readFileSync(path.join(dir, '.quire'), 'utf8'), '1.0.0-rc.5\n', '.quire must not be overwritten')
  t.true(stdout.includes('quire-11ty 1.0.0-rc.5'))
  t.true(stdout.includes('starter not recorded'))
  t.false(stdout.includes('starter undefined'))
})

test('reconciled CLI schemas align with 11ty runtime contracts', (t) => {
  const dir = makeTempDir(t, 'quire-p6-schemas-')
  const dataDir = path.join(dir, 'content', '_data')
  fs.ensureDirSync(dataDir)

  // 1. publication.yaml: invalid url must fail; valid institutional full_name contributor + Date revision_history + optional subtitle must pass
  const pubPath = path.join(dataDir, 'publication.yaml')
  fs.writeFileSync(pubPath, yaml.dump({
    url: 'not-a-valid-url',
    title: 'Test',
    description: { full: 'Desc' },
    pub_date: '2025-01-01',
    language: 'en',
    pub_type: 'book',
    publisher: [{ name: 'Press' }],
    contributor: [{ id: 'inst', type: 'primary', full_name: 'Museum Press' }],
    copyright: '© 2025',
    license: { name: 'CC BY 4.0' }
  }))
  const badUrlErr = t.throws(() => yamlValidation(pubPath, dir))
  t.regex(badUrlErr.reason, /uri/i)

  fs.writeFileSync(pubPath, [
    'url: https://example.org/book/',
    'title: Institutional Monograph',
    'description:',
    '  full: Description text',
    'pub_date: 2025-05-01',
    'language: en',
    'pub_type: book',
    'publisher:',
    '  - name: Museum Press',
    'contributor:',
    '  - id: inst',
    '    type: primary',
    '    full_name: Getty Publications',
    '    role: edt',
    'copyright: "© 2025"',
    'license:',
    '  name: CC BY 4.0',
    'revision_history:',
    '  - date: 2025-06-01',
    '    summary: First revision'
  ].join('\n'))
  t.notThrows(() => yamlValidation(pubPath, dir))

  // 2. config.yaml: partial legacy config missing epub/pdf + expanded bylineFormat + null googleId
  const cfgPath = path.join(dataDir, 'config.yaml')
  fs.writeFileSync(cfgPath, yaml.dump({
    analytics: { googleId: null },
    bylineFormat: 'bio',
    pdf: {
      pagePDF: {
        accessLinks: [{ header: null, footer: true, label: 'PDF' }],
        coverPage: true,
        output: false
      }
    }
  }))
  t.notThrows(() => yamlValidation(cfgPath, dir))

  // 3. figures.yaml: video/vimeo media types, optional annotation input, text-only annotation without src
  const figPath = path.join(dataDir, 'figures.yaml')
  fs.writeFileSync(figPath, yaml.dump({
    figure_list: [
      { id: 'vid-1', media_type: 'vimeo', media_id: 123456 },
      { id: 'vid-2', media_type: 'video', src: 'https://example.org/clip.mp4' },
      {
        id: 3,
        src: 'https://example.org/painting.jpg',
        annotations: [
          {
            items: [{ text: 'Text-only annotation without src', region: '0,0,100,100' }]
          }
        ]
      }
    ]
  }))
  t.notThrows(() => yamlValidation(figPath, dir))

  // 4. objects.yaml: object_filters: false, numeric id, nullable artist/year, inline figure without id
  const objPath = path.join(dataDir, 'objects.yaml')
  fs.writeFileSync(objPath, yaml.dump({
    object_filters: false,
    object_list: [
      {
        id: 101,
        title: 'Untitled Vessel',
        artist: null,
        year: null,
        link: '/catalogue/101/',
        figure: [{ src: 'https://example.org/vessel.jpg' }]
      }
    ]
  }))
  t.notThrows(() => yamlValidation(objPath, dir))

  // 5. references.yaml: short and sort_as
  const refPath = path.join(dataDir, 'references.yaml')
  fs.writeFileSync(refPath, yaml.dump({
    entries: [
      { id: 'Smith 2024', short: 'Smith 2024', sort_as: 'Smith, A.', full: 'A. Smith, *Art*, 2024.' }
    ]
  }))
  t.notThrows(() => yamlValidation(refPath, dir))
})

test('validateOutlinePaths catches alias duplicates and checkForDuplicateIds catches missing IDs', (t) => {
  const dir = makeTempDir(t, 'quire-p6-val-')
  fs.ensureDirSync(path.join(dir, 'content'))
  fs.writeFileSync(path.join(dir, 'content', 'about.md'), '---\ntitle: About\n---\n')

  const dupOutlineErr = t.throws(
    () => validateOutlinePaths({ pages: ['about', 'about.md'] }, 'outline.yaml', dir)
  )
  t.regex(dupOutlineErr.reason, /Duplicate page entry/)

  const missingIdErr = t.throws(
    () => checkForDuplicateIds({ figure_list: [{ id: 'fig-1' }, { src: 'missing-id.jpg' }] }, 'figures.yaml')
  )
  t.regex(missingIdErr.reason, /missing required "id"/i)
})

test('resolveStaticPath returns null on malformed percent-encoding and resolveProjectPaths handles decoupled projects', (t) => {
  const dir = makeTempDir(t, 'quire-p6-paths-')
  fs.ensureDirSync(path.join(dir, '_site'))
  fs.writeFileSync(path.join(dir, '_site', 'index.html'), '<h1>Hi</h1>')

  t.is(resolveStaticPath(path.join(dir, '_site'), '/%ZZ'), null)
  t.truthy(resolveStaticPath(path.join(dir, '_site'), '/'))

  fs.ensureDirSync(path.join(dir, '.quire-engine'))
  fs.writeFileSync(path.join(dir, '.quire-engine', '.eleventy.js'), 'export default () => {}')
  const resolved = resolveProjectPaths(dir)
  t.true(resolved.isDecoupled)
  t.is(resolved.eleventyRoot, path.join(dir, '.quire-engine'))
})

test('applyArchetype scaffolds singular subject type "keyword"', (t) => {
  const dir = makeTempDir(t, 'quire-p6-arch-')
  fs.ensureDirSync(path.join(dir, 'content', '_data'))
  fs.ensureDirSync(path.join(dir, 'content', '_assets', 'images'))
  applyArchetype(dir, { author: 'Ada Lovelace', template: 'monograph', title: 'Notes' })
  const pub = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'publication.yaml'), 'utf8'))
  t.is(pub.subject[0].type, 'keyword')
})

test('Studio API preserves references short/sort_as, contributor extra fields, extensionless outline, and cwd-independent POST /api/objects', async (t) => {
  const dir = makeTempDir(t, 'quire-p6-studio-')
  const dataDir = path.join(dir, 'content', '_data')
  fs.ensureDirSync(dataDir)
  fs.ensureDirSync(path.join(dir, 'content', '_assets', 'images', 'figures'))
  fs.writeFileSync(path.join(dir, 'content', '_assets', 'images', 'cover.png'), 'png')
  fs.writeFileSync(path.join(dir, 'content', 'about.md'), '---\ntitle: About\norder: 10\n---\n')
  fs.writeFileSync(path.join(dataDir, 'outline.yaml'), 'pages:\n  - about\n')
  fs.writeFileSync(path.join(dataDir, 'publication.yaml'), yaml.dump({
    url: 'https://example.org/book/',
    title: 'Book',
    subtitle: 'Sub',
    description: { full: 'Desc' },
    pub_date: '2025-01-01',
    language: 'en',
    pub_type: 'book',
    publisher: [{ name: 'Press' }],
    contributor: [{ id: 'jdoe', type: 'primary', first_name: 'Jane', last_name: 'Doe', role: 'edt', url: 'https://example.org/jdoe' }],
    copyright: '© 2025',
    license: { name: 'CC BY 4.0' },
    promo_image: 'cover.png'
  }))
  fs.writeFileSync(path.join(dataDir, 'references.yaml'), yaml.dump({
    entries: [{ id: 'Ref 2024', short: 'Ref24', sort_as: 'Ref, 2024', full: 'Original full text' }]
  }))
  fs.writeFileSync(path.join(dataDir, 'objects.yaml'), yaml.dump({
    object_card: ['title'],
    object_display_order: ['title'],
    object_filters: ['artist'],
    object_list: []
  }))
  fs.writeFileSync(path.join(dataDir, 'figures.yaml'), yaml.dump({ figure_list: [] }))

  const server = createStudioServer(dir)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const baseUrl = `http://127.0.0.1:${port}`
  t.teardown(() => new Promise((resolve) => server.close(resolve)))

  // 1. Extensionless outline entry ("about") resolves to about.md
  const outlineRes = await fetch(`${baseUrl}/api/outline`).then((r) => r.json())
  t.true(outlineRes.pages.some((p) => p.path === 'about.md'))

  // 2. PUT /api/references preserves short and sort_as
  const refRes = await fetch(`${baseUrl}/api/references`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'Ref 2024', full: 'Updated full text' })
  }).then((r) => r.json())
  t.true(refRes.ok)
  const savedRefs = yaml.load(fs.readFileSync(path.join(dataDir, 'references.yaml'), 'utf8'))
  t.is(savedRefs.entries[0].short, 'Ref24')
  t.is(savedRefs.entries[0].sort_as, 'Ref, 2024')

  // 3. PUT /api/publication preserves contributor role & url
  const pubRes = await fetch(`${baseUrl}/api/publication`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contributors: [{ id: 'jdoe', type: 'primary', first_name: 'Jane', last_name: 'Doe', title: 'Curator' }]
    })
  }).then((r) => r.json())
  t.true(pubRes.ok)
  const savedPub = yaml.load(fs.readFileSync(path.join(dataDir, 'publication.yaml'), 'utf8'))
  t.is(savedPub.contributor[0].role, 'edt')
  t.is(savedPub.contributor[0].url, 'https://example.org/jdoe')

  // 4. POST /api/objects writes clean relative path in outline.yaml even when process.cwd() !== dir
  const objRes = await fetch(`${baseUrl}/api/objects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: '1', title: 'Bronze Bowl', artist: 'Unknown', year: '1900' })
  }).then((r) => r.json())
  t.true(objRes.ok)
  const savedOutline = yaml.load(fs.readFileSync(path.join(dataDir, 'outline.yaml'), 'utf8'))
  t.true(savedOutline.pages.includes('catalogue/1.md'))
  t.false(savedOutline.pages.some((p) => String(p).includes('..')))
})
