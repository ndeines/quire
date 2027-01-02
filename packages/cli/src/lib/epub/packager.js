import { strToU8, zipSync } from 'fflate'
import crypto from 'node:crypto'
import fs from 'fs-extra'
import path from 'node:path'

const EPUB_MIMETYPE = 'application/epub+zip'

const MEDIA_TYPES = {
  '.css': 'text/css',
  '.eot': 'application/vnd.ms-fontobject',
  '.gif': 'image/gif',
  '.htm': 'application/xhtml+xml',
  '.html': 'application/xhtml+xml',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.ncx': 'application/x-dtbncx+xml',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xhtml': 'application/xhtml+xml',
  '.xml': 'application/xml'
}

/**
 * Escape XML special characters safely.
 *
 * @param  {String} value
 * @return {String}
 */
function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Infer an EPUB3 media-type from explicit `encodingFormat` or file extension.
 *
 * @param  {String} relUrl
 * @param  {String} [explicitType]
 * @return {String}
 */
export function resolveMediaType(relUrl, explicitType) {
  if (explicitType && typeof explicitType === 'string') return explicitType
  const ext = path.extname(relUrl || '').toLowerCase()
  return MEDIA_TYPES[ext] || 'application/octet-stream'
}

/**
 * Convert a relative path into a valid, unique XML NCName `id` for `<manifest><item>`.
 *
 * @param  {String} relUrl
 * @param  {Set<String>} usedIds
 * @return {String}
 */
function makeUniqueItemId(relUrl, usedIds) {
  const baseName = path.basename(relUrl, path.extname(relUrl))
  let candidate = baseName.replace(/[^A-Za-z0-9_.-]/g, '_')
  if (!candidate || !/^[A-Za-z_]/.test(candidate)) {
    candidate = `item_${candidate}`
  }
  if (!usedIds.has(candidate)) {
    usedIds.add(candidate)
    return candidate
  }
  let counter = 1
  while (usedIds.has(`${candidate}_${counter}`)) {
    counter += 1
  }
  const unique = `${candidate}_${counter}`
  usedIds.add(unique)
  return unique
}

/**
 * Normalize an asset URL from `manifest.json` to a POSIX path relative to `ops/`.
 *
 * @param  {String} rawUrl
 * @return {String}
 */
function normalizeManifestUrl(rawUrl) {
  return String(rawUrl || '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
}

const VALID_EPUB_FONT_EXTS = new Set(['.woff2', '.woff', '.otf', '.ttf'])

/**
 * Recursively collect relative POSIX paths of valid EPUB3 core font files under `<inputDir>/_assets/fonts/`.
 * Excludes obsolete `.eot`, `.scss`, and non-font files that trigger EPUBCheck Non-Core Media Type errors.
 *
 * @param  {String} inputDir
 * @return {Array<String>}
 */
function collectFontFiles(inputDir) {
  const fontsDir = path.join(inputDir, '_assets', 'fonts')
  if (!fs.existsSync(fontsDir)) return []
  const results = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase()
        if (VALID_EPUB_FONT_EXTS.has(ext)) {
          results.push(path.relative(inputDir, full).split(path.sep).join('/'))
        }
      }
    }
  }
  walk(fontsDir)
  return results.sort()
}

/**
 * Build a minimal standards-compliant EPUB 3.0 Navigation Document (`nav.xhtml`)
 * when a publication omits a `layout: table-of-contents` page (`rel: 'contents'`).
 *
 * @param  {String} title
 * @param  {String} language
 * @param  {Array<String>} readingOrderHrefs
 * @return {String}
 */
export function buildFallbackNavXhtml(title, language, readingOrderHrefs = []) {
  const items = readingOrderHrefs.map((href, idx) => {
    const label = path.basename(href, path.extname(href)).replace(/^page-\d+_/, '').replace(/[-_]+/g, ' ') || `Section ${idx + 1}`
    return `        <li><a href="${escapeXml(href)}">${escapeXml(label)}</a></li>`
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">`,
    '  <head>',
    '    <meta charset="utf-8" />',
    `    <title>${escapeXml(title || 'Contents')}</title>`,
    '  </head>',
    '  <body>',
    '    <nav epub:type="toc" id="toc">',
    '      <h1>Contents</h1>',
    '      <ol>',
    ...(items.length ? items : ['        <li><a href="nav.xhtml">Contents</a></li>']),
    '      </ol>',
    '    </nav>',
    '  </body>',
    '</html>',
    ''
  ].join('\n')
}

/**
 * Build standard EPUB3 `META-INF/container.xml` pointing to `ops/package.opf`.
 *
 * @return {String}
 */
export function buildContainerXml() {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">',
    '  <rootfiles>',
    '    <rootfile full-path="ops/package.opf" media-type="application/oebps-package+xml"/>',
    '  </rootfiles>',
    '</container>',
    ''
  ].join('\n')
}

/**
 * Build an EPUB 3.0 `ops/package.opf` XML document from Quire's W3C Publication Manifest
 * (`_epub/manifest.json`) plus any extra font resources discovered on disk.
 *
 * @param  {Object} manifest
 * @param  {Object} [options]
 * @param  {Array<String>} [options.extraFiles=[]]
 * @param  {Function} [options.fileExists]  Optional existence predicate `(relUrl) => boolean`
 * @return {{ opfXml: String, includedFiles: Array<String>, syntheticFiles: Object<string, string> }}
 */
export function buildPackageOpf(manifest, { extraFiles = [], fileExists } = {}) {
  const rawLang = Array.isArray(manifest.languages)
    ? (manifest.languages[0] || 'en')
    : (manifest.languages || 'en')
  const language = String(rawLang).trim() || 'en'
  const pubId = manifest.id ? String(manifest.id).trim() : `urn:uuid:${crypto.randomUUID()}`

  // EPUB 3 requires `dcterms:modified` in `YYYY-MM-DDThh:mm:ssZ` format
  const modified = typeof manifest.dateModified === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(manifest.dateModified)
    ? manifest.dateModified
    : new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')

  const metaLines = [
    `    <meta property="dcterms:modified">${escapeXml(modified)}</meta>`,
    `    <dc:identifier id="pub-id">${escapeXml(pubId)}</dc:identifier>`,
    `    <dc:title>${escapeXml(manifest.title || 'Untitled Publication')}</dc:title>`,
    `    <dc:language>${escapeXml(language)}</dc:language>`
  ]

  if (manifest.rights) {
    metaLines.push(`    <dc:rights>${escapeXml(manifest.rights)}</dc:rights>`)
  }
  if (manifest.description) {
    metaLines.push(`    <dc:description>${escapeXml(manifest.description)}</dc:description>`)
  }

  const publishers = Array.isArray(manifest.publisher)
    ? manifest.publisher
    : (manifest.publisher ? [manifest.publisher] : [])
  for (const pub of publishers) {
    if (pub) metaLines.push(`    <dc:publisher>${escapeXml(pub)}</dc:publisher>`)
  }

  const creators = Array.isArray(manifest.creators) ? manifest.creators : []
  creators.forEach((creator, idx) => {
    const name = typeof creator === 'string' ? creator : creator?.name
    if (!name) return
    const creatorId = `creator-${idx + 1}`
    metaLines.push(`    <dc:creator id="${creatorId}">${escapeXml(name)}</dc:creator>`)
    if (creator?.role) {
      metaLines.push(`    <meta refines="#${creatorId}" property="role" scheme="marc:relators">${escapeXml(creator.role)}</meta>`)
    }
    if (creator?.['file-as']) {
      metaLines.push(`    <meta refines="#${creatorId}" property="file-as">${escapeXml(creator['file-as'])}</meta>`)
    }
  })

  const contributors = Array.isArray(manifest.contributors) ? manifest.contributors : []
  contributors.forEach((contributor, idx) => {
    const name = typeof contributor === 'string' ? contributor : contributor?.name
    if (!name) return
    const contribId = `contributor-${idx + 1}`
    metaLines.push(`    <dc:contributor id="${contribId}">${escapeXml(name)}</dc:contributor>`)
    if (contributor?.role) {
      metaLines.push(`    <meta refines="#${contribId}" property="role" scheme="marc:relators">${escapeXml(contributor.role)}</meta>`)
    }
    if (contributor?.['file-as']) {
      metaLines.push(`    <meta refines="#${contribId}" property="file-as">${escapeXml(contributor['file-as'])}</meta>`)
    }
  })

  const addSchemaMeta = (prop, values, { skipUnknown = false } = {}) => {
    const list = Array.isArray(values) ? values : (values ? [values] : [])
    for (const val of list) {
      if (!val) continue
      if (skipUnknown && String(val).trim().toLowerCase() === 'unknown') continue
      metaLines.push(`    <meta property="schema:${prop}">${escapeXml(val)}</meta>`)
    }
  }
  addSchemaMeta('accessMode', manifest.accessMode)
  addSchemaMeta('accessModeSufficient', manifest.accessModeSufficient)
  addSchemaMeta('accessibilityFeature', manifest.accessibilityFeature, { skipUnknown: true })
  addSchemaMeta('accessibilityHazard', manifest.accessibilityHazard, { skipUnknown: true })
  addSchemaMeta('accessibilitySummary', manifest.accessibilitySummary)

  const usedIds = new Set()
  const seenUrls = new Set()
  const manifestLines = []
  const spineLines = []
  const includedFiles = []
  const readingOrderHrefs = []
  const syntheticFiles = {}
  let hasNavItem = false

  const addManifestItem = (entry, { inSpine = false, isSynthetic = false } = {}) => {
    const rawUrl = typeof entry === 'string' ? entry : entry?.url
    if (!rawUrl || /^https?:\/\//i.test(rawUrl)) return
    const href = normalizeManifestUrl(rawUrl)
    if (!href || seenUrls.has(href)) return
    if (!isSynthetic && typeof fileExists === 'function' && !fileExists(href)) {
      return
    }
    seenUrls.add(href)
    if (!isSynthetic) {
      includedFiles.push(href)
    }

    const id = makeUniqueItemId(href, usedIds)
    const mediaType = resolveMediaType(href, typeof entry === 'object' ? entry.encodingFormat : undefined)

    const props = new Set()
    if (typeof entry === 'object' && Array.isArray(entry.properties)) {
      entry.properties.forEach((p) => { if (p) props.add(String(p)) })
    }
    if (typeof entry === 'object' && entry.rel === 'contents') {
      props.add('nav')
    }
    if (typeof entry === 'object' && entry.rel === 'cover-image') {
      props.add('cover-image')
    }
    if (props.has('nav')) {
      hasNavItem = true
    }

    const propsAttr = props.size > 0 ? ` properties="${escapeXml([...props].join(' '))}"` : ''
    manifestLines.push(
      `    <item id="${escapeXml(id)}" href="${escapeXml(href)}" media-type="${escapeXml(mediaType)}"${propsAttr}/>`
    )

    if (inSpine) {
      readingOrderHrefs.push(href)
      spineLines.push(`    <itemref idref="${escapeXml(id)}" linear="yes"/>`)
    }
  }

  for (const page of manifest.readingOrder || []) {
    addManifestItem(page, { inSpine: true })
  }
  for (const res of manifest.resources || []) {
    addManifestItem(res, { inSpine: false })
  }
  for (const extra of extraFiles) {
    addManifestItem({ url: extra }, { inSpine: false })
  }

  // EPUB 3.0 requires exactly one Navigation Document (`properties="nav"`)
  if (!hasNavItem) {
    const fallbackHref = seenUrls.has('nav.xhtml') ? 'quire-nav.xhtml' : 'nav.xhtml'
    syntheticFiles[fallbackHref] = buildFallbackNavXhtml(manifest.title || 'Contents', language, readingOrderHrefs)
    addManifestItem(
      { encodingFormat: 'application/xhtml+xml', properties: ['nav'], url: fallbackHref },
      { inSpine: false, isSynthetic: true }
    )
  }

  const opfXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" xml:lang="${escapeXml(language)}" unique-identifier="pub-id">`,
    '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">',
    ...metaLines,
    '  </metadata>',
    '  <manifest>',
    ...manifestLines,
    '  </manifest>',
    '  <spine>',
    ...spineLines,
    '  </spine>',
    '</package>',
    ''
  ].join('\n')

  return { includedFiles, opfXml, syntheticFiles }
}

/**
 * Package a Quire `_epub/` build directory (containing `manifest.json`, XHTML pages,
 * CSS, images, and optional fonts) into a standards-compliant EPUB 3.0 `.epub` archive.
 *
 * Per EPUB OCF 3.2:
 * - `mimetype` is written as the first ZIP entry, uncompressed (`level: 0`), with exact
 *   ASCII content `application/epub+zip`.
 *
 * @param  {String} inputDir
 * @param  {String} outputPath
 * @param  {Object} [options]
 * @return {Promise<Buffer>}
 */
export async function packageEpubFromManifest(inputDir, outputPath, options = {}) {
  const manifestPath = path.join(inputDir, 'manifest.json')
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`EPUB manifest not found at ${manifestPath}. Run "quire build" first.`)
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  const fontFiles = collectFontFiles(inputDir)
  const { includedFiles, opfXml, syntheticFiles } = buildPackageOpf(manifest, {
    extraFiles: fontFiles,
    fileExists: (relFile) => {
      const absFile = path.join(inputDir, relFile)
      const exists = fs.existsSync(absFile)
      if (!exists && options.debug) {
        console.warn(`[CLI:lib/epub] Manifest asset missing on disk, excluding from OPF: ${absFile}`)
      }
      return exists
    }
  })

  // Object insertion order in JS guarantees `mimetype` is the very first entry in the ZIP
  const zipEntries = {
    mimetype: [strToU8(EPUB_MIMETYPE), { level: 0 }],
    'META-INF/container.xml': [strToU8(buildContainerXml()), { level: 6 }],
    'ops/package.opf': [strToU8(opfXml), { level: 6 }]
  }

  for (const [relFile, content] of Object.entries(syntheticFiles)) {
    zipEntries[`ops/${relFile}`] = [strToU8(content), { level: 6 }]
  }

  for (const relFile of includedFiles) {
    const absFile = path.join(inputDir, relFile)
    const bytes = await fs.promises.readFile(absFile)
    zipEntries[`ops/${relFile}`] = [new Uint8Array(bytes), { level: 6 }]
  }

  const epubBytes = zipSync(zipEntries)
  const buffer = Buffer.from(epubBytes)

  if (outputPath) {
    fs.ensureDirSync(path.dirname(outputPath))
    await fs.promises.writeFile(outputPath, buffer)
  }

  return buffer
}
