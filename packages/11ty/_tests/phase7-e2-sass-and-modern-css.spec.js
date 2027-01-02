import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import { fileURLToPath } from 'node:url'
import * as sass from 'sass'
import { getSassOptions } from '../_lib/sass/index.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ELEVENTY_DIR = path.resolve(__dirname, '..')

test('E2 Option C: packages/11ty pins sass strictly below 2.0.0 to protect legacy @import books', (t) => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ELEVENTY_DIR, 'package.json'), 'utf8'))
  const sassRange = pkg.devDependencies.sass
  t.truthy(sassRange)
  t.true(sassRange.includes('<2.0.0'), `Expected explicit <2.0.0 ceiling on sass, got "${sassRange}"`)
})

test('E2 Option C: legacy @import Sass files still compile cleanly with silenced deprecations', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-e2-legacy-sass-'))
  t.teardown(() => fs.removeSync(tmpDir))

  fs.writeFileSync(path.join(tmpDir, '_vars.scss'), '$ink: #222222;')
  const entry = path.join(tmpDir, 'legacy.scss')
  fs.writeFileSync(entry, '@import "vars";\nbody { color: $ink; }\n')

  const result = sass.compile(entry, getSassOptions())
  t.true(result.css.includes('#222222'))
})

test('E2 Option C: pdf/write.js, epub/index.js, and lightbox/styles.js support zero-Sass plain CSS', (t) => {
  const pdfWriteSrc = fs.readFileSync(
    path.join(ELEVENTY_DIR, '_plugins', 'transforms', 'outputs', 'pdf', 'write.js'),
    'utf8'
  )
  const epubIndexSrc = fs.readFileSync(
    path.join(ELEVENTY_DIR, '_plugins', 'transforms', 'outputs', 'epub', 'index.js'),
    'utf8'
  )
  const lightboxStylesSrc = fs.readFileSync(
    path.join(ELEVENTY_DIR, '_includes', 'components', 'lightbox', 'styles.js'),
    'utf8'
  )

  t.true(pdfWriteSrc.includes('modern.css'))
  t.true(epubIndexSrc.includes('epub.css'))
  t.true(lightboxStylesSrc.includes('q-lightbox.css'))
})
