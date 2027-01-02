import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'ava'
import {
  buildThemeCss,
  hexRelativeLuminance
} from '../_includes/components/theme-styles.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pkgRoot = path.resolve(__dirname, '..')

test('Phase 9A (C4): hexRelativeLuminance computes WCAG luminance and guards dark-mode Print PDF contrast', (t) => {
  t.true(hexRelativeLuminance('#ffffff') > 0.99)
  t.true(hexRelativeLuminance('#000000') < 0.01)
  t.true(hexRelativeLuminance('#eceef2') > 0.8)
  t.true(hexRelativeLuminance('#121417') < 0.02)
  t.is(hexRelativeLuminance('rgb(20, 20, 20)'), null)

  // Dark-mode web theme without explicit print colors must NOT print light gray text onto white paper
  const css = buildThemeCss({
    colors: {
      accent: '#d4a373',
      background: '#121417',
      secondary_background: '#1b1e23',
      text: '#eceef2'
    }
  }, { forPrint: true })

  t.true(css.includes('color-scheme: dark;'))
  t.true(css.includes('@media screen { .quire .quire-page__content a,'))
  t.true(css.includes('--quire-border-color: color-mix(in srgb, #eceef2 18%, #121417);'))
  t.true(css.includes('--quire-muted-color: color-mix(in srgb, #eceef2 68%, #121417);'))

  const printSection = css.slice(css.indexOf('@media print'))
  t.true(printSection.includes('color: #111111;'))
  t.true(printSection.includes('color: #222222;'))
  t.false(printSection.includes('color: #eceef2;'))
  t.false(printSection.includes('color: #d4a373;'))

  // Explicit print.text_color / print.accent_color overrides are always honored
  const explicitCss = buildThemeCss({
    colors: { accent: '#d4a373', background: '#121417', text: '#eceef2' },
    print: { accent_color: '#442200', text_color: '#1f1f1f' }
  }, { forPrint: true })
  const explicitPrint = explicitCss.slice(explicitCss.indexOf('@media print'))
  t.true(explicitPrint.includes('color: #1f1f1f;'))
  t.true(explicitPrint.includes('color: #442200;'))
})

test('Phase 9A (C2): buildThemeCss excludes cover hero H1 from body text color cascade and supports cover_text/border/muted', (t) => {
  const css = buildThemeCss({
    colors: {
      background: '#ffffff',
      border: '#d0ccc4',
      cover_end: '#426178',
      cover_start: '#1f3344',
      cover_text: '#fdfcf8',
      muted: '#595652',
      text: '#1c1a17'
    }
  })

  t.true(css.includes('.quire .quire-page:not(.quire-cover) h1'))
  t.false(css.includes('.quire .quire-page h1 { color: #1c1a17;'))
  t.true(css.includes('--quire-cover-text-color: #fdfcf8;'))
  t.true(css.includes('--quire-border-color: #d0ccc4;'))
  t.true(css.includes('--quire-muted-color: #595652;'))
})

test('Phase 9A (C1, C3, C5, C6, C7): 11ty templates & WebC components include accessibility, SVG, lightbox, and token fixes', (t) => {
  const baseLayout = fs.readFileSync(path.join(pkgRoot, '_layouts/base.11ty.js'), 'utf8')
  t.true(baseLayout.includes('<main id="main"'))

  const navComponent = fs.readFileSync(path.join(pkgRoot, '_includes/components/navigation.js'), 'utf8')
  t.true(navComponent.includes('aria-expanded="false"'))
  t.true(navComponent.includes('aria-controls="site-menu"'))

  const iconComponent = fs.readFileSync(path.join(pkgRoot, '_includes/components/icon.js'), 'utf8')
  t.true(iconComponent.includes('class="quire-icon"'))
  t.true(iconComponent.includes('width="1em" height="1em"'))

  const filtersWebc = fs.readFileSync(path.join(pkgRoot, '_includes/components/object-filters/object-filters.webc'), 'utf8')
  t.false(filtersWebc.includes('</option>;'))
  t.true(filtersWebc.includes('var(--quire-secondary-background-color'))
  t.true(filtersWebc.includes('.object-filters__button--primary'))

  const catalogWebc = fs.readFileSync(path.join(pkgRoot, '_includes/components/object-filters/objects-catalog.webc'), 'utf8')
  t.false(catalogWebc.includes('.object-cards: margin: 0;'))
  t.true(catalogWebc.includes('.object-cards {'))

  const imageWebc = fs.readFileSync(path.join(pkgRoot, '_includes/components/object-filters/object-card/object-image.webc'), 'utf8')
  t.false(imageWebc.includes('assetSrc(value)'))

  const lightboxIndex = fs.readFileSync(path.join(pkgRoot, '_includes/components/lightbox/index.js'), 'utf8')
  t.true(lightboxIndex.includes('lightboxStyles()'))

  const lightboxUi = fs.readFileSync(path.join(pkgRoot, '_includes/components/lightbox/ui.js'), 'utf8')
  t.is((lightboxUi.match(/aria-label=/g) || []).length, 3)

  const canvasPanel = fs.readFileSync(path.join(pkgRoot, '_includes/components/figure/image/canvas-panel.js'), 'utf8')
  t.false(canvasPanel.includes('aria-label="Zoom in"\n              />'))
  t.true(canvasPanel.includes('></button>'))

  const menuIndex = fs.readFileSync(path.join(pkgRoot, '_includes/components/menu/index.js'), 'utf8')
  t.true(menuIndex.includes('class="quire-menu__close"'))

  const appJs = fs.readFileSync(path.join(pkgRoot, 'content/_assets/javascript/application/index.js'), 'utf8')
  t.true(appJs.includes('setupDismissalHandlers()'))
  t.true(appJs.includes("getPropertyValue('--gap'), 10) || 8"))
})
