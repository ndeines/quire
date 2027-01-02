import { buildLocalFontFaces } from '../../../../_includes/components/theme-styles.js'
import fs from 'fs-extra'
import { getSassOptions } from '#lib/sass/index.js'
import manifestFactory from './manifest.js'
import path from 'node:path'
import * as sass from 'sass'
import transform from './transform.js'
import writer from './writer.js'

export default (eleventyConfig, collections) => {
  const { outputDir } = eleventyConfig.globalData.config.epub
  const write = writer(outputDir)

  const assetsDir = '_assets'

  /**
   * Create "epub" global data property
   */
  eleventyConfig.addGlobalData('epub', { assets: [], readingOrder: [] })
  /**
   * Write sequenced files to `epub` directory during transform
   */
  eleventyConfig.addTransform('epub', function (content) {
    return transform.call(this, eleventyConfig, collections, content)
  })
  /**
   * Write publication JSON and copy assets
   */
  eleventyConfig.on('eleventy.after', () => {
    const manifest = manifestFactory(eleventyConfig)
    write('manifest.json', JSON.stringify(manifest))

    /**
     * Compile or read EPUB styles (and prepend any self-hosted local_fonts from theme.yaml)
     */
    const plainCssPath = path.resolve(eleventyConfig.directoryAssignments.input, assetsDir, 'styles', 'epub.css')
    const stylesPath = path.resolve(eleventyConfig.directoryAssignments.input, assetsDir, 'styles', 'epub.scss')
    let epubCss = ''
    if (fs.existsSync(plainCssPath)) {
      epubCss = fs.readFileSync(plainCssPath, 'utf8')
    } else if (fs.existsSync(stylesPath)) {
      const sassOptions = getSassOptions()
      epubCss = sass.compile(stylesPath, sassOptions).css
    }

    const themeTypography = eleventyConfig.globalData?.theme?.typography || {}
    const themeLocalFonts = Array.isArray(themeTypography.local_fonts)
      ? themeTypography.local_fonts
      : []

    if (themeLocalFonts.length > 0) {
      // `epub.css` lives inside `_assets/epub.css`, so font URLs are relative (`fonts/...`)
      const fontFaces = buildLocalFontFaces(themeLocalFonts, { forPrint: true })
        .map((rule) => rule.replace(/url\("_assets\/fonts\//g, 'url("fonts/'))
      if (fontFaces.length > 0) {
        epubCss = `${fontFaces.join('\n')}\n\n${epubCss}`
      }
    }

    const epubThemeOverrides = []
    const safeEpubFont = (val) => (typeof val === 'string' && val.trim() && !/[<>]/.test(val)) ? val.trim() : null
    const epubBodyFont = safeEpubFont(themeTypography.body_font)
    const epubHeadingFont = safeEpubFont(themeTypography.heading_font)
    if (epubBodyFont) {
      epubThemeOverrides.push(`body { font-family: ${epubBodyFont}; }`)
    }
    if (epubHeadingFont) {
      epubThemeOverrides.push(`h1, h2, h3, h4, h5, h6 { font-family: ${epubHeadingFont}; }`)
    }
    if (epubThemeOverrides.length > 0) {
      epubCss = `${epubCss}\n\n/* Theme typography overrides */\n${epubThemeOverrides.join('\n')}\n`
    }

    if (epubCss) {
      write(path.join(assetsDir, 'epub.css'), epubCss)
    }

    /**
     * Copy ONLY valid EPUB3 font files (.woff2, .woff, .otf, .ttf) that are actually referenced
     * in epub.css or declared in theme.yaml typography.local_fonts (never obsolete .eot or .scss files).
     */
    const VALID_EPUB_FONT_EXTS = new Set(['.woff2', '.woff', '.otf', '.ttf'])
    const fontsSourceDir = path.join(eleventyConfig.directoryAssignments.input, assetsDir, 'fonts')
    if (fs.existsSync(fontsSourceDir)) {
      const referencedNames = new Set()
      for (const match of epubCss.matchAll(/url\(\s*['"]?([^'")?#]+)['"]?\s*\)/gi)) {
        const refPath = match[1].trim()
        const ext = path.extname(refPath).toLowerCase()
        if (VALID_EPUB_FONT_EXTS.has(ext)) {
          referencedNames.add(path.basename(refPath))
        }
      }
      for (const entry of themeLocalFonts) {
        if (entry && typeof entry.src === 'string') {
          const ext = path.extname(entry.src).toLowerCase()
          if (VALID_EPUB_FONT_EXTS.has(ext)) {
            referencedNames.add(path.basename(entry.src))
          }
        }
      }

      if (referencedNames.size > 0) {
        const walkFonts = (dir) => {
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name)
            if (entry.isDirectory()) {
              walkFonts(full)
            } else if (entry.isFile()) {
              const ext = path.extname(entry.name).toLowerCase()
              if (VALID_EPUB_FONT_EXTS.has(ext) && referencedNames.has(entry.name)) {
                const relFromFonts = path.relative(fontsSourceDir, full)
                const dest = path.join(outputDir, assetsDir, 'fonts', relFromFonts)
                fs.ensureDirSync(path.dirname(dest))
                fs.copySync(full, dest)
              }
            }
          }
        }
        walkFonts(fontsSourceDir)
      }
    }

    /**
     * Copy assets
     */

    const { assets } = eleventyConfig.globalData.epub
    const coverResource = manifest.resources.find(({ rel }) => rel === 'cover-image')
    if (coverResource?.url) {
      assets.push(coverResource.url)
    }

    const isUrl = /https?:\/\//

    // NB: `asset` contains POSIX-style paths or a URL
    for (const asset of assets) {
      if (!asset) continue
      let assetDir
      const destPath = path.posix.join(outputDir, asset)

      // Fetch assets from content/_assets, otherwise use public or _site
      switch (true) {
        case isUrl.test(asset):
          continue

        case asset.split('/').at(0) === '_assets':
          assetDir = eleventyConfig.directoryAssignments.input
          break

        case eleventyConfig.globalData.directoryConfig.publicDir !== false:
          assetDir = eleventyConfig.globalData.directoryConfig.publicDir
          break

        default:
          assetDir = eleventyConfig.directoryAssignments.output
      }

      const srcPath = path.posix.join(assetDir, asset)

      if (!fs.existsSync(srcPath)) {
        console.warn(`Asset ${srcPath} not present for copy, skipping...`)
        continue
      }

      try {
        fs.copySync(srcPath, destPath)
      } catch (err) {
        console.error(err)
        throw err
      }
    }
  })
}
