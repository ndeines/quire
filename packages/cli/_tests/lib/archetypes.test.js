import { applyArchetype, parseAuthorName, slugifyName } from '../../src/lib/quire/archetypes.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import { validateContentPages } from '../../src/validators/utils.js'
import yaml from 'js-yaml'
import yamlValidation from '../../src/validators/validate-yaml.js'

const makeStarterFixture = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-archetype-test-'))
  fs.mkdirSync(path.join(dir, 'content', '_data'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'content', 'catalogue'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'content', '_assets', 'images', 'figures'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'content', '_assets', 'images', 'contributors'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'content', '_assets', 'images', 'icons'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'content', '_assets', 'tables'), { recursive: true })
  fs.mkdirSync(path.join(dir, '_layouts'), { recursive: true })

  for (const layout of ['base.11ty.js', 'cover.liquid', 'page.liquid', 'essay.liquid', 'entry.liquid', 'objects-page.webc', 'table-of-contents.11ty.js', 'bibliography.liquid']) {
    fs.writeFileSync(path.join(dir, '_layouts', layout), '')
  }

  // Structural files that MUST survive demo stripping
  fs.writeFileSync(path.join(dir, 'content', 'contents.md'), '---\ntitle: Contents\nlayout: table-of-contents\norder: 6\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'bibliography.md'), '---\ntitle: Bibliography\nlayout: bibliography\norder: 500\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'contributors.md'), '---\ntitle: Contributors\nlayout: page\norder: 501\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'pdf-epub-title.md'), '---\ntitle: Title Page\nlayout: base.11ty.js\n---\n')
  fs.writeFileSync(path.join(dir, 'content', '_data', 'layout.yaml'), '\'base.11ty.js\'\n')
  fs.writeFileSync(path.join(dir, 'content', '_data', 'config.yaml'), 'epub:\n  defaultCoverImage: \'static-cover.jpg\'\n  outputDir: \'_epub\'\n')
  fs.writeFileSync(path.join(dir, 'content', '_assets', 'images', 'icons', 'favicon.ico'), 'ico')

  // Demo files that MUST be stripped
  fs.writeFileSync(path.join(dir, 'content', 'intro.md'), 'demo intro')
  fs.writeFileSync(path.join(dir, 'content', 'essay.md'), 'demo essay')
  fs.writeFileSync(path.join(dir, 'content', 'catalogue', '1.md'), 'demo cat 1')
  fs.writeFileSync(path.join(dir, 'content', '_data', 'mapdata.geojson'), '{}')
  fs.writeFileSync(path.join(dir, 'content', '_assets', 'images', 'logo-getty.png'), 'png')
  fs.writeFileSync(path.join(dir, 'content', '_assets', 'images', 'static-cover.jpg'), 'jpg')
  fs.writeFileSync(path.join(dir, 'content', '_assets', 'images', 'figures', 'lange.jpg'), 'jpg')
  fs.writeFileSync(path.join(dir, 'content', '_assets', 'tables', 'evans-works.html'), '<table></table>')

  t.teardown(() => fs.rmSync(dir, { force: true, recursive: true }))
  return dir
}

const validateAllProjectFiles = (t, dir) => {
  const dataDir = path.join(dir, 'content', '_data')
  const parsed = {}
  for (const file of fs.readdirSync(dataDir).filter((f) => f.endsWith('.yaml') && f !== 'config.yaml')) {
    const full = path.join(dataDir, file)
    let doc
    t.notThrows(() => {
      doc = yamlValidation(full, dir)
    }, `Expected ${file} to validate cleanly`)
    parsed[path.basename(file, '.yaml')] = doc
  }
  const configText = fs.readFileSync(path.join(dataDir, 'config.yaml'), 'utf8')
  t.regex(configText, /cover-placeholder\.png/, 'config.yaml should point defaultCoverImage to neutral placeholder')

  const pageErrors = validateContentPages(dir, parsed)
  t.deepEqual(pageErrors, [], 'All generated pages should pass frontmatter validation')
}

test('slugifyName and parseAuthorName handle punctuation and colons cleanly', (t) => {
  t.is(slugifyName('Desert Light: Southwest Photography'), 'desert-light-southwest-photography')
  t.is(slugifyName('   '), 'my-publication')

  const author = parseAuthorName('Elena Vasquez')
  t.deepEqual(author, { first_name: 'Elena', id: 'evasquez', last_name: 'Vasquez' })
})

test('applyArchetype("blank") strips demo content, preserves structural files, and passes validation', (t) => {
  const dir = makeStarterFixture(t)
  applyArchetype(dir, {
    author: 'Elena Vasquez',
    subtitle: 'A Clean Test Book',
    template: 'blank',
    title: 'Desert Light: Southwest Photography'
  })

  t.false(fs.existsSync(path.join(dir, 'content', 'essay.md')))
  t.false(fs.existsSync(path.join(dir, 'content', 'catalogue')))
  t.false(fs.existsSync(path.join(dir, 'content', '_assets', 'images', 'logo-getty.png')))
  t.false(fs.existsSync(path.join(dir, 'content', '_data', 'mapdata.geojson')))

  // Structural files preserved
  t.true(fs.existsSync(path.join(dir, 'content', 'pdf-epub-title.md')))
  t.true(fs.existsSync(path.join(dir, 'content', '_data', 'layout.yaml')))
  t.true(fs.existsSync(path.join(dir, 'content', '_assets', 'images', 'icons', 'favicon.ico')))
  t.true(fs.existsSync(path.join(dir, 'content', 'chapter-1.md')))

  const pub = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'publication.yaml'), 'utf8'))
  t.is(pub.title, 'Desert Light: Southwest Photography')
  t.is(pub.contributor[0].id, 'evasquez')

  validateAllProjectFiles(t, dir)
})

test('applyArchetype("monograph") generates essay with citation and passes validation', (t) => {
  const dir = makeStarterFixture(t)
  applyArchetype(dir, {
    author: 'Marcus Chen',
    template: 'monograph',
    title: 'Modernist Essays'
  })

  t.true(fs.existsSync(path.join(dir, 'content', 'essay-1.md')))
  const refs = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'references.yaml'), 'utf8'))
  t.is(refs.entries.length, 1)

  validateAllProjectFiles(t, dir)
})

test('applyArchetype("catalogue") generates sample artwork entry and passes validation', (t) => {
  const dir = makeStarterFixture(t)
  applyArchetype(dir, {
    author: 'Elena Vasquez',
    template: 'catalogue',
    title: 'Desert Light'
  })

  t.true(fs.existsSync(path.join(dir, 'content', 'catalogue', 'index.md')))
  t.true(fs.existsSync(path.join(dir, 'content', 'catalogue', '1.md')))
  t.true(fs.existsSync(path.join(dir, 'content', '_assets', 'images', 'figures', 'sample-work.png')))

  validateAllProjectFiles(t, dir)
})

test('applyArchetype throws a clear error for unknown template names', (t) => {
  const dir = makeStarterFixture(t)
  const err = t.throws(() => applyArchetype(dir, { template: 'magazine' }))
  t.regex(err.message, /Unknown template "magazine"/)
})
