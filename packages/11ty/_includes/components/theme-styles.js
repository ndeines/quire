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
 * Map a local font file extension to a CSS `@font-face` `format(...)` token.
 */
function inferFontFormat (src) {
  const lower = src.toLowerCase()
  if (lower.endsWith('.woff2')) return 'woff2'
  if (lower.endsWith('.woff')) return 'woff'
  if (lower.endsWith('.otf')) return 'opentype'
  if (lower.endsWith('.ttf')) return 'truetype'
  return ''
}

/**
 * Normalize a local font `src` from `theme.yaml` into a web (`/_assets/fonts/...`)
 * or PDF-relative (`_assets/fonts/...`) URL, rejecting unsafe schemes or traversal.
 */
function normalizeLocalFontSrc (src, forPrint = false) {
  if (typeof src !== 'string') return null
  const trimmed = src.trim().replace(/\\/g, '/')
  if (!trimmed || /["'<>]/.test(trimmed) || trimmed.includes('..')) return null
  if (/^[a-z]+:/i.test(trimmed)) return null

  let rel = trimmed.replace(/^\/+/, '')
  if (rel.startsWith('content/')) rel = rel.slice('content/'.length)
  if (rel.startsWith('_assets/')) {
    return forPrint ? rel : `/${rel}`
  }
  if (rel.startsWith('fonts/')) {
    return forPrint ? `_assets/${rel}` : `/_assets/${rel}`
  }
  return forPrint ? `_assets/fonts/${rel}` : `/_assets/fonts/${rel}`
}

/**
 * Build `@font-face` declarations for self-hosted `.woff2`/`.woff`/`.ttf`/`.otf` fonts
 * listed under `typography.local_fonts` in `content/_data/theme.yaml`.
 *
 * @param  {Array|null|undefined} localFonts
 * @param  {Object} [options]
 * @param  {Boolean} [options.forPrint=false]
 * @return {Array<String>}
 */
export function buildLocalFontFaces (localFonts, { forPrint = false } = {}) {
  if (!Array.isArray(localFonts) || localFonts.length === 0) return []
  const faces = []
  for (const item of localFonts) {
    if (!item || typeof item !== 'object') continue
    const family = sanitizeCssValue(item.family)
    const url = normalizeLocalFontSrc(item.src, forPrint)
    if (!family || !url) continue
    const weight = sanitizeCssValue(item.weight) || '400'
    const style = sanitizeCssValue(item.style) || 'normal'
    const display = sanitizeCssValue(item.display) || 'swap'
    const fmt = inferFontFormat(url)
    const srcDecl = fmt ? `url("${url}") format("${fmt}")` : `url("${url}")`
    const quotedFamily = family.replace(/^["']|["']$/g, '')
    faces.push(
      `@font-face { font-family: "${quotedFamily}"; src: ${srcDecl}; font-weight: ${weight}; font-style: ${style}; font-display: ${display}; }`
    )
  }
  return faces
}

/**
 * Compute WCAG 2.1 relative luminance (0 = black, 1 = white) for a 3- or 6-digit hex color.
 * Returns null for non-hex values (named colors, rgb(), var(), etc.).
 *
 * @param  {String|null|undefined} color
 * @return {Number|null}
 */
export function hexRelativeLuminance (color) {
  if (typeof color !== 'string') return null
  const match = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!match) return null
  let hex = match[1]
  if (hex.length === 3) {
    hex = hex.split('').map((c) => c + c).join('')
  }
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Build CSS rules from optional `content/_data/theme.yaml`.
 * Returns an empty string when no theme overrides are configured.
 *
 * @param  {Object|null|undefined} theme
 * @param  {Object} [options]
 * @param  {Boolean} [options.forPrint=false]           Use PDF-relative `_assets/fonts/` paths for local fonts
 * @param  {Boolean} [options.includeFontImport=false]  Emit `@import url(...)` for print/PDF stylesheets
 * @return {String}
 */
export function buildThemeCss (theme, { forPrint = false, includeFontImport = false } = {}) {
  if (!theme || typeof theme !== 'object') return ''

  const colors = theme.colors && typeof theme.colors === 'object' ? theme.colors : {}
  const typography = theme.typography && typeof theme.typography === 'object' ? theme.typography : {}
  const layout = theme.layout && typeof theme.layout === 'object' ? theme.layout : {}
  const print = theme.print && typeof theme.print === 'object' ? theme.print : {}

  const rootVars = []
  const rules = []
  const fontFaces = buildLocalFontFaces(typography.local_fonts, { forPrint })

  const accent = sanitizeCssValue(colors.accent)
  const background = sanitizeCssValue(colors.background)
  const secondaryBackground = sanitizeCssValue(colors.secondary_background)
  const text = sanitizeCssValue(colors.text)
  const muted = sanitizeCssValue(colors.muted)
  const border = sanitizeCssValue(colors.border)
  const navbar = sanitizeCssValue(colors.navbar)
  const navbarText = sanitizeCssValue(colors.navbar_text)
  const menu = sanitizeCssValue(colors.menu)
  const menuText = sanitizeCssValue(colors.menu_text)
  const coverStart = sanitizeCssValue(colors.cover_start)
  const coverEnd = sanitizeCssValue(colors.cover_end)
  const coverText = sanitizeCssValue(colors.cover_text)

  const bodyFont = sanitizeCssValue(typography.body_font)
  const headingFont = sanitizeCssValue(typography.heading_font)
  const baseFontSize = sanitizeCssValue(typography.base_font_size)
  const lineHeight = sanitizeCssValue(typography.line_height)
  const googleFontsUrl = sanitizeFontUrl(typography.google_fonts_url)

  const contentMaxWidth = sanitizeCssValue(layout.content_max_width)

  if (accent) {
    rootVars.push(`--quire-accent-color: ${accent};`)
    const accentLumForUi = hexRelativeLuminance(accent)
    if (accentLumForUi !== null) {
      rootVars.push(`--quire-accent-contrast-color: ${accentLumForUi > 0.35 ? '#111111' : '#ffffff'};`)
    }
    rules.push(
      `@media screen { .quire .quire-page__content a, .quire .quire-page__content .content a, .quire a.quire-link { color: ${accent}; } }`,
      `.quire .quire-progress-bar div { background-color: ${accent}; }`
    )
  }

  if (background) {
    rootVars.push(`--quire-background-color: ${background};`)
    const bgLuminance = hexRelativeLuminance(background)
    if (bgLuminance !== null && bgLuminance < 0.2) {
      rootVars.push('color-scheme: dark;')
    }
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
      `@media screen { body, .quire main, .quire .quire-page__content, .quire .quire-page:not(.quire-cover) h1, .quire .quire-page:not(.quire-cover) h2, .quire .quire-page:not(.quire-cover) h3, .quire .quire-page:not(.quire-cover) h4, .quire .quire-page:not(.quire-cover) h5, .quire .quire-page:not(.quire-cover) h6, .quire .quire-cover .quire-page__content h1, .quire .quire-cover .quire-page__content h2, .quire .quire-cover .quire-page__content h3, .quire .quire-cover .quire-page__content h4, .quire .quire-cover .quire-page__content h5, .quire .quire-cover .quire-page__content h6 { color: ${text}; } }`
    )
  }

  if (border) {
    rootVars.push(`--quire-border-color: ${border};`)
  } else if (text && background) {
    rootVars.push(`--quire-border-color: color-mix(in srgb, ${text} 18%, ${background});`)
  }

  if (muted) {
    rootVars.push(`--quire-muted-color: ${muted};`)
  } else if (text && background) {
    rootVars.push(`--quire-muted-color: color-mix(in srgb, ${text} 68%, ${background});`)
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

  if (coverText) {
    rootVars.push(`--quire-cover-text-color: ${coverText};`)
    rules.push(
      `@media screen { .quire .quire-cover__hero, .quire .quire-cover__hero .title, .quire .quire-cover__hero .subtitle, .quire .quire-cover__hero .reading-line, .quire .quire-cover__hero .contributor { color: ${coverText}; } }`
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

  // Print / PDF `@page` & print typography/color depth rules
  const printWidth = sanitizeCssValue(print.width)
  const printHeight = sanitizeCssValue(print.height)
  const printBleed = sanitizeCssValue(print.bleed)
  const printCropMarks = sanitizeCssValue(print.crop_marks)
  const printTop = sanitizeCssValue(print.top_margin)
  const printBottom = sanitizeCssValue(print.bottom_margin)
  const printInner = sanitizeCssValue(print.inner_margin)
  const printOuter = sanitizeCssValue(print.outer_margin)
  const printBaseFontSize = sanitizeCssValue(print.base_font_size)

  // Guard against dark-mode light text/accent printing invisibly on white paper
  const explicitPrintText = sanitizeCssValue(print.text_color)
  const textLum = hexRelativeLuminance(text)
  const printTextColor = explicitPrintText || (text && textLum !== null && textLum > 0.4 ? '#111111' : text)

  const explicitPrintAccent = sanitizeCssValue(print.accent_color)
  const accentLum = hexRelativeLuminance(accent)
  const printAccentColor = explicitPrintAccent || (accent && accentLum !== null && accentLum > 0.35 ? '#222222' : accent)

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
  if (headingFont) {
    pageDecls.push(`font-family: ${headingFont};`)
  }
  if (printTextColor) {
    pageDecls.push(`color: ${printTextColor};`)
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
  if (printBaseFontSize) {
    rootVars.push(`--quire-print-base-font-size: ${printBaseFontSize};`)
    printBlocks.push(`html, body { font-size: ${printBaseFontSize}; }`)
  }
  if (bodyFont) {
    printBlocks.push(`body, .quire-page__content, .quire-page__content p { font-family: ${bodyFont}; }`)
  }
  if (headingFont) {
    printBlocks.push(`h1, h2, h3, h4, h5, h6, .quire-page__header .title, .quire-cover__hero .title { font-family: ${headingFont}; }`)
  }
  if (printTextColor) {
    if (!explicitPrintText && textLum !== null && textLum > 0.4) {
      printBlocks.push(':root { --quire-muted-color: #444444; --quire-border-color: #cccccc; }')
    }
    printBlocks.push(`body, .quire-page, .quire-page:not(.quire-cover) h1, .quire-page:not(.quire-cover) h2, .quire-page:not(.quire-cover) h3, .quire-page:not(.quire-cover) h4, .quire-page:not(.quire-cover) h5, .quire-page:not(.quire-cover) h6 { color: ${printTextColor}; }`)
  }
  if (printAccentColor) {
    printBlocks.push(`a, .quire-page__content a, .quire-page__header .label { color: ${printAccentColor}; }`)
  }
  if (coverStart || coverEnd) {
    const start = coverStart || coverEnd
    const end = coverEnd || coverStart
    const printCoverText = coverText || '#ffffff'
    printBlocks.push(
      `.quire-cover__hero { background-color: ${start}; background-image: linear-gradient(90deg, ${start}, ${end}); color: ${printCoverText}; }`,
      `.quire-cover__hero .title, .quire-cover__hero .subtitle, .quire-cover__hero .contributor { color: ${printCoverText}; }`
    )
  }

  if (printBlocks.length) {
    rules.push(`@media print { ${printBlocks.join(' ')} }`)
  }

  if (!fontFaces.length && !rootVars.length && !rules.length && !(includeFontImport && googleFontsUrl)) {
    return ''
  }

  const sections = []
  if (includeFontImport && googleFontsUrl) {
    sections.push(`@import url("${googleFontsUrl}");`)
  }
  if (fontFaces.length) {
    sections.push(fontFaces.join('\n'))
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
