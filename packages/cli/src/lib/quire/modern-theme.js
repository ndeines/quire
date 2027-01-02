import fs from 'fs-extra'
import path from 'node:path'

/**
 * Modern, Bulma-free, zero-Sass Quire stylesheet driven by CSS Custom Properties
 * that align 1:1 with `content/_data/theme.yaml` (`_includes/components/theme-styles.js`).
 */
export const MODERN_CSS = `/* ==========================================================================
   Quire Modern CSS Theme (Bulma-free, Zero-Sass, CSS Custom Properties)
   Customize via content/_data/theme.yaml or content/_assets/styles/custom.css
   ========================================================================== */

:root {
  --quire-accent-color: #8c2d19;
  --quire-background-color: #ffffff;
  --quire-secondary-background-color: #f6f4f0;
  --quire-text-color: #202124;
  --quire-muted-color: #5f6368;
  --quire-border-color: #e2dfd9;
  --quire-navbar-color: #ffffff;
  --quire-navbar-text-color: #202124;
  --quire-menu-color: #1c1e21;
  --quire-menu-text-color: #f5f5f5;
  --quire-cover-start: #1f3344;
  --quire-cover-end: #426178;
  --quire-body-font: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --quire-heading-font: Georgia, "Times New Roman", serif;
  --quire-base-font-size: 17px;
  --quire-line-height: 1.68;
  --quire-content-max-width: 760px;
  --quire-navbar-height: 3.5rem;
}

*, *::before, *::after {
  box-sizing: border-box;
}

html {
  font-size: var(--quire-base-font-size);
  scroll-behavior: smooth;
}

body {
  margin: 0;
  background-color: var(--quire-background-color);
  color: var(--quire-text-color);
  font-family: var(--quire-body-font);
  line-height: var(--quire-line-height);
  -webkit-font-smoothing: antialiased;
}

img, svg, video {
  max-width: 100%;
  height: auto;
}

a {
  color: var(--quire-accent-color);
  text-decoration-thickness: 1px;
  text-underline-offset: 0.16em;
}

a:hover {
  opacity: 0.85;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* Layout shell */
.quire {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.quire__primary {
  flex: 1 0 auto;
  padding-top: var(--quire-navbar-height);
}

/* Navigation bar */
.quire-navbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 40;
  height: var(--quire-navbar-height);
  background-color: var(--quire-navbar-color);
  color: var(--quire-navbar-text-color);
  border-bottom: 1px solid var(--quire-border-color);
}

.quire-navbar-controls {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  height: 100%;
  padding: 0 1rem;
  gap: 0.75rem;
}

.quire-navbar-controls__left {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.quire-navbar-controls__center {
  display: flex;
  align-items: center;
  justify-content: center;
}

.quire-navbar-controls__right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
}

.quire-navbar-page-controls {
  display: flex;
  align-items: center;
  list-style: none;
  margin: 0;
  padding: 0;
  gap: 1rem;
}

.quire-navbar button,
.quire-navbar a {
  color: var(--quire-navbar-text-color);
  background: transparent;
  border: 0;
  cursor: pointer;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.quire-navbar svg {
  width: 1.1rem;
  height: 1.1rem;
  fill: currentColor;
}

.quire-progress-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: transparent;
}

.quire-progress-bar div {
  height: 100%;
  background-color: var(--quire-accent-color);
}

/* Slide-out menu */
.quire__secondary {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(22rem, 90vw);
  background-color: var(--quire-menu-color);
  color: var(--quire-menu-text-color);
  z-index: 60;
  transform: translateX(100%);
  transition: transform 0.22s ease;
  overflow-y: auto;
  padding: 1.5rem;
}

.quire__secondary.is-expanded {
  transform: translateX(0);
}

.quire-menu a,
.quire-menu .title {
  color: var(--quire-menu-text-color);
  text-decoration: none;
}

.quire-menu ul,
.quire-menu ol {
  list-style: none;
  padding-left: 0;
  margin: 0.5rem 0 1.25rem;
}

.quire-menu li {
  margin: 0.35rem 0;
}

.quire-menu li li {
  padding-left: 1rem;
  opacity: 0.9;
}

/* Search overlay */
.quire-search {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 70;
  background: rgba(20, 22, 26, 0.85);
  padding: 4rem 1.5rem;
  overflow-y: auto;
}

.quire-search.is-active {
  display: block;
}

.quire-search__inner {
  max-width: var(--quire-content-max-width);
  margin: 0 auto;
  background: var(--quire-background-color);
  color: var(--quire-text-color);
  padding: 2rem;
  border-radius: 6px;
}

.quire-search__input {
  width: 100%;
  font-size: 1.1rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--quire-border-color);
  border-radius: 4px;
}

/* Cover hero */
.quire-cover__hero {
  background-color: var(--quire-cover-start);
  background-image: linear-gradient(110deg, var(--quire-cover-start), var(--quire-cover-end));
  color: #ffffff;
  min-height: 70vh;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 4rem 1.5rem;
  position: relative;
}

.quire-cover__hero .title {
  font-family: var(--quire-heading-font);
  font-size: clamp(2.1rem, 4.5vw, 3.5rem);
  font-weight: 700;
  line-height: 1.15;
  margin: 0 0 0.75rem;
  color: #ffffff;
}

.quire-cover__hero .subtitle {
  font-size: clamp(1.1rem, 2vw, 1.45rem);
  font-weight: 400;
  opacity: 0.92;
  margin: 0 0 1.25rem;
}

/* Page headers & reading body */
.quire-page__header {
  background-color: var(--quire-secondary-background-color);
  padding: 3rem 1.5rem 2.25rem;
  border-bottom: 1px solid var(--quire-border-color);
}

.quire-page__header .hero-body,
.quire-page__content .container {
  max-width: var(--quire-content-max-width);
  width: 100%;
  margin: 0 auto;
}

.quire-page__header .title,
.quire-page h1,
.quire-page h2,
.quire-page h3,
.quire-page h4 {
  font-family: var(--quire-heading-font);
  line-height: 1.25;
  color: var(--quire-text-color);
}

.quire-page__header .title {
  font-size: clamp(1.85rem, 3.2vw, 2.5rem);
  margin: 0 0 0.5rem;
}

.quire-page__content {
  padding: 2.5rem 1.5rem 3.5rem;
  background-color: var(--quire-background-color);
}

.quire-page__content p {
  margin: 0 0 1.25em;
}

.quire-page__content blockquote {
  margin: 1.5rem 0;
  padding: 0.5rem 1.25rem;
  border-left: 3px solid var(--quire-accent-color);
  color: var(--quire-muted-color);
}

/* Figures & captions */
.q-figure {
  margin: 2rem 0;
}

.q-figure__caption {
  margin-top: 0.6rem;
  font-size: 0.88rem;
  color: var(--quire-muted-color);
  line-height: 1.45;
}

/* Catalogue / objects grid */
.object-cards-list,
.quire-contents-list ul {
  list-style: none;
  padding: 0;
  margin: 1.5rem 0;
}

.object-cards-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1.25rem;
}

.object-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--quire-border-color);
  border-radius: 4px;
  overflow: hidden;
  text-decoration: none;
  color: inherit;
  background: var(--quire-background-color);
}

/* Footnotes & bibliography */
.footnotes {
  margin-top: 3rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--quire-border-color);
  font-size: 0.9rem;
}

.quire-page__content__references {
  margin-top: 2.5rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--quire-border-color);
}

/* Page navigation buttons */
.quire-contents-buttons {
  margin: 2.5rem auto 0;
  max-width: var(--quire-content-max-width);
  padding-top: 1.5rem;
  border-top: 1px solid var(--quire-border-color);
}

.quire-contents-buttons ul {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.quire-contents-buttons a {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 1rem;
  border: 1px solid var(--quire-border-color);
  border-radius: 4px;
  text-decoration: none;
}

/* Print / Paged.js PDF */
@page {
  size: 8.5in 11in;
  margin: 0.85in 0.8in 0.95in 0.95in;
  @bottom-center {
    content: counter(page);
    font-size: 8.5pt;
    color: #444444;
  }
}

@media print {
  body {
    font-size: 10pt;
    line-height: 1.48;
    color: #111111;
    background: #ffffff;
  }

  .quire-navbar,
  .quire__secondary,
  .quire-search,
  .quire-contents-buttons {
    display: none !important;
  }

  .quire__primary {
    padding-top: 0;
  }

  .quire-page {
    break-before: page;
  }

  .quire-page__header {
    background: transparent;
    border-bottom: 1px solid #cccccc;
    padding: 0 0 0.75rem;
    margin-bottom: 1rem;
  }

  .quire-page__content {
    padding: 0;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  figure, .q-figure {
    break-inside: avoid;
  }
}
`

export const MODERN_EPUB_CSS = `/* Quire Modern EPUB 3.0 Stylesheet (Zero-Sass) */
body {
  font-family: Georgia, "Times New Roman", serif;
  line-height: 1.55;
  margin: 1em;
}

h1, h2, h3, h4 {
  font-weight: 700;
  line-height: 1.25;
  page-break-after: avoid;
}

img {
  max-width: 100%;
  height: auto;
}

figure {
  margin: 1.25em 0;
  page-break-inside: avoid;
}

figcaption {
  font-size: 0.88em;
  margin-top: 0.4em;
}

blockquote {
  margin: 1em 1.5em;
  font-style: italic;
}
`

export const MODERN_LIGHTBOX_CSS = `/* Quire Modern Lightbox Component Styles (Zero-Sass) */
:host {
  display: block;
}

.q-lightbox {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(16, 18, 22, 0.94);
  color: #ffffff;
  display: flex;
  flex-direction: column;
}

.q-lightbox__close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  background: transparent;
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 4px;
  padding: 0.4rem 0.75rem;
  cursor: pointer;
}
`

/**
 * Detect whether a Quire publication uses the modern, Bulma-free CSS-variables theme
 * (`content/_assets/styles/modern.css` present and legacy `application.scss` absent).
 *
 * @param  {String} projectPath
 * @return {Boolean}
 */
export function isModernCssProject(projectPath) {
  const stylesDir = path.join(projectPath, 'content', '_assets', 'styles')
  return fs.existsSync(path.join(stylesDir, 'modern.css')) && !fs.existsSync(path.join(stylesDir, 'application.scss'))
}

/**
 * Rewrite Vite JS entry stylesheet imports in `content/_assets/javascript/application/index.js`
 * from legacy `.scss` files to `modern.css` + `custom.css`.
 *
 * @param  {String} projectPath
 */
export function rewriteAppJsForModernCss(projectPath) {
  const jsEntry = path.join(projectPath, 'content', '_assets', 'javascript', 'application', 'index.js')
  if (!fs.existsSync(jsEntry)) return

  const lines = fs.readFileSync(jsEntry, 'utf8').split(/\r?\n/)
  const updatedLines = []
  for (const line of lines) {
    if (/^\s*import\s+['"]\.\.\/\.\.\/fonts\/index\.scss['"]\s*;?\s*$/.test(line)) continue
    if (/^\s*import\s+['"]\.\.\/\.\.\/styles\/screen\.scss['"]\s*;?\s*$/.test(line)) continue
    if (/^\s*import\s+['"]\.\.\/\.\.\/styles\/application\.scss['"]\s*;?\s*$/.test(line)) {
      updatedLines.push('import \'../../styles/modern.css\'')
      continue
    }
    updatedLines.push(line)
  }
  fs.writeFileSync(jsEntry, updatedLines.join('\n'))
}

/**
 * Convert a scaffolded Quire project to the modern, Bulma-free, zero-Sass CSS-variables theme.
 *
 * - Installs `content/_assets/styles/modern.css`, `epub.css`, and `components/q-lightbox.css`
 * - Removes legacy Bulma/Sass entry points (`application.scss`, `screen.scss`, `epub.scss`,
 *   `components/q-lightbox.scss`, `fonts/index.scss`) so zero Sass is compiled
 * - Updates `content/_assets/javascript/application/index.js` imports to load `modern.css`
 *
 * @param  {String} projectPath
 */
export function applyModernCssTheme(projectPath) {
  const assetsDir = path.join(projectPath, 'content', '_assets')
  const stylesDir = path.join(assetsDir, 'styles')
  const componentsDir = path.join(stylesDir, 'components')

  fs.ensureDirSync(componentsDir)
  fs.writeFileSync(path.join(stylesDir, 'modern.css'), MODERN_CSS)
  fs.writeFileSync(path.join(stylesDir, 'epub.css'), MODERN_EPUB_CSS)
  fs.writeFileSync(path.join(componentsDir, 'q-lightbox.css'), MODERN_LIGHTBOX_CSS)

  const customCssPath = path.join(stylesDir, 'custom.css')
  if (!fs.existsSync(customCssPath)) {
    fs.writeFileSync(
      customCssPath,
      '/* Add custom CSS overrides here. Prefer content/_data/theme.yaml for colors, fonts, and print settings. */\n'
    )
  }

  // Remove legacy Bulma/Sass entry files so builds run with zero Sass compilation
  const legacyScssFiles = [
    path.join(stylesDir, 'application.scss'),
    path.join(stylesDir, 'screen.scss'),
    path.join(stylesDir, 'epub.scss'),
    path.join(componentsDir, 'q-lightbox.scss'),
    path.join(assetsDir, 'fonts', 'index.scss')
  ]
  for (const file of legacyScssFiles) {
    if (fs.existsSync(file)) {
      fs.removeSync(file)
    }
  }

  // Rewrite Vite JS entry stylesheet imports to modern.css + custom.css
  rewriteAppJsForModernCss(projectPath)
}
