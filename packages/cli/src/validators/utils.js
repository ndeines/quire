import YamlDuplicateIdError from '../errors/validation/yaml-duplicate-error.js'
import YamlParseError from '../errors/validation/yaml-parse-error.js'
import YamlValidationError from '../errors/validation/yaml-validation-error.js'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { getEleventyRoot, projectRoot } from '#lib/11ty/index.js'
import yaml from 'js-yaml'

const IMAGE_KEYS = new Set(['src', 'image', 'logo'])
const EXTERNAL_URL_PATTERN = /^https?:\/\//i
const CURLY_QUOTE_PATTERN = /[“”‘’]/

export function getSchemaForDocument(file) {
  const schemaName = path.basename(file, path.extname(file))
  const __dirname = path.dirname(fileURLToPath(import.meta.url))
  const schemaPath = path.join(__dirname, '..', '..', 'schemas', `${schemaName}.schema.json`)

  if (!fs.existsSync(schemaPath)) {
    return null
  }

  try {
    return JSON.parse(fs.readFileSync(schemaPath, 'utf8'))
  } catch (error) {
    console.warn(`Warning: Could not parse schema for document ${schemaName} at path: ${schemaPath}.`)
    return null
  }
}

/**
 * Format a js-yaml YAMLException with 1-based line/column numbers and plain-English hints
 * for common beginner pitfalls (unquoted colons, curly quotes).
 *
 * @param  {String} file        Path to the YAML or Markdown file
 * @param  {String} fileContent Raw file content
 * @param  {Error}  error       js-yaml error object
 * @param  {Number} lineOffset  Optional 0-based line offset (e.g. for frontmatter)
 * @return {String}
 */
export function formatYamlParseError(file, fileContent, error, lineOffset = 0) {
  const zeroBasedLine = error.mark?.line ?? 0
  const line = zeroBasedLine + lineOffset + 1
  const column = (error.mark?.column ?? 0) + 1
  const rawLines = fileContent.split(/\r?\n/)
  const offendingLine = rawLines[zeroBasedLine] ?? ''
  const reason = error.reason || error.message

  const hints = []
  const colonMatches = offendingLine.match(/:/g) || []
  if (
    /bad indentation of a mapping entry|mapping values are not allowed/i.test(reason) &&
    colonMatches.length >= 2
  ) {
    hints.push(
      'Hint: Values containing a colon (:) must be wrapped in double quotes, e.g. title: "Art: A Visual History".'
    )
  }

  if (CURLY_QUOTE_PATTERN.test(offendingLine)) {
    hints.push(
      'Hint: YAML requires straight quotes (" or \'), not curly/smart quotes (“ ” ‘ ’).'
    )
  }

  const baseMessage = `Error in ${file}: ${reason} at line ${line}, column ${column}`
  return hints.length ? `${baseMessage}\n  ${hints.join('\n  ')}` : baseMessage
}

// Recursive helper to check image paths in nested figure list structures
function collectImagePaths(node, paths = []) {
  if (!node || typeof node !== 'object') return paths

  for (const key in node) {
    const value = node[key]
    if (IMAGE_KEYS.has(key) && typeof value === 'string') {
      paths.push(value)
    }
    collectImagePaths(value, paths)
  }

  return paths
}

function checkImageExists(label, src, rootDir = projectRoot) {
  if (!src || typeof src !== 'string' || !src.trim()) return null
  if (EXTERNAL_URL_PATTERN.test(src)) return null

  const normalizedSrc = src.replace(/^\/+/, '')
  let assetPath = ''
  if (normalizedSrc.endsWith('.html')) {
    assetPath = path.join(rootDir, 'content', '_assets', normalizedSrc)
  } else {
    assetPath = path.join(rootDir, 'content', '_assets', 'images', normalizedSrc)
  }

  if (fs.existsSync(assetPath)) return null

  const relativeExpected = path.relative(rootDir, assetPath) || assetPath
  let message = `${label} source not found at "${relativeExpected}"`

  // Helpful hint if user forgot the "figures/" subfolder
  if (!normalizedSrc.endsWith('.html') && !normalizedSrc.startsWith('figures/')) {
    const inFigures = path.join(rootDir, 'content', '_assets', 'images', 'figures', path.basename(normalizedSrc))
    if (fs.existsSync(inFigures)) {
      message += `\n  Hint: Found "${path.basename(normalizedSrc)}" inside "figures/" — try "figures/${path.basename(normalizedSrc)}".`
    }
  }

  return message
}

export function validateImagePaths(doc, file = '', rootDir = projectRoot) {
  const errors = []

  const pushIfError = (err) => {
    if (err) errors.push(err)
  }

  pushIfError(checkImageExists('Cover image', doc?.epub?.defaultCoverImage, rootDir))
  pushIfError(checkImageExists('Promo image', doc?.promo_image, rootDir))

  for (const figure of doc?.figure_list || []) {
    const imagePaths = collectImagePaths(figure, [])
    for (const imgPath of imagePaths) {
      pushIfError(checkImageExists(`Figure "${figure.id}"`, imgPath, rootDir))
    }
  }

  for (const publisher of doc?.publisher || []) {
    pushIfError(checkImageExists('Publisher logo', publisher.logo, rootDir))
  }

  for (const contributor of doc?.contributor || []) {
    pushIfError(checkImageExists(`Contributor "${contributor.id || contributor.last_name || 'unknown'}" image`, contributor.image, rootDir))
  }

  if (errors.length) {
    const prefix = file ? `Error in ${file}:\n` : ''
    throw new YamlValidationError(file, `${prefix}${errors.join('\n')}`)
  }
}

/**
 * Validate page paths listed in optional `content/_data/outline.yaml`.
 * Checks that every referenced page exists under `content/` and flags duplicates.
 *
 * @param  {Object|null|undefined} doc
 * @param  {String} [file='']
 * @param  {String} [rootDir=projectRoot]
 */
export function validateOutlinePaths(doc, file = '', rootDir = projectRoot) {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.pages)) return

  const contentDir = path.join(rootDir, 'content')
  const errors = []
  const seen = new Set()

  for (const item of doc.pages) {
    const rawPath = typeof item === 'string' ? item : item?.path
    if (!rawPath || typeof rawPath !== 'string') continue

    const canonical = rawPath
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\.\//, '')
      .replace(/^\/+/, '')
      .replace(/^content\//, '')
      .replace(/\/+$/, '')

    if (seen.has(canonical)) {
      errors.push(`Duplicate page entry "${rawPath}" in outline.yaml.`)
      continue
    }
    seen.add(canonical)

    const candidates = [
      path.join(contentDir, canonical),
      path.join(contentDir, `${canonical}.md`),
      path.join(contentDir, canonical, 'index.md')
    ]

    const exists = candidates.some((candidate) => {
      try {
        return fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      } catch {
        return false
      }
    })

    if (!exists) {
      errors.push(`Page "${rawPath}" was not found under "content/".`)
    }
  }

  if (errors.length) {
    const prefix = file ? `Error in ${file}:\n` : ''
    throw new YamlValidationError(file, `${prefix}${errors.join('\n')}`)
  }
}

/**
 * Lifted from packages/11ty/_plugins/globalData
 * Throws an error if data contains duplicate ids
 * @param  {Object|Array} data
 */
export const checkForDuplicateIds = function (data, file) {
  if (!data) return

  if (Array.isArray(data)) {
    if (data.every((item) => item && typeof item === 'object' && Object.hasOwn(item, 'id'))) {
      const duplicates = data.filter((a, index) => {
        return index !== data.findIndex((b) => b.id === a.id)
      })
      if (duplicates.length) {
        const ids = [...new Set(duplicates.map(({ id }) => id))]
        throw new YamlDuplicateIdError(file, `Error in ${file}: Duplicate IDs found: ${ids.join(', ')}`)
      }
    }
  }

  if (typeof data === 'object') {
    Object.keys(data).forEach((key) => {
      checkForDuplicateIds(data[key], file)
    })
  }
}

/**
 * Recursively list markdown files under a directory, ignoring _assets/_data/_computed
 */
function listMarkdownFiles(dir, files = []) {
  if (!fs.existsSync(dir)) return files
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      listMarkdownFiles(fullPath, files)
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(fullPath)
    }
  }
  return files
}

/**
 * Discover valid layout names from the project's _layouts directory
 * (checking decoupled `.quire-engine/_layouts` as well as legacy root `_layouts`)
 */
function getValidLayouts(rootDir) {
  const engineRoot = getEleventyRoot(rootDir)
  const layoutsDir = path.join(engineRoot, '_layouts')
  if (!fs.existsSync(layoutsDir)) return null
  const names = new Set()
  for (const entry of fs.readdirSync(layoutsDir)) {
    if (entry === 'README.md') continue
    names.add(entry)
    // Strip extension (.liquid, .webc, .11ty.js, .njk, etc.)
    names.add(entry.replace(/(\.11ty\.js|\.[^.]+)$/, ''))
  }
  return names
}

/**
 * Validate YAML frontmatter and cross-references across all Markdown pages in content/
 *
 * @param  {String} rootDir
 * @param  {Object} data    Parsed YAML data map ({ publication, objects, figures })
 * @return {Array<Error>}
 */
export function validateContentPages(rootDir = projectRoot, data = {}) {
  const contentDir = path.join(rootDir, 'content')
  const markdownFiles = listMarkdownFiles(contentDir)
  const validLayouts = getValidLayouts(rootDir)
  const contributorIds = new Set(
    (data.publication?.contributor || [])
      .map((c) => c?.id)
      .filter(Boolean)
  )
  const objectIds = new Set(
    (data.objects?.object_list || [])
      .map((o) => String(o?.id))
      .filter(Boolean)
  )

  const errors = []

  for (const file of markdownFiles) {
    const raw = fs.readFileSync(file, 'utf8')
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
    if (!match) continue

    const frontmatterText = match[1]
    let frontmatter
    try {
      frontmatter = yaml.load(frontmatterText)
    } catch (error) {
      errors.push(
        new YamlParseError(file, formatYamlParseError(file, frontmatterText, error, 1))
      )
      continue
    }

    if (!frontmatter || typeof frontmatter !== 'object') continue

    const pageErrors = []

    // Check layout name exists
    if (frontmatter.layout && validLayouts && !validLayouts.has(frontmatter.layout)) {
      const displayLayouts = [...validLayouts]
        .filter((name) => !name.includes('.'))
        .sort()
      pageErrors.push(
        `Unknown layout "${frontmatter.layout}". Valid layouts are: ${displayLayouts.join(', ')}.`
      )
    }

    // Check cover / splash image exists if specified
    if (typeof frontmatter.image === 'string' && frontmatter.image.trim()) {
      const imgErr = checkImageExists('Page image', frontmatter.image, rootDir)
      if (imgErr) pageErrors.push(imgErr)
    }

    // Check contributor ID references against publication.yaml
    if (Array.isArray(frontmatter.contributor) && contributorIds.size > 0) {
      for (const item of frontmatter.contributor) {
        if (item?.id && !item.full_name && !(item.first_name && item.last_name)) {
          if (!contributorIds.has(item.id)) {
            pageErrors.push(
              `Contributor ID "${item.id}" was not found in content/_data/publication.yaml.`
            )
          }
        }
      }
    }

    // Check object ID references against objects.yaml
    if (Array.isArray(frontmatter.object) && objectIds.size > 0) {
      for (const item of frontmatter.object) {
        if (item?.id !== undefined && item?.id !== null && !item.title) {
          if (!objectIds.has(String(item.id))) {
            pageErrors.push(
              `Object ID "${item.id}" was not found in content/_data/objects.yaml.`
            )
          }
        }
      }
    }

    if (pageErrors.length) {
      const relFile = path.relative(rootDir, file) || file
      errors.push(
        new YamlValidationError(file, `Error in ${relFile}:\n  ${pageErrors.join('\n  ')}`)
      )
    }
  }

  return errors
}
