import { DEFAULT_CONFIG, mergeConfigDefaults } from '../_plugins/globalData/defaults.js'
import chalkFactory from '../_lib/chalk/index.js'
import { getSassOptions } from '../_lib/sass/index.js'
import manifestFactory from '../_plugins/transforms/outputs/epub/manifest.js'
import parserFactory from '../_plugins/globalData/parser.js'
import refShortcode from '../_plugins/shortcodes/ref.js'
import test from 'ava'
import { validateUserConfig } from '../_plugins/globalData/validator.js'

test('mergeConfigDefaults and validateUserConfig backfill missing legacy config sections', (t) => {
  const legacyConfig = {
    pageTitle: { labelDivider: ' — ' },
    searchEnabled: false
  }
  const merged = validateUserConfig('config', legacyConfig)

  t.is(merged.epub.outputDir, DEFAULT_CONFIG.epub.outputDir)
  t.is(merged.pdf.filename, DEFAULT_CONFIG.pdf.filename)
  t.is(merged.pdf.pagePDF.output, false)
  t.is(merged.pageTitle.labelDivider, ' — ')
  t.is(merged.searchEnabled, false)
})

test('validateUserConfig includes formatted AJV error details when config.yaml is invalid', (t) => {
  const badConfig = {
    pdf: {
      filename: 'publication',
      outputDir: '/_assets/downloads',
      pagePDF: {
        accessLinks: [],
        coverPage: true,
        output: 'not-a-boolean'
      },
      publicationPDF: { output: true }
    }
  }

  const err = t.throws(() => validateUserConfig('config', badConfig))
  t.regex(err.message, /config\.yaml does not match the expected format:.*must be boolean/)
})

test('globalData parser throws on parse errors instead of returning undefined', (t) => {
  const fakeEleventyConfig = {
    dataExtensions: new Map([
      ['yaml', {
        options: { read: false },
        parser: () => { throw new Error('bad YAML indentation') }
      }]
    ])
  }
  const parse = parserFactory(fakeEleventyConfig)
  const err = t.throws(() => parse('/fake/content/_data/theme.yaml'))
  t.regex(err.message, /bad YAML indentation/)
})

test('epub manifest reads canonical identifier.isbn, publisher, reading_line and survives missing cover figure', (t) => {
  const fakeEleventyConfig = {
    getFilter: (name) => {
      if (name === 'getFigureMedia') return () => undefined
      if (name === 'removeHTML') return (s) => s
      if (name === 'sortByKeys') return () => () => 0
      return () => ''
    },
    globalData: {
      config: { accessibilityMetadata: {} },
      epub: { assets: [], readingOrder: [] },
      publication: {
        title: 'Museum Monograph',
        subtitle: 'A Study',
        reading_line: 'Volume I',
        description: { full: 'Full description' },
        identifier: { isbn: '978-1-60606-000-0' },
        publisher: [{ name: 'Getty Publications', location: 'Los Angeles' }],
        pub_date: '2025-01-15',
        language: 'en',
        copyright: '© 2025'
      }
    }
  }

  const manifest = manifestFactory(fakeEleventyConfig)
  t.is(manifest.id, '978-1-60606-000-0')
  t.deepEqual(manifest.publisher, ['Getty Publications, Los Angeles'])
  t.is(manifest.title, 'Museum Monograph: A Study Volume I')
  t.false(manifest.resources.some((r) => r.rel === 'cover-image'))
})

test('ref shortcode returns empty string instead of throwing when figure ID is missing', (t) => {
  const fakeEleventyConfig = {
    getFilter: (name) => {
      if (name === 'getFigureMedia') return () => undefined
      if (name === 'markdownify') return (s) => s
      return () => ''
    },
    globalData: { config: { ref: { sequenceTransition: 30 } } }
  }
  const renderRef = refShortcode(fakeEleventyConfig)
  t.is(renderRef({ fig: 'does-not-exist' }), '')
})

test('getSassOptions returns shared modern-compiler configuration', (t) => {
  const opts = getSassOptions()
  t.is(opts.api, 'modern-compiler')
  t.true(Array.isArray(opts.loadPaths) && opts.loadPaths.length >= 2)
  t.true(opts.silenceDeprecations.includes('import'))
})

test('mergeConfigDefaults replaces null plain-object sections with defaults without clobbering user booleans', (t) => {
  const merged = mergeConfigDefaults(DEFAULT_CONFIG, { pdf: null, searchEnabled: false })
  t.is(merged.pdf.filename, 'publication')
  t.is(merged.searchEnabled, false)
})

test('chalkFactory gracefully falls back to default info level on empty-string loglevel', (t) => {
  t.notThrows(() => chalkFactory('Phase6:EmptyLevel', ''))
  t.notThrows(() => chalkFactory('Phase6:NullLevel', null))
  t.notThrows(() => chalkFactory('Phase6:TraceLevel', 0))
})
