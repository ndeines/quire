import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'ava'
import headFactory from '../_includes/components/head.js'
import { buildThemeCss } from '../_includes/components/theme-styles.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pkgRoot = path.resolve(__dirname, '..')

function createMockEleventyConfig () {
  const noop = () => ''
  return {
    getFilter: (name) => {
      if (name === 'removeHTML') return (s) => String(s || '')
      return noop
    },
    globalData: {
      application: { name: 'Quire', version: '1.0.0' },
      directoryConfig: { inputDir: path.join(pkgRoot, 'content') },
      publication: {
        description: { one_line: 'Test book' },
        publisher: [],
        contributor: [],
        subject: [],
        title: 'Test Publication'
      }
    }
  }
}

test('Phase 10 (Option 1): head.js omits canvas-panel script when needsCanvasPanel is false and includes it when true/omitted', (t) => {
  const renderHead = headFactory(createMockEleventyConfig())

  const withoutCanvas = renderHead({
    canonicalURL: 'https://example.org/essay/',
    layout: 'essay',
    needsCanvasPanel: false,
    title: 'Plain Essay'
  })
  t.false(withoutCanvas.includes('canvas-panel-web-components'))

  const withCanvas = renderHead({
    canonicalURL: 'https://example.org/catalogue/1/',
    layout: 'entry',
    needsCanvasPanel: true,
    title: 'Zoomable Plate'
  })
  t.true(withCanvas.includes('canvas-panel-web-components'))

  const legacyDefault = renderHead({
    canonicalURL: 'https://example.org/legacy/',
    layout: 'page',
    title: 'Legacy Caller'
  })
  t.true(legacyDefault.includes('canvas-panel-web-components'))
})

test('Phase 10 (Option 1 & Wave 2 Polish): base.11ty.js, canvas-panel.js, menu, navigation, and WebC include containment and polish fixes', (t) => {
  const baseLayout = fs.readFileSync(path.join(pkgRoot, '_layouts/base.11ty.js'), 'utf8')
  t.true(baseLayout.includes('needsCanvasPanel'))
  t.true(baseLayout.includes('data.canvas_panel === true'))
  t.true(baseLayout.includes('canvas-panel|image-service|sequence-panel'))

  const cpGlue = fs.readFileSync(path.join(pkgRoot, 'content/_assets/javascript/application/canvas-panel.js'), 'utf8')
  t.false(cpGlue.includes('setTimeout(regionTransition(), 500)'))
  t.true(cpGlue.includes('setTimeout(regionTransition, 500)'))
  t.true(cpGlue.includes('if (!zoomIn || !zoomOut) continue'))

  const menuIndex = fs.readFileSync(path.join(pkgRoot, '_includes/components/menu/index.js'), 'utf8')
  t.true(menuIndex.includes('@layer quire-fallback{'))

  const menuItem = fs.readFileSync(path.join(pkgRoot, '_includes/components/menu/item.js'), 'utf8')
  t.true(menuItem.includes('aria-current="page"'))

  const nav = fs.readFileSync(path.join(pkgRoot, '_includes/components/navigation.js'), 'utf8')
  t.false(nav.includes('tabindex="1"'))
  t.false(nav.includes('tabindex="2"'))
  t.true(nav.includes('quire-navbar-page-controls__label'))

  const filtersWebc = fs.readFileSync(path.join(pkgRoot, '_includes/components/object-filters/object-filters.webc'), 'utf8')
  t.true(filtersWebc.includes('var(--quire-accent-contrast-color, #ffffff)'))

  const cardWebc = fs.readFileSync(path.join(pkgRoot, '_includes/components/object-filters/object-card/object-card.webc'), 'utf8')
  t.true(cardWebc.includes('object-fit: contain;'))
})

test('Phase 10 (Wave 2 Polish): buildThemeCss emits --quire-accent-contrast-color and resets dark-mode print muted/border tokens', (t) => {
  const darkAmberCss = buildThemeCss({
    colors: {
      accent: '#e2a45b',
      background: '#121417',
      text: '#eceef2'
    }
  }, { forPrint: true })
  t.true(darkAmberCss.includes('--quire-accent-contrast-color: #111111;'))
  const printBlock = darkAmberCss.slice(darkAmberCss.indexOf('@media print'))
  t.true(printBlock.includes('--quire-muted-color: #444444; --quire-border-color: #cccccc;'))

  const darkAccentCss = buildThemeCss({
    colors: {
      accent: '#1b365d',
      background: '#ffffff',
      text: '#1f242b'
    }
  })
  t.true(darkAccentCss.includes('--quire-accent-contrast-color: #ffffff;'))
})
