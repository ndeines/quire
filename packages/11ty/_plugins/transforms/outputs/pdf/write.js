import { buildThemeCss, getThemeFontImport } from '../../../../_includes/components/theme-styles.js'
import chalkFactory from '#lib/chalk/index.js'
import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'
import { getSassOptions } from '#lib/sass/index.js'
import path from 'node:path'
import * as sass from 'sass'

/**
 * Nota bene:
 * Output must be written to a directory using Passthrough File Copy
 * @see https://www.11ty.dev/docs/copy/#passthrough-file-copy
 */
export default function (eleventyConfig) {
  const { input, output } = eleventyConfig.directoryAssignments
  const { publication } = eleventyConfig.globalData

  const logger = chalkFactory('transforms:pdf:writer')

  const engineDir = fileURLToPath(new URL('../../../../', import.meta.url))
  const pdfTemplatePath = path.relative(
    process.cwd(),
    path.join(engineDir, '_layouts', 'pdf.liquid')
  )
  const coversTemplatePath = path.relative(
    process.cwd(),
    path.join(engineDir, '_layouts', 'pdf-cover-page.liquid')
  )

  const inputDir = input
  const outputDir = process.env.ELEVENTY_ENV === 'production' ? 'public' : output
  const targetDirs = outputDir !== output ? [outputDir, output] : [outputDir]

  const writeArtifact = (filename, content) => {
    for (const dir of targetDirs) {
      fs.ensureDirSync(dir)
      fs.writeFileSync(path.join(dir, filename), content)
    }
  }

  /**
   * Render the PDF pages in a liquid layout that merges them into one file
   * Do the same for covers of the PDF pages.
   *
   * @param  {Object} collection collections.pdf with `sectionElement` and `coverPageData`
   */
  return async (collection) => {
    const publicationHtml = await eleventyConfig.javascript.shortcodes.renderFile(pdfTemplatePath, { pages: collection, publication }, 'liquid')

    const coversMarkups = collection.filter(collex => collex.coverPageData).map((collex) => collex.coverPageData)
    const coversHtml = await eleventyConfig.javascript.shortcodes.renderFile(coversTemplatePath, { covers: coversMarkups }, 'liquid')

    try {
      writeArtifact('pdf.html', publicationHtml)
    } catch (error) {
      logger.error(`Eleventy transform for PDF error writing combined HTML output for PDF. ${error}`)
      throw error
    }

    if (coversMarkups.length > 0) {
      try {
        const normalizedCoversHtml = coversHtml.replace(/src="\/_assets\//g, 'src="_assets/')
        writeArtifact('pdf-covers.html', normalizedCoversHtml)
      } catch (error) {
        logger.error(`Eleventy transform for PDF error writing covers HTML output for PDF. ${error}`)
        throw error
      }
    }

    const fontsDir = path.join(inputDir, '_assets', 'fonts')
    const stylesDir = path.join(inputDir, '_assets', 'styles')
    const fontsScssFile = path.resolve(fontsDir, 'index.scss')
    const fontsCssFile = path.resolve(fontsDir, 'index.css')
    const appFile = path.resolve(stylesDir, 'application.scss')
    const modernFile = path.resolve(stylesDir, 'modern.css')
    const printCssFile = path.resolve(stylesDir, 'print.css')
    const customFile = path.resolve(stylesDir, 'custom.css')

    const useModernCss = fs.existsSync(modernFile) && !fs.existsSync(appFile)

    if (!useModernCss && !fs.existsSync(fontsScssFile) && !fs.existsSync(appFile) && !fs.existsSync(customFile)) {
      logger.debug(`Skipping pdf.css compilation: no stylesheets found under ${inputDir}`)
      return
    }

    try {
      let baseCss = ''
      if (useModernCss) {
        const fontsCss = fs.existsSync(fontsCssFile)
          ? fs.readFileSync(fontsCssFile, 'utf8').replaceAll('/_assets', '_assets')
          : ''
        const modernCss = fs.readFileSync(modernFile, 'utf8')
        const printCss = fs.existsSync(printCssFile)
          ? fs.readFileSync(printCssFile, 'utf8')
          : ''
        const customCss = fs.existsSync(customFile)
          ? fs.readFileSync(customFile, 'utf8')
          : ''
        baseCss = [fontsCss, modernCss, printCss, customCss].filter(Boolean).join('\n')
      } else {
        const sassOptions = getSassOptions()
        const fontsCss = fs.existsSync(fontsScssFile)
          ? sass.compile(fontsScssFile, sassOptions).css.replaceAll('/_assets', '_assets')
          : ''
        const applicationCss = fs.existsSync(appFile)
          ? sass.compile(appFile, sassOptions).css
          : ''
        const customCss = fs.existsSync(customFile)
          ? sass.compile(customFile, sassOptions).css
          : ''
        baseCss = fontsCss + applicationCss + customCss
      }

      const theme = eleventyConfig.globalData?.theme
      const fontImport = getThemeFontImport(theme)
      const themeCss = buildThemeCss(theme, { forPrint: true, includeFontImport: false })
      const fontHeader = fontImport ? `${fontImport}\n` : ''
      const themeFooter = themeCss ? `\n/* Quire theme.yaml overrides */\n${themeCss}\n` : ''
      writeArtifact('pdf.css', fontHeader + baseCss + themeFooter)
    } catch (error) {
      logger.error(`Eleventy transform for PDF error compiling styles. Error message: ${error}`)
      throw error
    }
  }
}
