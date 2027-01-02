import { getEleventyRoot } from '#lib/11ty/paths.js'
import Ajv from 'ajv'
import addFormats from 'ajv-formats'
import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'
import path from 'node:path'
import yaml from 'js-yaml'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CONFIG_SCHEMA_PATH = path.resolve(__dirname, '..', '..', '..', 'schemas', 'config.schema.json')

/**
 * Canonical baseline PDF defaults shared with `packages/11ty/_plugins/globalData/defaults.js`.
 * Verified against 11ty's `DEFAULT_CONFIG.pdf` by automated cross-package parity tests.
 */
export const DEFAULT_PDF_CONFIG = {
  filename: 'publication',
  outputDir: '/_assets/downloads',
  pagePDF: {
    accessLinks: [
      { header: true, label: 'PDF' },
      { footer: true, label: 'Download this page' }
    ],
    coverPage: true,
    output: false
  },
  publicationPDF: {
    output: true
  }
}

let cachedConfigValidator = null

function getConfigValidator() {
  if (!cachedConfigValidator) {
    const schema = JSON.parse(fs.readFileSync(CONFIG_SCHEMA_PATH, 'utf8'))
    const ajv = new Ajv({ allErrors: true })
    addFormats(ajv)
    cachedConfigValidator = ajv.compile(schema)
  }
  return cachedConfigValidator
}

/**
 * Deep-merge `defaults` into `target` without clobbering explicitly set values (`false`, `''`, etc.).
 *
 * @param  {Object} defaults
 * @param  {Object} target
 * @return {Object}
 */
function mergeDefaults(defaults, target) {
  if (!target || typeof target !== 'object' || Array.isArray(target)) {
    return structuredClone(defaults)
  }
  const merged = { ...target }
  for (const [key, defaultVal] of Object.entries(defaults)) {
    const userVal = merged[key]
    const defaultIsPlain = defaultVal !== null && typeof defaultVal === 'object' && !Array.isArray(defaultVal)
    if (userVal === undefined || (defaultIsPlain && userVal === null)) {
      merged[key] = structuredClone(defaultVal)
    } else if (defaultIsPlain && typeof userVal === 'object' && !Array.isArray(userVal)) {
      merged[key] = mergeDefaults(defaultVal, userVal)
    }
  }
  return merged
}

/**
 * Load, validate, and apply baseline PDF defaults to a project's `content/_data/config.yaml`.
 *
 * Replaces fragile cross-package dynamic imports into `packages/11ty/_plugins/globalData/validator.js`
 * so both `quire pdf` and `quire export` use a single canonical, CLI-owned config loader.
 *
 * @param  {String} rootDir
 * @param  {Object} [options]
 * @param  {Boolean} [options.validate=true]
 * @return {Object|undefined} Validated config object, or `undefined` if `config.yaml` does not exist
 */
export function loadProjectConfig(rootDir, { validate = true } = {}) {
  const configPath = path.join(rootDir, 'content', '_data', 'config.yaml')
  if (!fs.existsSync(configPath)) {
    return undefined
  }

  let config
  try {
    const raw = fs.readFileSync(configPath, 'utf8')
    config = yaml.load(raw) || {}
  } catch (error) {
    throw new Error(`Could not parse ${configPath}: ${error.message}`, { cause: error })
  }

  if (typeof config !== 'object' || Array.isArray(config)) {
    throw new Error(`Invalid configuration in ${configPath}: expected a YAML mapping object.`)
  }

  if (validate) {
    const validator = getConfigValidator()
    if (!validator(config)) {
      const details = (validator.errors || [])
        .map((err) => `${err.instancePath || '/'} ${err.message}`.trim())
        .join('; ')
      throw new Error(`Invalid configuration in ${configPath}: ${details}`)
    }
  }

  return {
    ...config,
    pdf: mergeDefaults(DEFAULT_PDF_CONFIG, config.pdf)
  }
}

/**
 * Read the installed `@thegetty/quire-11ty` version from the active engine's
 * `package.json` or fall back to `.quire` (supporting both JSON and legacy plain-text).
 *
 * @param  {String} rootDir
 * @param  {String} [versionFileName='.quire']
 * @return {String}
 */
export function readEngineVersion(rootDir, versionFileName = '.quire') {
  const engineRoot = getEleventyRoot(rootDir)
  const pkgPath = path.join(engineRoot, 'package.json')
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
      if (pkg.version) return pkg.version
    } catch {
      // fall back to version file
    }
  }

  const versionFilePath = path.join(rootDir, versionFileName)
  if (fs.existsSync(versionFilePath)) {
    try {
      const raw = fs.readFileSync(versionFilePath, 'utf8').trim()
      if (raw.startsWith('{')) {
        const info = JSON.parse(raw)
        if (info['quire-11ty']) return info['quire-11ty']
      } else if (raw) {
        return raw
      }
    } catch {
      // ignore
    }
  }

  return 'unknown'
}
