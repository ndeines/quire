import { PLACEHOLDER_PNG_BASE64, slugifyName } from './archetypes.js'
import fs from 'fs-extra'
import path from 'node:path'
import yaml from 'js-yaml'

/**
 * Recursively collect frontmatter `order` numbers across markdown files in a directory
 *
 * @param  {String} dir
 * @param  {Array}  orders
 * @return {Array<Number>}
 */
function collectOrders(dir, orders = []) {
  if (!fs.existsSync(dir)) return orders
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      collectOrders(fullPath, orders)
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      const raw = fs.readFileSync(fullPath, 'utf8')
      const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
      if (!match) continue
      try {
        const fm = yaml.load(match[1])
        if (typeof fm?.order === 'number' && Number.isFinite(fm.order)) {
          orders.push(fm.order)
        }
      } catch {
        // ignore unparseable files when scanning for next order
      }
    }
  }
  return orders
}

/**
 * Collect frontmatter `order` numbers in a single directory (non-recursive)
 */
function collectDirectOrders(dir) {
  const orders = []
  if (!fs.existsSync(dir)) return orders
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue
    const raw = fs.readFileSync(path.join(dir, entry.name), 'utf8')
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
    if (!match) continue
    try {
      const fm = yaml.load(match[1])
      if (typeof fm?.order === 'number' && Number.isFinite(fm.order)) {
        orders.push(fm.order)
      }
    } catch {
      // ignore unparseable files
    }
  }
  return orders
}

/**
 * Determine the next non-colliding `order` integer for a new page or catalogue entry
 *
 * @param  {String} projectRoot
 * @param  {String} [section]   Optional subdirectory under content/ (e.g. 'catalogue')
 * @return {Number}
 */
export function getNextOrder(projectRoot, section = '') {
  const contentDir = path.join(projectRoot, 'content')
  const allOrders = new Set(collectOrders(contentDir))

  if (section) {
    const sectionDir = path.join(contentDir, section)
    const sectionOrders = collectOrders(sectionDir)
    let candidate = sectionOrders.length ? Math.max(...sectionOrders) + 1 : 101
    while (allOrders.has(candidate)) {
      candidate += 1
    }
    return candidate
  }

  // Place regular top-level pages after existing top-level body pages (< 100) before catalogue/backmatter
  const directOrders = collectDirectOrders(contentDir).filter((n) => n < 100)
  let candidate = directOrders.length ? Math.max(...directOrders) + 10 : 10
  while (allOrders.has(candidate)) {
    candidate += 1
  }
  return candidate
}

/**
 * Create a new Markdown page with properly quoted YAML frontmatter
 *
 * @param  {String} projectRoot
 * @param  {Object} params
 * @return {Object} { filePath, order, relativePath }
 */
export function addPage(projectRoot, params = {}) {
  const title = String(params.title || '').trim()
  if (!title) {
    throw new Error('A page title is required.')
  }

  const layout = params.layout || 'page'
  const section = params.section ? slugifyName(params.section, '') : ''
  const slug = slugifyName(params.slug || title, 'new-page')
  const order = params.order !== undefined && params.order !== ''
    ? Number(params.order)
    : getNextOrder(projectRoot, section)

  if (!Number.isFinite(order)) {
    throw new Error(`Invalid order value "${params.order}". Order must be a number.`)
  }

  const targetDir = section
    ? path.join(projectRoot, 'content', section)
    : path.join(projectRoot, 'content')
  fs.ensureDirSync(targetDir)

  const filePath = path.join(targetDir, `${slug}.md`)
  if (fs.existsSync(filePath)) {
    const rel = path.relative(projectRoot, filePath)
    throw new Error(`Page already exists at "${rel}". Choose a different title or filename.`)
  }

  const frontmatterLines = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `layout: ${layout}`,
    `order: ${order}`
  ]

  if (params.subtitle) {
    frontmatterLines.push(`subtitle: ${JSON.stringify(String(params.subtitle))}`)
  }

  if (params.contributor) {
    frontmatterLines.push('contributor:')
    frontmatterLines.push(`  - id: ${JSON.stringify(String(params.contributor))}`)
  }

  frontmatterLines.push('---', '', `Write content for *${title}* here.`, '')

  fs.writeFileSync(filePath, frontmatterLines.join('\n'))

  return {
    filePath,
    order,
    relativePath: path.relative(projectRoot, filePath)
  }
}

/**
 * Find the next unused numeric ID (for objects.yaml), `cat-N` ID (for figures.yaml),
 * and non-colliding `catalogue/<N>.md` filename
 */
function getNextCatalogueIds(objectsDoc, figuresDoc, catalogueDir) {
  const existingObjectIds = new Set(
    (objectsDoc?.object_list || []).map((item) => String(item?.id))
  )
  const existingFigureIds = new Set(
    (figuresDoc?.figure_list || []).map((item) => String(item?.id))
  )

  let index = (objectsDoc?.object_list || []).length + 1
  while (
    existingObjectIds.has(String(index)) ||
    existingFigureIds.has(`cat-${index}`) ||
    (catalogueDir && fs.existsSync(path.join(catalogueDir, `${index}.md`)))
  ) {
    index += 1
  }

  return {
    figureId: `cat-${index}`,
    index,
    objectId: String(index)
  }
}

/**
 * Add a new artwork/catalogue entry atomically across:
 *   1. content/_assets/images/figures/<image>
 *   2. content/_data/figures.yaml
 *   3. content/_data/objects.yaml
 *   4. content/catalogue/<slug>.md (and catalogue/index.md if missing)
 *
 * @param  {String} projectRoot
 * @param  {Object} params
 * @return {Object} Summary of created IDs and touched files
 */
export function addArtwork(projectRoot, params = {}) {
  const title = String(params.title || '').trim()
  if (!title) {
    throw new Error('An artwork title is required.')
  }

  const dataDir = path.join(projectRoot, 'content', '_data')
  const figuresFile = path.join(dataDir, 'figures.yaml')
  const objectsFile = path.join(dataDir, 'objects.yaml')
  const figuresDir = path.join(projectRoot, 'content', '_assets', 'images', 'figures')
  const catalogueDir = path.join(projectRoot, 'content', 'catalogue')

  fs.ensureDirSync(dataDir)
  fs.ensureDirSync(figuresDir)
  fs.ensureDirSync(catalogueDir)

  const figuresDoc = fs.existsSync(figuresFile)
    ? (yaml.load(fs.readFileSync(figuresFile, 'utf8')) || { figure_list: [] })
    : { figure_list: [] }
  if (!Array.isArray(figuresDoc.figure_list)) figuresDoc.figure_list = []

  const objectsDoc = fs.existsSync(objectsFile)
    ? (yaml.load(fs.readFileSync(objectsFile, 'utf8')) || {})
    : {}
  if (!Array.isArray(objectsDoc.object_list)) objectsDoc.object_list = []
  const isBootstrapping = objectsDoc.object_list.length === 0
  if (!Array.isArray(objectsDoc.object_filters) || (isBootstrapping && objectsDoc.object_filters.length === 0)) {
    objectsDoc.object_filters = ['artist', 'year']
  }
  if (!Array.isArray(objectsDoc.object_card) || (isBootstrapping && objectsDoc.object_card.length === 0)) {
    objectsDoc.object_card = ['thumbnail', 'title', 'artist', 'year']
  }
  if (!Array.isArray(objectsDoc.object_display_order) || (isBootstrapping && objectsDoc.object_display_order.length === 0)) {
    objectsDoc.object_display_order = ['artist', 'year', 'medium', 'dimensions', 'location']
  }

  const { figureId, index, objectId } = getNextCatalogueIds(objectsDoc, figuresDoc, catalogueDir)
  const slug = slugifyName(params.slug || objectId, objectId)
  const entryPath = path.join(catalogueDir, `${slug}.md`)
  if (fs.existsSync(entryPath)) {
    throw new Error(`Catalogue entry already exists at "${path.relative(projectRoot, entryPath)}".`)
  }

  // Handle image copy or clean placeholder
  let imageFilename
  let zoomEnabled = Boolean(params.zoom)
  if (params.imagePath) {
    const resolvedSource = path.resolve(params.imagePath)
    if (!fs.existsSync(resolvedSource)) {
      throw new Error(`Image file not found at "${params.imagePath}".`)
    }
    const ext = path.extname(resolvedSource) || '.jpg'
    const baseSlug = slugifyName(path.basename(resolvedSource, ext), figureId)
    imageFilename = `${baseSlug}${ext.toLowerCase()}`
    const destPath = path.join(figuresDir, imageFilename)
    if (resolvedSource !== destPath) {
      fs.copyFileSync(resolvedSource, destPath)
    }
  } else {
    imageFilename = `${figureId}-placeholder.png`
    fs.writeFileSync(
      path.join(figuresDir, imageFilename),
      Buffer.from(PLACEHOLDER_PNG_BASE64, 'base64')
    )
    zoomEnabled = false
  }

  const label = params.label || `Cat. ${index}`
  const artist = params.artist || 'Unknown Artist'
  const rawYear = params.year !== undefined && String(params.year).trim() !== ''
    ? String(params.year).trim()
    : String(new Date().getFullYear())
  const parsedYear = /^\d{4}$/.test(rawYear) ? Number(rawYear) : rawYear
  const caption = params.caption || `${artist}, *${title}*, ${rawYear}.`

  const figureEntry = {
    alt: params.alt || `${title} by ${artist}`,
    caption,
    credit: params.credit || '',
    id: figureId,
    label,
    src: `figures/${imageFilename}`,
    zoom: zoomEnabled
  }
  figuresDoc.figure_list.push(figureEntry)

  const objectEntry = {
    artist,
    dimensions: params.dimensions || '',
    figure: [{ id: figureId }],
    id: objectId,
    location: params.location || '',
    medium: params.medium || '',
    title,
    year: parsedYear
  }
  if (params.link) {
    objectEntry.link = params.link
  }
  objectsDoc.object_list.push(objectEntry)

  // Ensure catalogue/index.md exists so the objects-page renders
  const catalogueIndexPath = path.join(catalogueDir, 'index.md')
  let createdIndex = false
  if (!fs.existsSync(catalogueIndexPath)) {
    fs.writeFileSync(
      catalogueIndexPath,
      [
        '---',
        'title: "Catalogue"',
        'layout: objects-page',
        'order: 100',
        'search: false',
        '---',
        ''
      ].join('\n')
    )
    createdIndex = true
  }

  const order = getNextOrder(projectRoot, 'catalogue')
  const entryContent = [
    '---',
    `label: ${JSON.stringify(label)}`,
    `title: ${JSON.stringify(title)}`,
    'layout: entry',
    `order: ${order}`,
    'presentation: side-by-side',
    'object:',
    `  - id: ${JSON.stringify(objectId)}`,
    '---',
    '',
    `Add curatorial commentary for *${title}* here.`,
    ''
  ].join('\n')

  fs.writeFileSync(figuresFile, yaml.dump(figuresDoc, { lineWidth: -1 }))
  fs.writeFileSync(objectsFile, yaml.dump(objectsDoc, { lineWidth: -1 }))
  fs.writeFileSync(entryPath, entryContent)

  return {
    createdIndex,
    entryPath: path.relative(projectRoot, entryPath),
    figureId,
    imageSrc: `figures/${imageFilename}`,
    objectId,
    order
  }
}
