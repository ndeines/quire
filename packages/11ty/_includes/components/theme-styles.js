import escape from 'html-escape'

/**
 * Sanitize a CSS scalar value from theme.yaml to prevent tag/block breakout.
 * Returns null if empty or invalid.
 *
 * @param  {String|Number|null|undefined} value
 * @return {String|null}
 */
function sanitizeCssValue (value) {
  if (value === null || value === undefined) return null
  const str = String(value).trim()
  if (!str) return null
  if (/[<>]/.test(str) || /<\/style/i.test(str)) return null
  return str
}

/**
 * Validate an external stylesheet URL (e.g., Google Fonts).
 *
 * @param  {String|null|undefined} url
 * @return {String|null}
 */
function sanitizeFontUrl (url) {
  if (typeof url !== 'string') return null
  const trimmed = url.trim()
  if (!trimmed) return null
  if (!/^https:\/\//i.test(trimmed)) return null
  if (/["'<>]/.test(trimmed)) return null
  return trimmed
}

/**
 * Return a CSS `@import url(...)` rule for optional `typography.google_fonts_url`
 * so stylesheets like `pdf.css` can prepend it at the very top (per CSS spec).
 *
 * @param  {Object|null|undefined} theme
 * @return {String}
 */
export function getThemeFontImport (theme) {
  const googleFontsUrl = sanitizeFontUrl(theme?.typography?.google_fonts_url)
  return googleFontsUrl ? `@import url("${googleFontsUrl}");` : ''
}

/**
 * Build CSS rules from optional `content/_data/theme.yaml`.
 * Returns an empty string when no theme overrides are configured.
 *
 * @param  {Object|null|undefined} theme
 * @param  {Object} [options]
 * @param  {Boolean} [options.includeFontImport=false]  Emit `@import url(...)` for print/PDF stylesheets
 * @return {String}
 */
export function buildThemeCss (theme, { includeFontImport = false } = {}) {
  if (!theme || typeof theme !== 'object') return ''

  const colors = theme.colors && typeof theme.colors === 'object' ? theme.colors : {}
  const typography = theme.typography && typeof theme.typography === 'object' ? theme.typography : {}
  const layout = theme.layout && typeof theme.layout === 'object' ? theme.layout : {}
  const print = theme.print && typeof theme.print === 'object' ? theme.print : {}

  const rootVars = []
  const rules = []

  const accent = sanitizeCssValue(colors.accent)
  const background = sanitizeCssValue(colors.background)
  const secondaryBackground = sanitizeCssValue(colors.secondary_background)
  const text = sanitizeCssValue(colors.text)
  const navbar = sanitizeCssValue(colors.navbar)
  const navbarText = sanitizeCssValue(colors.navbar_text)
  const menu = sanitizeCssValue(colors.menu)
  const menuText = sanitizeCssValue(colors.menu_text)
  const coverStart = sanitizeCssValue(colors.cover_start)
  const coverEnd = sanitizeCssValue(colors.cover_end)

  const bodyFont = sanitizeCssValue(typography.body_font)
  const headingFont = sanitizeCssValue(typography.heading_font)
  const baseFontSize = sanitizeCssValue(typography.base_font_size)
  const lineHeight = sanitizeCssValue(typography.line_height)
  const googleFontsUrl = sanitizeFontUrl(typography.google_fonts_url)

  const contentMaxWidth = sanitizeCssValue(layout.content_max_width)

  if (accent) {
    rootVars.push(`--quire-accent-color: ${accent};`)
    rules.push(
      `.quire .quire-page__content a, .quire .quire-page__content .content a, .quire a.quire-link { color: ${accent}; }`,
      `.quire .quire-progress-bar div { background-color: ${accent}; }`
    )
  }

  if (background) {
    rootVars.push(`--quire-background-color: ${background};`)
    rules.push(
      `@media screen { .quire .quire-page__content, .quire .quire-page__content .container, .quire .quire-page__content .container .content { background-color: ${background}; } }`
    )
  }

  if (secondaryBackground) {
    rootVars.push(`--quire-secondary-background-color: ${secondaryBackground};`)
    rules.push(
      `@media screen { .quire main, .quire .quire-page__header { background-color: ${secondaryBackground}; } }`
    )
  }

  if (text) {
    rootVars.push(`--quire-text-color: ${text};`)
    rules.push(
      `@media screen { body, .quire main, .quire .quire-page__content, .quire .quire-page h1, .quire .quire-page h2, .quire .quire-page h3, .quire .quire-page h4, .quire .quire-page h5, .quire .quire-page h6 { color: ${text}; } }`
    )
  }

  if (navbar) {
    rootVars.push(`--quire-navbar-color: ${navbar};`)
    rules.push(`body .quire-navbar { background-color: ${navbar}; }`)
  }

  if (navbarText) {
    rootVars.push(`--quire-navbar-text-color: ${navbarText};`)
    rules.push(
      `body .quire-navbar, body .quire-navbar a, body .quire-navbar button, body .quire-navbar svg { color: ${navbarText}; fill: ${navbarText}; }`
    )
  }

  if (menu) {
    rootVars.push(`--quire-menu-color: ${menu};`)
    rules.push(`body .quire__secondary, body .quire-menu { background-color: ${menu}; }`)
  }

  if (menuText) {
    rootVars.push(`--quire-menu-text-color: ${menuText};`)
    rules.push(
      `body .quire__secondary, body .quire-menu, body .quire-menu a, body .quire-menu .title { color: ${menuText}; }`
    )
  }

  if (coverStart || coverEnd) {
    const start = coverStart || coverEnd
    const end = coverEnd || coverStart
    rootVars.push(`--quire-cover-start: ${start};`)
    rootVars.push(`--quire-cover-end: ${end};`)
    rules.push(
      `.quire .quire-cover__hero { background-color: ${start}; background-image: linear-gradient(90deg, ${start}, ${end}); }`
    )
  }

  if (bodyFont) {
    rootVars.push(`--quire-body-font: ${bodyFont};`)
    rules.push(
      `body, .quire .quire-page__content, .quire .quire__secondary { font-family: ${bodyFont}; }`
    )
  }

  if (headingFont) {
    rootVars.push(`--quire-heading-font: ${headingFont};`)
    rules.push(
      `.quire .quire-page h1, .quire .quire-page h2, .quire .quire-page h3, .quire .quire-page h4, .quire .quire-page h5, .quire .quire-page h6, .quire .quire-cover__hero .title, .quire .quire-page__header .title { font-family: ${headingFont}; }`
    )
  }

  if (baseFontSize) {
    rootVars.push(`--quire-base-font-size: ${baseFontSize};`)
    rules.push(`@media screen { html { font-size: ${baseFontSize}; } }`)
  }

  if (lineHeight) {
    rootVars.push(`--quire-line-height: ${lineHeight};`)
    rules.push(`.quire .quire-page__content, .quire .quire-page__content p { line-height: ${lineHeight}; }`)
  }

  if (contentMaxWidth) {
    rootVars.push(`--quire-content-max-width: ${contentMaxWidth};`)
    rules.push(
      `@media screen { .quire .quire-page__content .container { max-width: ${contentMaxWidth}; width: 100%; } }`
    )
  }

  // Print / PDF `@page` rules
  const printWidth = sanitizeCssValue(print.width)
  const printHeight = sanitizeCssValue(print.height)
  const printBleed = sanitizeCssValue(print.bleed)
  const printCropMarks = sanitizeCssValue(print.crop_marks)
  const printTop = sanitizeCssValue(print.top_margin)
  const printBottom = sanitizeCssValue(print.bottom_margin)
  const printInner = sanitizeCssValue(print.inner_margin)
  const printOuter = sanitizeCssValue(print.outer_margin)

  const pageDecls = []
  if (printWidth && printHeight) {
    pageDecls.push(`size: ${printWidth} ${printHeight};`)
  }
  if (printBleed) {
    pageDecls.push(`prince-bleed: ${printBleed};`, `bleed: ${printBleed};`)
  }
  if (printCropMarks) {
    pageDecls.push(`marks: ${printCropMarks};`)
  }
  if (printTop) {
    pageDecls.push(`margin-top: ${printTop};`)
  }
  if (printBottom) {
    pageDecls.push(`margin-bottom: ${printBottom};`)
  }

  const leftPageDecls = []
  const rightPageDecls = []
  if (printOuter) {
    leftPageDecls.push(`margin-left: ${printOuter};`)
    rightPageDecls.push(`margin-right: ${printOuter};`)
  }
  if (printInner) {
    leftPageDecls.push(`margin-right: ${printInner};`)
    rightPageDecls.push(`margin-left: ${printInner};`)
  }

  const printBlocks = []
  if (pageDecls.length) {
    printBlocks.push(`@page { ${pageDecls.join(' ')} }`)
  }
  if (leftPageDecls.length) {
    printBlocks.push(`@page:left { ${leftPageDecls.join(' ')} }`)
  }
  if (rightPageDecls.length) {
    printBlocks.push(`@page:right { ${rightPageDecls.join(' ')} }`)
  }

  if (printBlocks.length) {
    rules.push(`@media print { ${printBlocks.join(' ')} }`)
  }

  if (!rootVars.length && !rules.length && !(includeFontImport && googleFontsUrl)) {
    return ''
  }

  const sections = []
  if (includeFontImport && googleFontsUrl) {
    sections.push(`@import url("${googleFontsUrl}");`)
  }
  if (rootVars.length) {
    sections.push(`:root { ${rootVars.join(' ')} }`)
  }
  if (rules.length) {
    sections.push(rules.join('\n'))
  }

  return sections.join('\n')
}

/**
 * Eleventy component returning `<link>` and `<style id="quire-theme-styles">` tags
 * generated from optional `content/_data/theme.yaml`.
 *
 * @param  {Object} eleventyConfig
 * @return {Function}
 */
export default function (eleventyConfig) {
  return function () {
    const theme = eleventyConfig.globalData?.theme
    if (!theme || typeof theme !== 'object') return ''

    const parts = []
    const googleFontsUrl = sanitizeFontUrl(theme.typography?.google_fonts_url)
    if (googleFontsUrl) {
      parts.push(`<link rel="stylesheet" href="${escape(googleFontsUrl)}" />`)
    }

    const css = buildThemeCss(theme)
    if (css) {
      parts.push(`<style id="quire-theme-styles">\n${css}\n</style>`)
    }

    return parts.join('\n')
  }
}
