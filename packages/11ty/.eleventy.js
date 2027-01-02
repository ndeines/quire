import { fileURLToPath, pathToFileURL } from 'node:url'
import fs from 'fs-extra'
import path from 'node:path'
import yaml from 'js-yaml'

/**
 * Eleventy plugins
 */
import {
  EleventyHtmlBasePlugin,
  IdAttributePlugin,
  InputPathToUrlTransformPlugin,
  EleventyRenderPlugin
} from '@11ty/eleventy'
import directoryOutputPlugin from '@11ty/eleventy-plugin-directory-output'
import navigationPlugin from '@11ty/eleventy-navigation'
import pluginWebc from '@11ty/eleventy-plugin-webc'
import syntaxHighlightPlugin from '@11ty/eleventy-plugin-syntaxhighlight'

/**
 * Quire plugins for Eleventy
 * dynamic import of the default export from local plugins modules
 */
// const plugins =
//   fs.readdir('_plugins', { withFileTypes: true }, (error, entries) => {
//     entries.forEach((entry) => {
//       if (entry.isDirectory()) {
//         const { default: plugin } = await import(`./plugins/${entry.name}`)
//         eleventyConfig.addPlugin(plugin, collections)
//       }
//     })
//   })
import citationsPlugin from '#plugins/citations/index.js'
import collectionsPlugin from '#plugins/collections/index.js'
import componentsPlugin from '#plugins/components/index.js'
import dataExtensionsPlugin from '#plugins/dataExtensions/index.js'
import figuresPlugin from '#plugins/figures/index.js'
import filtersPlugin from '#plugins/filters/index.js'
import frontmatterPlugin from '#plugins/frontmatter/index.js'
import globalDataPlugin from '#plugins/globalData/index.js'
import i18nPlugin from '#plugins/i18n/index.js'
import lintersPlugin from '#plugins/linters/index.js'
import markdownPlugin from '#plugins/markdown/index.js'
import outlinePlugin from '#plugins/outline/index.js'
import searchPlugin from '#plugins/search/index.js'
import shortcodesPlugin from '#plugins/shortcodes/index.js'
import sitemapPlugin from '#plugins/sitemap/index.js'
import transformsPlugin from '#plugins/transforms/index.js'
import vitePlugin from '#plugins/vite/index.js'

/**
 * Application modules
 */
import chalkFactory from '#lib/chalk/index.js'

const engineDir = path.dirname(fileURLToPath(import.meta.url))

// Read package.json manually for now, see: https://github.com/11ty/eleventy/issues/3128
// When issue merged, use: import packageJSON from './package.json' with { type: 'json' };
const packageJSON = JSON.parse(
  (await fs.readFile(new URL('package.json', import.meta.url))).toString()
)

// eslint-disable-next-line no-unused-vars
const { error } = chalkFactory('eleventy config')

/**
 * Recursively list file paths under `dirPath` relative to `dirPath` (POSIX separators).
 *
 * @param  {String} dirPath
 * @param  {String} [prefix='']
 * @return {Array<String>}
 */
function collectFilesRecursive (dirPath, prefix = '') {
  const results = []
  if (!fs.existsSync(dirPath)) return results
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    const full = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      results.push(...collectFilesRecursive(full, rel))
    } else if (entry.isFile()) {
      results.push(rel)
    }
  }
  return results
}

/**
 * Eleventy configuration
 * @see {@link https://www.11ty.dev/docs/config/ Configuring 11ty}
 *
 * @param      {Object}  base eleventy configuration
 * @return     {Object}  A modified eleventy configuation
 */
export default async function (eleventyConfig) {
  const projectRoot = process.cwd()
  const engineRelative = path.relative(projectRoot, engineDir) || '.'
  const engineRelativePosix = engineRelative.split(path.sep).join('/')
  const isDecoupled = engineRelative !== '.'
  const inputDir = process.env.ELEVENTY_INPUT || 'content'
  const outputDir = process.env.ELEVENTY_OUTPUT || '_site'
  const publicDir = process.env.ELEVENTY_ENV === 'production' ? 'public' : false // publicDir should be set explicitly to false in development
  const debugLog = Boolean(process.env.QUIRE_DEBUG_LOG && process.env.QUIRE_DEBUG_LOG !== 'false')
  const dataDir = process.env.ELEVENTY_DATA || '_computed'
  const includesDir = process.env.ELEVENTY_INCLUDES || path.join('..', '_includes')
  const layoutsDir = process.env.ELEVENTY_LAYOUTS || path.join('..', '_layouts')

  // ⚠️ input and output dirs are _relative_ to the `.eleventy.js` module
  eleventyConfig.setInputDirectory(inputDir)
  eleventyConfig.setOutputDirectory(outputDir)
  // ⚠️ the following directories are _relative_ to the `input` directory
  eleventyConfig.setDataDirectory(dataDir)
  eleventyConfig.setIncludesDirectory(includesDir)
  eleventyConfig.setLayoutsDirectory(layoutsDir)

  // Support upgrade-safe project-root `_layouts/` overrides in decoupled `.quire-engine/` projects
  const projectLayoutsDir = path.join(projectRoot, '_layouts')
  if (isDecoupled && fs.existsSync(projectLayoutsDir)) {
    const resolvedEngineLayoutsDir = path.resolve(projectRoot, inputDir, layoutsDir)
    for (const relPosix of collectFilesRecursive(projectLayoutsDir)) {
      const fullPath = path.join(projectLayoutsDir, ...relPosix.split('/'))
      const targetRelPosix = path.relative(resolvedEngineLayoutsDir, fullPath).split(path.sep).join('/')
      eleventyConfig.addLayoutAlias(relPosix, targetRelPosix)
      const withoutExt = relPosix.replace(/\.[^.]+$/, '')
      if (withoutExt && withoutExt !== relPosix) {
        eleventyConfig.addLayoutAlias(withoutExt, targetRelPosix)
      }
      const withoutEleventyJsExt = relPosix.replace(/\.11ty\.(?:js|cjs|mjs)$/, '')
      if (withoutEleventyJsExt && withoutEleventyJsExt !== relPosix && withoutEleventyJsExt !== withoutExt) {
        eleventyConfig.addLayoutAlias(withoutEleventyJsExt, targetRelPosix)
      }
    }
    eleventyConfig.addWatchTarget(projectLayoutsDir)
  }

  /**
   * All of the following template formats support universal shortcodes.
   *
   * Nota bene:
   * Markdown files are pre-processed as Liquid templates by default. This
   * means that shortcodes available in Liquid templates are also available
   * in Markdown files. Likewise, if you change the template engine for
   * Markdown files, the shortcodes available for that templating language
   * will also be available in Markdown files.
   * @see {@link https://www.11ty.dev/docs/config/#template-formats}
   */
  eleventyConfig.setTemplateFormats([
    '11ty.js', // JavaScript
    'html', // HTML
    'liquid', // Liquid
    'md', // Markdown
    'njk' // Nunjucks
  ])

  /**
   * Override addPassthroughCopy to use _absolute_ system paths.
   * @see https://www.11ty.dev/docs/copy/#passthrough-file-copy
   * Nota bene: Eleventy addPassthroughCopy assumes paths are _relative_
   * to the `config` file however the quire-cli separates 11ty from the
   * project directory (`input`) and needs to use absolute system paths.
   */
  // @TODO Fix path resolution issue, disabling for now
  // const addPassthroughCopy = eleventyConfig.addPassthroughCopy.bind(eleventyConfig)
  //
  // eleventyConfig.addPassthroughCopy = (entry) => {
  //   if (typeof entry === 'string') {
  //     const filePath = path.resolve(entry)
  //     console.debug('[11ty:config] passthrough copy %s', filePath)
  //     return addPassthroughCopy(filePath, { expand: true })
  //   } else {
  //     console.debug('[11ty:config] passthrough copy %o', entry)
  //     entry = Object.fromEntries(
  //       Object.entries(entry).map(([ src, dest ]) => {
  //         return [
  //           path.join(__dirname, src),
  //           path.resolve(path.join(outputDir, dest))
  //         ]
  //       })
  //     )
  //     console.debug('[11ty:config] passthrough copy %o', entry)
  //     return addPassthroughCopy(entry, { expand: true })
  //   }
  // }

  eleventyConfig.addGlobalData('application', {
    name: 'Quire',
    version: packageJSON.version
  })

  /**
   * Ignore README files when processing templates
   * @see {@link https://www.11ty.dev/docs/ignores/ Ignoring Template Files }
   */
  eleventyConfig.ignores.add('**/README.md')

  /**
   * Configure the Liquid template engine
   * @see https://www.11ty.dev/docs/languages/liquid/#liquid-options
   * @see https://github.com/11ty/eleventy/blob/master/src/Engines/Liquid.js
   *
   * @property {boolean} [dynamicPartials=false]
   * @property {boolean} [strictFilters=false]
   */
  const projectIncludesDir = path.join(projectRoot, '_includes')
  const liquidOptions = {
    dynamicPartials: true,
    strictFilters: true
  }
  if (isDecoupled && fs.existsSync(projectIncludesDir)) {
    const engineIncludesDir = path.join(engineDir, '_includes')
    const resolvedInputDir = path.resolve(projectRoot, inputDir)
    liquidOptions.root = [projectIncludesDir, engineIncludesDir, resolvedInputDir]
    liquidOptions.partials = [projectIncludesDir, engineIncludesDir, resolvedInputDir]
    eleventyConfig.addWatchTarget(projectIncludesDir)
  }
  eleventyConfig.setLiquidOptions(liquidOptions)

  /**
   * Register a preprocessor to ignore HTML files from the input asset directory.
   * Preprocessors run on input templates before parsing.
   * @see https://www.11ty.dev/docs/config-preprocessors/
   *
   * NB: `inputPath` is normalized to URL path separators (`/`) not the platform's separator
   */
  const assetPathFragment = [inputDir, '_assets'].join('/')
  const ignoreAssetHTML = ({ page }, content) => {
    if (page.inputPath.includes(assetPathFragment)) return false
    return content
  }

  eleventyConfig.addPreprocessor('html-files', 'html', ignoreAssetHTML)

  /**
   * Configure build output
   * @see https://www.11ty.dev/docs/plugins/directory-output/#directory-output
   */
  eleventyConfig.setQuietMode(true)
  eleventyConfig.addPlugin(directoryOutputPlugin)

  /**
   * @see https://www.11ty.dev/docs/plugins/html-base/
   */
  eleventyConfig.addPlugin(EleventyHtmlBasePlugin)

  /**
   * @see https://www.11ty.dev/docs/plugins/id-attribute/
   */
  eleventyConfig.addPlugin(IdAttributePlugin)

  /**
   * @see https://www.11ty.dev/docs/plugins/inputpath-to-url/
   */
  eleventyConfig.addPlugin(InputPathToUrlTransformPlugin)

  /**
   * Plugins are loaded in this order:
   *   1) immediately invoked
   *   2) addPlugin statements
   * Plugins that mutate globalData must be added before other plugins
   *
   * Note: The config does **not** have access to collections or global,
   * to get around this we invoke some plugins immediately and return a value
   * so that data can be provided to the config or another plugin.
   */
  dataExtensionsPlugin(eleventyConfig)
  const globalData = globalDataPlugin(eleventyConfig, { engineDir, inputDir, outputDir, publicDir })
  const collections = collectionsPlugin(eleventyConfig)
  vitePlugin(eleventyConfig, globalData)

  eleventyConfig.addPlugin(i18nPlugin)
  eleventyConfig.addPlugin(figuresPlugin, { debugLog })
  eleventyConfig.addPlugin(outlinePlugin)

  /**
   * Load plugin for custom configuration of the markdown library
   */
  eleventyConfig.addPlugin(markdownPlugin)

  /**
   * Load plugins for the Quire template shortcodes and filters
   */
  eleventyConfig.addPlugin(componentsPlugin)
  eleventyConfig.addPlugin(filtersPlugin)
  eleventyConfig.addPlugin(frontmatterPlugin)
  eleventyConfig.addPlugin(shortcodesPlugin)

  /**
   * Load additional plugins used for Quire projects
   */
  eleventyConfig.addPlugin(citationsPlugin)
  eleventyConfig.addPlugin(navigationPlugin)
  eleventyConfig.addPlugin(searchPlugin, collections)
  eleventyConfig.addPlugin(syntaxHighlightPlugin)

  /**
   * Add shortcodes to render an Eleventy template inside of another template,
   * allowing JavaScript, Liquid, and Nunjucks templates to be freely mixed.
   * @see {@link https://www.11ty.dev/docs/_plugins/render/}
   */
  eleventyConfig.addPlugin(EleventyRenderPlugin)

  // Uses RenderPlugin so must load second
  await sitemapPlugin(eleventyConfig, collections)

  /**
   * Add plugin for WebC support
   * @see https://www.11ty.dev/docs/languages/webc/#installation
   *
   * @typedef {PluginWebcOptions}
   * @property {String} components - Glob pattern for no-import global components
   * @property {Object} transformData - Additional global data for WebC transform
   * @property {Boolean} useTransform - Use WebC transform to process all HTML output
   */
  const engineWebcDir = path.join(engineDir, '_includes', 'components')
  const projectWebcDir = path.join(projectRoot, '_includes', 'components')
  let webcComponents
  if (isDecoupled && fs.existsSync(projectWebcDir)) {
    const projectWebcFiles = collectFilesRecursive(projectWebcDir).filter((f) => f.endsWith('.webc'))
    const overriddenNames = new Set(projectWebcFiles.map((f) => path.basename(f)))
    const engineWebcFiles = collectFilesRecursive(engineWebcDir)
      .filter((f) => f.endsWith('.webc') && !overriddenNames.has(path.basename(f)))
      .map((f) => `${engineRelativePosix}/_includes/components/${f}`)
    const projectWebcPaths = projectWebcFiles.map((f) => `_includes/components/${f}`)
    webcComponents = [...engineWebcFiles, ...projectWebcPaths, 'npm:@11ty/eleventy-img/*.webc']
  } else if (fs.existsSync(engineWebcDir)) {
    // In ejected projects, deduplicate by basename (preferring shallower user overrides like
    // `_includes/components/object-card.webc` over nested engine copies) to prevent WebC collisions.
    const allWebcFiles = collectFilesRecursive(engineWebcDir)
      .filter((f) => f.endsWith('.webc'))
      .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
    const seenNames = new Set()
    const deduped = []
    for (const rel of allWebcFiles) {
      const base = path.basename(rel)
      if (seenNames.has(base)) continue
      seenNames.add(base)
      deduped.push(engineRelativePosix === '.'
        ? `_includes/components/${rel}`
        : `${engineRelativePosix}/_includes/components/${rel}`)
    }
    webcComponents = [...deduped, 'npm:@11ty/eleventy-img/*.webc']
  } else {
    const webcComponentsGlob = engineRelativePosix === '.'
      ? '_includes/components/**/*.webc'
      : `${engineRelativePosix}/_includes/components/**/*.webc`
    webcComponents = [webcComponentsGlob, 'npm:@11ty/eleventy-img/*.webc']
  }
  eleventyConfig.addPlugin(pluginWebc, {
    components: webcComponents,
    transformData: {},
    useTransform: false
  })

  /**
   * Register a plugin to run linters on input templates
   * Nota bene: linters are run *before* applying layouts
   */
  eleventyConfig.addPlugin(lintersPlugin)

  /**
   * Register plugin to run tranforms on build output
   */
  eleventyConfig.addPlugin(transformsPlugin, collections)

  /**
   * Set eleventy dev server options
   * @see https://www.11ty.dev/docs/dev-server/
   */
  eleventyConfig.setServerOptions({
    port: 8080
  })

  // @see https://www.11ty.dev/docs/copy/#passthrough-during-serve
  // @todo resolve error when set to the default behavior 'passthrough'
  eleventyConfig.setServerPassthroughCopyBehavior('copy')

  /**
   * Copy static assets to the output directory
   * @see https://www.11ty.dev/docs/copy/
   */
  if (process.env.ELEVENTY_ENV === 'production') eleventyConfig.addPassthroughCopy(publicDir)
  eleventyConfig.addPassthroughCopy(`${inputDir}/_assets`)
  const webComponentsDir = engineRelative === '.'
    ? '_includes/web-components'
    : path.join(engineRelative, '_includes', 'web-components')
  eleventyConfig.addPassthroughCopy({ [webComponentsDir]: '_assets/javascript' })

  /**
   * Watch the following additional files for changes and rerun server
   * @see https://www.11ty.dev/docs/config/#add-your-own-watch-targets
   * @see https://www.11ty.dev/docs/watch-serve/#ignore-watching-files
   */
  eleventyConfig.addWatchTarget('./**/*.css')
  eleventyConfig.addWatchTarget('./**/*.js')
  eleventyConfig.addWatchTarget('./**/*.scss')

  /**
   * Ignore changes to programmatic build artifacts
   * @see https://www.11ty.dev/docs/watch-serve/#ignore-watching-files
   * @todo refactor to move these statements to the tranform plugins
   */
  eleventyConfig.watchIgnores.add('_epub')
  eleventyConfig.watchIgnores.add('_pdf')
  eleventyConfig.watchIgnores.add('_temp')
  eleventyConfig.watchIgnores.add('.quire-engine')

  if (isDecoupled) {
    eleventyConfig.setWatchJavaScriptDependencies(false)
  }

  /**
   * Suffix for template and directory specific data files
   * @example '.data' will search for `*.data.js` and `*.data.json` data files
   * @see https://www.11ty.dev/docs/config/#change-base-file-name-for-data-files
   * @see https://www.11ty.dev/docs/config/#change-file-suffix-for-data-files
   */
  eleventyConfig.setDataFileBaseName('index')
  eleventyConfig.setDataFileSuffixes(['.data', ''])

  const cacheBust = `?t=${Date.now()}`

  /**
   * In decoupled `.quire-engine/` projects, allow project-root `content/_computed/`
   * files to add custom global/computed data without disconnecting the engine's
   * built-in `.quire-engine/content/_computed/eleventyComputed.js`.
   */
  const projectComputedDir = path.resolve(projectRoot, inputDir, '_computed')
  if (isDecoupled && fs.existsSync(projectComputedDir)) {
    for (const entry of fs.readdirSync(projectComputedDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue
      const fullPath = path.join(projectComputedDir, entry.name)
      const ext = path.extname(entry.name).toLowerCase()
      const stem = path.basename(entry.name, ext)
      if (!stem || stem.startsWith('.')) continue

      if (ext === '.json') {
        const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
        eleventyConfig.addGlobalData(stem, parsed)
      } else if (ext === '.yaml' || ext === '.yml') {
        const parsed = yaml.load(fs.readFileSync(fullPath, 'utf8'))
        eleventyConfig.addGlobalData(stem, parsed)
      } else if (ext === '.js' || ext === '.mjs') {
        const mod = await import(`${pathToFileURL(fullPath).href}${cacheBust}`)
        const exported = mod.default
        if (stem === 'eleventyComputed' && exported && typeof exported === 'object' && !Array.isArray(exported)) {
          for (const [key, value] of Object.entries(exported)) {
            // Eleventy invokes function values passed to addGlobalData() as 0-arg factories,
            // so wrap computed `(data) => ...` functions in a thunk `() => value`.
            eleventyConfig.addGlobalData(`eleventyComputed.${key}`, typeof value === 'function' ? () => value : value)
          }
        } else if (exported !== undefined) {
          eleventyConfig.addGlobalData(stem, exported)
        }
      }
    }
    eleventyConfig.addWatchTarget(projectComputedDir)
  }

  /**
   * Upgrade-safe project-root Eleventy customization hook (`quire.config.js` or `quire.config.mjs`).
   * Export a default function `(eleventyConfig, context) => { ... }` to register custom
   * shortcodes, filters, collections, plugins, or transforms without ejecting `.quire-engine/`.
   */
  let userReturnConfig = {}
  for (const configFile of ['quire.config.js', 'quire.config.mjs']) {
    const userConfigPath = path.join(projectRoot, configFile)
    if (fs.existsSync(userConfigPath)) {
      const userConfigModule = await import(`${pathToFileURL(userConfigPath).href}${cacheBust}`)
      const userPlugin = userConfigModule.default
      if (typeof userPlugin === 'function') {
        const result = await userPlugin(eleventyConfig, {
          engineDir,
          globalData,
          inputDir,
          isDecoupled,
          outputDir,
          projectRoot
        })
        if (result && typeof result === 'object') {
          userReturnConfig = result
        }
      }
      eleventyConfig.addWatchTarget(userConfigPath)
      break
    }
  }

  const { pathname } = globalData.publication

  return { pathPrefix: pathname, ...userReturnConfig }
}
