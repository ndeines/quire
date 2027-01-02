import test from 'ava'
import themeStylesFactory, {
  buildLocalFontFaces,
  buildThemeCss,
  getThemeFontImport
} from '../_includes/components/theme-styles.js'
import {
  buildOutlineIndex,
  normalizeOutlinePath,
  resolveOutlineFlag,
  resolveOutlineOrder
} from '../_plugins/outline/index.js'

test('buildLocalFontFaces emits web and print-relative @font-face rules and rejects unsafe paths', (t) => {
  const fonts = [
    { family: 'Foundry Serif', src: 'fonts/foundry-regular.woff2', style: 'normal', weight: 400 },
    { family: 'Bad Font', src: '../secret.woff2' },
    { family: 'Remote Blocked', src: 'https://evil.example/a.woff2' }
  ]

  const webFaces = buildLocalFontFaces(fonts, { forPrint: false })
  t.is(webFaces.length, 1)
  t.true(webFaces[0].includes('font-family: "Foundry Serif";'))
  t.true(webFaces[0].includes('url("/_assets/fonts/foundry-regular.woff2") format("woff2")'))

  const printFaces = buildLocalFontFaces(fonts, { forPrint: true })
  t.is(printFaces.length, 1)
  t.true(printFaces[0].includes('url("_assets/fonts/foundry-regular.woff2") format("woff2")'))
})

test('buildThemeCss cascades local_fonts, accent/text colors, and base_font_size into @media print', (t) => {
  const css = buildThemeCss({
    colors: { accent: '#8c2d19', text: '#24211d' },
    print: { base_font_size: '9pt', height: '9in', width: '6in' },
    typography: {
      body_font: '"Foundry Serif", serif',
      heading_font: '"Foundry Sans", sans-serif',
      local_fonts: [{ family: 'Foundry Serif', src: 'foundry-regular.woff2', weight: 400 }]
    }
  }, { forPrint: true })

  t.true(css.includes('@font-face { font-family: "Foundry Serif"; src: url("_assets/fonts/foundry-regular.woff2") format("woff2");'))
  t.true(css.includes('--quire-print-base-font-size: 9pt;'))
  t.true(css.includes('html, body { font-size: 9pt; }'))
  t.true(css.includes('color: #24211d;'))
  t.true(css.includes('color: #8c2d19;'))
  t.true(css.includes('font-family: "Foundry Sans", sans-serif;'))
})

test('getThemeFontImport returns @import rule only for safe HTTPS URLs', (t) => {
  t.is(getThemeFontImport(undefined), '')
  t.is(getThemeFontImport({ typography: { google_fonts_url: 'http://insecure.example/font.css' } }), '')
  t.is(
    getThemeFontImport({ typography: { google_fonts_url: 'https://fonts.googleapis.com/css2?family=Lora&display=swap' } }),
    '@import url("https://fonts.googleapis.com/css2?family=Lora&display=swap");'
  )
})

test('buildThemeCss returns empty string when theme is absent or empty', (t) => {
  t.is(buildThemeCss(undefined), '')
  t.is(buildThemeCss(null), '')
  t.is(buildThemeCss({}), '')
  t.is(buildThemeCss({ colors: null, layout: null, print: null, typography: null }), '')
})

test('buildThemeCss generates color, typography, responsive layout, and print rules', (t) => {
  const css = buildThemeCss({
    colors: {
      accent: '#8c2d19',
      background: '#faf8f5',
      cover_start: '#203647',
      cover_end: '#4d6d82',
      navbar: '#111111',
      navbar_text: '#ffffff'
    },
    typography: {
      body_font: "'Source Sans 3', sans-serif",
      heading_font: "'Cormorant Garamond', serif",
      base_font_size: '17px',
      line_height: 1.65,
      google_fonts_url: 'https://fonts.googleapis.com/css2?family=Source+Sans+3&display=swap'
    },
    layout: {
      content_max_width: '760px'
    },
    print: {
      width: '6in',
      height: '9in',
      bleed: '0.125in',
      crop_marks: 'crop',
      top_margin: '0.75in',
      bottom_margin: '0.875in',
      inner_margin: '1in',
      outer_margin: '0.75in'
    }
  }, { includeFontImport: true })

  t.true(css.includes('@import url("https://fonts.googleapis.com/css2?family=Source+Sans+3&display=swap");'))
  t.true(css.includes('--quire-accent-color: #8c2d19;'))
  t.true(css.includes('.quire .quire-page__content .container .content { background-color: #faf8f5; }'))
  t.true(css.includes('linear-gradient(90deg, #203647, #4d6d82)'))
  t.true(css.includes('max-width: 760px; width: 100%;'))
  t.true(css.includes('@media print'))
  t.true(css.includes('size: 6in 9in;'))
  t.true(css.includes('margin-left: 1in;'))
  t.true(css.includes('margin-right: 0.75in;'))
})

test('buildThemeCss sanitizes unsafe CSS values and non-HTTPS font URLs', (t) => {
  const css = buildThemeCss({
    colors: {
      accent: '</style><script>alert(1)</script>'
    },
    typography: {
      google_fonts_url: 'javascript:alert(1)'
    }
  }, { includeFontImport: true })

  t.is(css, '')
})

test('themeStyles component emits link and style tags only when theme is configured', (t) => {
  const emptyRender = themeStylesFactory({ globalData: {} })
  t.is(emptyRender(), '')

  const render = themeStylesFactory({
    globalData: {
      theme: {
        colors: { accent: '#123456' },
        typography: {
          google_fonts_url: 'https://fonts.googleapis.com/css2?family=Lora&display=swap'
        }
      }
    }
  })
  const output = render()
  t.true(output.includes('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lora&amp;display=swap" />'))
  t.true(output.includes('<style id="quire-theme-styles">'))
  t.true(output.includes('--quire-accent-color: #123456;'))
})

test('outline helpers preserve frontmatter order/toc/menu when outline.yaml is absent', (t) => {
  const data = {
    menu: true,
    order: 42,
    page: { inputPath: './content/essay.md' },
    toc: false
  }
  t.is(resolveOutlineOrder(data), 42)
  t.is(resolveOutlineFlag(data, 'toc'), false)
  t.is(resolveOutlineFlag(data, 'menu'), true)
})

test('outline helpers normalize paths, reorder pages, and apply toc/menu overrides', (t) => {
  t.is(normalizeOutlinePath('./content/catalogue/1.md'), 'catalogue/1.md')
  t.is(normalizeOutlinePath('content\\essay.md'), 'essay.md')

  const outline = {
    pages: [
      'index.md',
      { path: 'contents.md', toc: false },
      'essay',
      'catalogue',
      { path: 'about.md', menu: false, toc: false }
    ]
  }

  const idx = buildOutlineIndex(outline)
  t.is(idx.count, 5)

  t.is(resolveOutlineOrder({ outline, order: 99, page: { inputPath: './content/index.md' } }), 10)
  t.is(resolveOutlineOrder({ outline, order: 1, page: { inputPath: './content/contents.md' } }), 20)
  t.is(resolveOutlineOrder({ outline, order: 5, page: { inputPath: './content/essay.md' } }), 30)
  t.is(resolveOutlineOrder({ outline, order: 2, page: { inputPath: './content/catalogue/index.md' } }), 40)
  t.is(resolveOutlineOrder({ outline, order: 3, page: { inputPath: './content/about.md' } }), 50)

  // Visibility overrides
  t.is(resolveOutlineFlag({ outline, toc: true, page: { inputPath: './content/contents.md' } }, 'toc'), false)
  t.is(resolveOutlineFlag({ outline, menu: true, page: { inputPath: './content/contents.md' } }, 'menu'), true)
  t.is(resolveOutlineFlag({ outline, menu: true, page: { inputPath: './content/about.md' } }, 'menu'), false)

  // Unlisted page sorts cleanly after outlined pages without colliding with 10..50
  const unlistedOrder = resolveOutlineOrder({ outline, order: 10, page: { inputPath: './content/extra.md' } })
  t.true(unlistedOrder > 50)
})
