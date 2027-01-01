import chalkFactory from '#lib/chalk/index.js'
import fs from 'node:fs'
import path from 'node:path'

const logger = chalkFactory('plugins:outline')

/**
 * Normalize a page path from `outline.yaml` or Eleventy's `page.inputPath`
 * into a canonical POSIX path relative to `content/` (e.g. `catalogue/1.md`).
 *
 * @param  {String} filePath
 * @param  {String} [inputDir='content']
 * @return {String}
 */
export function normalizeOutlinePath (filePath, inputDir = 'content') {
  if (typeof filePath !== 'string') return ''
  let normalized = filePath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')

  const normalizedInput = String(inputDir || 'content')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+|\/+$/g, '')

  if (normalizedInput && normalized.startsWith(`${normalizedInput}/`)) {
    normalized = normalized.slice(normalizedInput.length + 1)
  }

  return normalized.replace(/\/+$/, '')
}

/**
 * Build a lookup map of normalized paths (and extensionless / index aliases)
 * from `outline.yaml`'s `pages` array.
 *
 * @param  {Object|null|undefined} outline
 * @param  {String} [inputDir='content']
 * @return {{ entries: Map<String, Object>, count: Number }|null}
 */
export function buildOutlineIndex (outline, inputDir = 'content') {
  if (!outline || typeof outline !== 'object' || !Array.isArray(outline.pages) || outline.pages.length === 0) {
    return null
  }

  const entries = new Map()
  let count = 0

  for (const item of outline.pages) {
    let rawPath
    let toc
    let menu

    if (typeof item === 'string') {
      rawPath = item
    } else if (item && typeof item === 'object' && typeof item.path === 'string') {
      rawPath = item.path
      if (typeof item.toc === 'boolean') toc = item.toc
      if (typeof item.menu === 'boolean') menu = item.menu
    } else {
      continue
    }

    const canonical = normalizeOutlinePath(rawPath, inputDir)
    if (!canonical) continue

    count += 1
    const record = {
      index: count - 1,
      menu,
      order: count * 10,
      path: canonical,
      toc
    }

    // Store exact normalized path
    if (!entries.has(canonical)) {
      entries.set(canonical, record)
    }

    // Also allow extensionless or folder-style aliases in outline.yaml
    if (!canonical.endsWith('.md')) {
      const mdAlias = `${canonical}.md`
      if (!entries.has(mdAlias)) {
        entries.set(mdAlias, record)
      }
      const indexAlias = `${canonical}/index.md`
      if (!entries.has(indexAlias)) {
        entries.set(indexAlias, record)
      }
    }
  }

  return count > 0 ? { count, entries } : null
}

/**
 * Look up the outline entry for an Eleventy `page.inputPath`.
 *
 * @param  {Object|null|undefined} outline
 * @param  {String} inputPath
 * @param  {String} [inputDir='content']
 * @return {{ entry: Object|null, count: Number }|null}
 */
export function resolveOutlineEntry (outline, inputPath, inputDir = 'content') {
  const index = buildOutlineIndex(outline, inputDir)
  if (!index) return null

  const normalized = normalizeOutlinePath(inputPath, inputDir)
  const entry = index.entries.get(normalized) || null
  return { count: index.count, entry }
}

/**
 * Compute page `order` from optional `outline.yaml`, falling back to frontmatter `order`.
 * When `outline.yaml` is absent, returns `data.order` untouched (100% backwards-compatible).
 * When `outline.yaml` is active, listed pages receive `(index + 1) * 10` and any unlisted
 * pages are safely placed after all outlined pages without order collisions.
 *
 * @param  {Object} data Eleventy template data cascade object
 * @return {Number|undefined}
 */
export function resolveOutlineOrder (data) {
  const inputDir = data.directoryConfig?.inputDir || 'content'
  const resolved = resolveOutlineEntry(data.outline, data.page?.inputPath, inputDir)
  if (!resolved) {
    return data.order
  }
  if (resolved.entry) {
    return resolved.entry.order
  }
  const frontmatterOrder = Number(data.order)
  const offset = Number.isFinite(frontmatterOrder) ? frontmatterOrder : 0
  return (resolved.count + 1) * 100 + offset
}

/**
 * Compute page `toc` or `menu` visibility flag from optional `outline.yaml`,
 * falling back to frontmatter when unset or when `outline.yaml` is absent.
 *
 * @param  {Object} data
 * @param  {'toc'|'menu'} flagName
 * @return {Boolean|undefined}
 */
export function resolveOutlineFlag (data, flagName) {
  const inputDir = data.directoryConfig?.inputDir || 'content'
  const resolved = resolveOutlineEntry(data.outline, data.page?.inputPath, inputDir)
  if (resolved?.entry && typeof resolved.entry[flagName] === 'boolean') {
    return resolved.entry[flagName]
  }
  return data[flagName]
}

/**
 * Eleventy plugin that validates optional `content/_data/outline.yaml` paths
 * and emits friendly warnings if any listed page is missing on disk.
 *
 * @param  {Object} eleventyConfig
 */
export default function (eleventyConfig) {
  const outline = eleventyConfig.globalData?.outline
  const inputDir = eleventyConfig.globalData?.directoryConfig?.inputDir || 'content'
  if (!outline || !Array.isArray(outline.pages)) return

  for (const item of outline.pages) {
    const rawPath = typeof item === 'string' ? item : item?.path
    if (!rawPath || typeof rawPath !== 'string') continue

    const canonical = normalizeOutlinePath(rawPath, inputDir)
    const candidates = [
      path.resolve(inputDir, canonical),
      path.resolve(inputDir, `${canonical}.md`),
      path.resolve(inputDir, canonical, 'index.md')
    ]
    const exists = candidates.some((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile())
    if (!exists) {
      logger.warn(`outline.yaml references "${rawPath}", which was not found under "${inputDir}/".`)
    }
  }
}
