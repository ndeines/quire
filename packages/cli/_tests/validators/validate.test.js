import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import {
  formatYamlParseError,
  validateContentPages,
  validateImagePaths
} from '../../src/validators/utils.js'
import yamlValidation from '../../src/validators/validate-yaml.js'

const makeTempProject = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-validate-test-'))
  fs.mkdirSync(path.join(dir, 'content', '_data'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'content', '_assets', 'images', 'figures'), { recursive: true })
  fs.mkdirSync(path.join(dir, '_layouts'), { recursive: true })
  fs.writeFileSync(path.join(dir, '_layouts', 'page.liquid'), '')
  fs.writeFileSync(path.join(dir, '_layouts', 'essay.liquid'), '')
  fs.writeFileSync(path.join(dir, '_layouts', 'cover.liquid'), '')
  fs.writeFileSync(path.join(dir, '_layouts', 'table-of-contents.11ty.js'), '')
  t.teardown(() => fs.rmSync(dir, { force: true, recursive: true }))
  return dir
}

test('formatYamlParseError reports 1-based line numbers and unquoted colon hint', (t) => {
  const dir = makeTempProject(t)
  const pubFile = path.join(dir, 'content', '_data', 'publication.yaml')
  const content = [
    '# Header comment',
    'title: Art: A Visual History'
  ].join('\n')
  fs.writeFileSync(pubFile, content)

  const err = t.throws(() => yamlValidation(pubFile, dir))
  t.regex(err.reason, /at line 2, column/, 'should report 1-based line 2 (not off-by-one line 1)')
  t.regex(err.reason, /wrapped in double quotes/, 'should give plain-English quoting hint for unquoted colon')
})

test('formatYamlParseError hints on curly quotes in YAML', (t) => {
  const content = 'title: “Curly Quoted”'
  const msg = formatYamlParseError('publication.yaml', content, {
    mark: { column: 7, line: 0 },
    reason: 'unexpected token'
  })
  t.regex(msg, /at line 1, column 8/)
  t.regex(msg, /straight quotes/)
})

test('objects.schema.json accepts both integer and string years and optional link', (t) => {
  const dir = makeTempProject(t)
  const objectsFile = path.join(dir, 'content', '_data', 'objects.yaml')
  fs.writeFileSync(objectsFile, [
    'object_filters:',
    '  - artist',
    '  - year',
    'object_card:',
    '  - title',
    'object_display_order:',
    '  - artist',
    '  - year',
    'object_list:',
    '  - id: "1"',
    '    title: "Historic Print"',
    '    year: 1936',
    '  - id: "2"',
    '    title: "Contemporary Print"',
    '    year: "2024"',
    '  - id: "3"',
    '    title: "Undated Work"',
    '    year: "circa 1993"',
    '    link: ""'
  ].join('\n'))

  let doc
  t.notThrows(() => {
    doc = yamlValidation(objectsFile, dir)
  })
  t.is(doc.object_list.length, 3)
})

test('validateImagePaths throws actionable error with figures/ subfolder hint', (t) => {
  const dir = makeTempProject(t)
  fs.writeFileSync(path.join(dir, 'content', '_assets', 'images', 'figures', 'photo.jpg'), 'fake')

  const doc = {
    figure_list: [
      { id: 'fig-1', src: 'photo.jpg' },
      { id: 'fig-remote', src: 'https://example.org/image.jpg' }
    ]
  }

  const err = t.throws(() => validateImagePaths(doc, 'figures.yaml', dir))
  t.regex(err.reason, /Figure "fig-1" source not found/)
  t.regex(err.reason, /try "figures\/photo\.jpg"/)
  t.notRegex(err.reason, /fig-remote/)
})

test('validateContentPages catches unknown layouts, missing contributor IDs, and allows empty image string', (t) => {
  const dir = makeTempProject(t)
  fs.writeFileSync(path.join(dir, 'content', 'index.md'), [
    '---',
    'title: Cover',
    'layout: cover',
    'image: ""',
    '---',
    'Hello world'
  ].join('\n'))

  fs.writeFileSync(path.join(dir, 'content', 'bad-page.md'), [
    '---',
    'title: Contents',
    'layout: contents',
    'contributor:',
    '  - id: jkeller',
    '---',
    'Body'
  ].join('\n'))

  const errors = validateContentPages(dir, {
    publication: { contributor: [{ id: 'evasquez' }] }
  })

  t.is(errors.length, 1, 'index.md with image: "" should pass, bad-page.md should fail')
  t.regex(errors[0].reason, /Unknown layout "contents"/)
  t.regex(errors[0].reason, /Contributor ID "jkeller" was not found/)
})
