import { addArtwork, addPage, getNextOrder } from '../../src/lib/quire/content-helpers.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import { validateContentPages } from '../../src/validators/utils.js'
import yaml from 'js-yaml'
import yamlValidation from '../../src/validators/validate-yaml.js'

const makeProject = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-add-test-'))
  fs.mkdirSync(path.join(dir, 'content', '_data'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'content', 'catalogue'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'content', '_assets', 'images', 'figures'), { recursive: true })
  fs.mkdirSync(path.join(dir, '_layouts'), { recursive: true })
  for (const layout of ['page.liquid', 'essay.liquid', 'entry.liquid', 'objects-page.webc']) {
    fs.writeFileSync(path.join(dir, '_layouts', layout), '')
  }

  fs.writeFileSync(path.join(dir, 'content', 'intro.md'), '---\ntitle: "Intro"\nlayout: page\norder: 10\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'about.md'), '---\ntitle: "About"\nlayout: page\norder: 503\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'catalogue', '1.md'), '---\ntitle: "Work 1"\nlayout: entry\norder: 101\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'catalogue', '2.md'), '---\ntitle: "Work 2"\nlayout: entry\norder: 103\n---\n')

  fs.writeFileSync(path.join(dir, 'content', '_data', 'figures.yaml'), 'figure_list: []\n')
  fs.writeFileSync(path.join(dir, 'content', '_data', 'objects.yaml'), 'object_filters: [artist, year]\nobject_card: [title]\nobject_display_order: [artist, year]\nobject_list: []\n')

  t.teardown(() => fs.rmSync(dir, { force: true, recursive: true }))
  return dir
}

test('getNextOrder selects non-colliding body and catalogue orders', (t) => {
  const dir = makeProject(t)
  t.is(getNextOrder(dir), 20, 'should place body pages after highest body order (< 400)')
  t.is(getNextOrder(dir, 'catalogue'), 104, 'should place catalogue entry after max catalogue order (103)')
})

test('addPage creates quoted frontmatter with colons and prevents accidental overwrite', (t) => {
  const dir = makeProject(t)
  const created = addPage(dir, {
    layout: 'essay',
    title: 'Light & Shadow: Chapter Two'
  })

  t.is(created.relativePath, path.join('content', 'light-shadow-chapter-two.md'))
  t.is(created.order, 20)

  const pageErrors = validateContentPages(dir, {})
  t.deepEqual(pageErrors, [])

  const dupErr = t.throws(() => addPage(dir, { title: 'Light & Shadow: Chapter Two' }))
  t.regex(dupErr.message, /already exists/)
})

test('addArtwork atomically syncs image, figures.yaml, objects.yaml, and catalogue entry', (t) => {
  const dir = makeProject(t)
  const sourceImage = path.join(dir, 'mesa.jpg')
  fs.writeFileSync(sourceImage, 'fake-jpeg-bytes')

  const result = addArtwork(dir, {
    artist: 'Marisol Otero',
    dimensions: '60 × 90 cm',
    imagePath: sourceImage,
    location: 'Southwest Museum of Art',
    medium: 'Gelatin silver print',
    title: 'Mesa at Dusk: Taos',
    year: '2024'
  })

  t.is(result.objectId, '3', 'should skip existing catalogue/1.md and 2.md')
  t.is(result.figureId, 'cat-3')
  t.is(result.order, 104)
  t.true(result.createdIndex, 'should create catalogue/index.md when absent')
  t.true(fs.existsSync(path.join(dir, 'content', '_assets', 'images', 'figures', 'mesa.jpg')))
  t.true(fs.existsSync(path.join(dir, 'content', 'catalogue', '3.md')))

  const figures = yamlValidation(path.join(dir, 'content', '_data', 'figures.yaml'), dir)
  const objects = yamlValidation(path.join(dir, 'content', '_data', 'objects.yaml'), dir)
  t.is(figures.figure_list[0].id, 'cat-3')
  t.is(objects.object_list[0].year, 2024)

  const pageErrors = validateContentPages(dir, { figures, objects })
  t.deepEqual(pageErrors, [])

  // Adding a second artwork with non-numeric year should get unique IDs & order 105
  const second = addArtwork(dir, {
    artist: 'Anonymous',
    title: 'Canyon Study',
    year: 'circa 1936'
  })
  t.is(second.objectId, '4')
  t.is(second.figureId, 'cat-4')
  t.is(second.order, 105)

  const updatedObjects = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'objects.yaml'), 'utf8'))
  t.is(updatedObjects.object_list[1].year, 'circa 1936')
})

test('addArtwork populates empty object_card, object_display_order, and object_filters on blank projects', (t) => {
  const dir = makeProject(t)
  fs.writeFileSync(
    path.join(dir, 'content', '_data', 'objects.yaml'),
    'object_filters: []\nobject_card: []\nobject_display_order: []\nobject_list: []\n'
  )

  addArtwork(dir, {
    artist: 'Marisol Otero',
    title: 'Desert Study',
    year: 2024
  })

  const objects = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'objects.yaml'), 'utf8'))
  t.deepEqual(objects.object_filters, ['artist', 'year'])
  t.deepEqual(objects.object_card, ['thumbnail', 'title', 'artist', 'year'])
  t.deepEqual(objects.object_display_order, ['artist', 'year', 'medium', 'dimensions', 'location'])
})
