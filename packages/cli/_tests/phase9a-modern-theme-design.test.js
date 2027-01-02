import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'ava'
import {
  MODERN_CSS,
  MODERN_EPUB_CSS,
  MODERN_LIGHTBOX_CSS
} from '../src/lib/quire/modern-theme.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const cliRoot = path.resolve(__dirname, '..')

test('Phase 9A: MODERN_CSS fixes skip-link, cover hero layering, SVG sizing, ghost q-modal, tombstone th, citations, and menu/search controls', (t) => {
  // C1: Skip-link visually hidden until focus-visible + mobile truncation
  t.true(MODERN_CSS.includes('.quire-navbar-skip-link {'))
  t.true(MODERN_CSS.includes('.quire-navbar-skip-link:focus-visible'))
  t.true(MODERN_CSS.includes('text-overflow: ellipsis;'))

  // C2: Cover hero image absolute-layered behind scrim, white cover text token
  t.true(MODERN_CSS.includes('.quire-cover__hero-image {'))
  t.true(MODERN_CSS.includes('object-fit: cover;'))
  t.true(MODERN_CSS.includes('.quire-cover__hero::after'))
  t.true(MODERN_CSS.includes('--quire-cover-text-color: #ffffff;'))

  // C3: Global UI SVG constraints
  t.true(MODERN_CSS.includes('svg.quire-icon,'))
  t.true(MODERN_CSS.includes('.quire-contents-buttons svg,'))

  // C6: Ghost q-modal hidden until active + tombstone th + lightbox UI controls
  t.true(MODERN_CSS.includes('q-modal {\n    display: none;\n  }'))
  t.true(MODERN_CSS.includes('q-modal[data-modal-active="true"]'))
  t.true(MODERN_CSS.includes('.quire-entry__tombstone th {'))
  t.true(MODERN_CSS.includes('.q-lightbox-ui__fullscreen-button'))
  t.true(MODERN_CSS.includes('.canvaspanel-ui__zoom-button--in::before'))
  t.true(MODERN_CSS.includes('q-lightbox .q-lightbox-slides__element canvas-panel,'))
  t.true(MODERN_CSS.includes('--atlas-z-index: 0;'))
  t.true(MODERN_CSS.includes('z-index: 20;'))
  t.true(MODERN_CSS.includes('aspect-ratio: 4 / 3;'))
  t.true(MODERN_CSS.includes('@layer quire-fallback, quire-base;'))
  t.true(MODERN_CSS.includes('.quire-contents-list.list .section-item > a,'))
  t.true(MODERN_CSS.includes('.quire-navbar-page-controls__label {'))

  // C7: Menu close button, active page indicator, and real search input selector
  t.true(MODERN_CSS.includes('.quire-menu__close {'))
  t.true(MODERN_CSS.includes('.quire-menu li a[aria-current="page"]'))
  t.true(MODERN_CSS.includes('.quire-search input,'))

  // C8: Citation popover, --gap token, eyebrow label, code, bibliography dt
  t.true(MODERN_CSS.includes('--gap: 8px;'))
  t.true(MODERN_CSS.includes('.quire-citation__content {'))
  t.true(MODERN_CSS.includes('.quire-page__header__title .label {'))
  t.true(MODERN_CSS.includes('.quire-page__content dl dt {'))
  t.true(MODERN_CSS.includes('.quire-page__content code {'))
})

test('Phase 9A: MODERN_EPUB_CSS and MODERN_LIGHTBOX_CSS include scholarly and shadow-DOM rules', (t) => {
  t.true(MODERN_EPUB_CSS.includes('.label {'))
  t.true(MODERN_EPUB_CSS.includes('th, td {'))
  t.true(MODERN_EPUB_CSS.includes('.footnotes {'))
  t.false(MODERN_EPUB_CSS.includes('color: #1a1a1a;'))
  t.true(MODERN_LIGHTBOX_CSS.includes('::slotted(.q-lightbox-slides__slide[data-lightbox-current])'))
})

test('Phase 9A: theme.schema.json supports optional muted, border, and cover_text color tokens', (t) => {
  const schema = JSON.parse(fs.readFileSync(path.join(cliRoot, 'schemas/theme.schema.json'), 'utf8'))
  const colorProps = schema.properties.colors.properties
  t.truthy(colorProps.muted)
  t.truthy(colorProps.border)
  t.truthy(colorProps.cover_text)
})
