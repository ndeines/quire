import { addArtwork, addPage } from '#src/lib/quire/content-helpers.js'
import {
  buildDevcontainerConfig,
  buildGitHubActionsWorkflow,
  buildNetlifyConfig,
  buildVscodeSettings,
  detectGitBranch,
  writeScaffoldFile
} from '#src/lib/quire/deploy-templates.js'
import { isDecoupledProject } from '#lib/11ty/paths.js'
import { normalizeOutlinePath, validateOutlinePaths } from '#src/validators/utils.js'
import { readEngineVersion } from '#lib/quire/project-info.js'
import { resolveStaticPath, streamStaticFile } from '#lib/http/static.js'
import { validateProject } from '#src/validators/project.js'
import { detectPdfBrowser } from '#lib/pdf/browser-detect.js'
import { execa } from 'execa'
import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { slugifyName } from '#src/lib/quire/archetypes.js'
import yaml from 'js-yaml'
import yamlValidation from '#src/validators/validate-yaml.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CLI_BIN_PATH = path.resolve(__dirname, '..', '..', '..', 'bin', 'cli.js')
const STUDIO_UI_PATH = path.join(__dirname, 'ui.html')

const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'])
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

/**
 * Safely resolve a relative Markdown file path inside `<projectRoot>/content/`.
 * Rejects path traversal and non-Markdown files.
 *
 * @param  {String} projectRoot
 * @param  {String} relPath
 * @return {String|null}
 */
export function resolveContentMarkdownPath(projectRoot, relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) return null
  const cleaned = relPath.trim().replace(/\\/g, '/').replace(/^\/+/, '').replace(/^content\//, '')
  if (!cleaned.endsWith('.md')) return null
  const firstSegment = cleaned.split('/')[0]
  if (firstSegment.startsWith('_') || firstSegment.startsWith('.')) return null

  const contentRoot = path.resolve(projectRoot, 'content')
  const target = path.resolve(contentRoot, cleaned)
  if (!target.startsWith(`${contentRoot}${path.sep}`)) return null
  return target
}

/**
 * Safely resolve an image path strictly inside `<projectRoot>/content/_assets/images/`.
 * Rejects path traversal (`..`), absolute escapes, and symlinks pointing outside the images root.
 *
 * @param  {String} projectRoot
 * @param  {String} imageSrc
 * @return {String|null}
 */
export function resolveSafeImagePath(projectRoot, imageSrc) {
  if (typeof imageSrc !== 'string' || !imageSrc.trim()) return null
  const cleaned = imageSrc.trim().replace(/\\/g, '/').replace(/^\/+/, '')
  if (!cleaned || cleaned.includes('\0')) return null

  const imagesRoot = path.resolve(projectRoot, 'content', '_assets', 'images')
  const candidate = path.resolve(imagesRoot, cleaned)
  if (!candidate.startsWith(`${imagesRoot}${path.sep}`)) return null

  if (fs.existsSync(candidate) && fs.existsSync(imagesRoot)) {
    try {
      const realRoot = fs.realpathSync(imagesRoot)
      const realCandidate = fs.realpathSync(candidate)
      if (!realCandidate.startsWith(`${realRoot}${path.sep}`)) return null
    } catch {
      return null
    }
  }
  return candidate
}

/**
 * Safely resolve a catalogue entry Markdown file strictly inside `<projectRoot>/content/catalogue/`.
 *
 * @param  {String} projectRoot
 * @param  {String} id
 * @return {String|null}
 */
export function resolveSafeCatalogueEntryPath(projectRoot, id) {
  const safeId = String(id ?? '').trim()
  if (!safeId || safeId.includes('/') || safeId.includes('\\') || safeId.includes('..') || safeId.includes('\0')) {
    return null
  }
  const catalogueRoot = path.resolve(projectRoot, 'content', 'catalogue')
  const candidate = path.resolve(catalogueRoot, `${safeId}.md`)
  if (!candidate.startsWith(`${catalogueRoot}${path.sep}`)) return null
  return candidate
}

/**
 * Save a base64-encoded image safely inside `<projectRoot>/content/_assets/images/`.
 *
 * @param  {String} projectRoot
 * @param  {Object} payload
 * @param  {String} payload.filename
 * @param  {String} payload.dataBase64
 * @param  {String} [payload.folder='figures']  Only '' or 'figures' allowed
 * @return {{ filename: String, previewUrl: String, relativePath: String, sizeBytes: Number, src: String }}
 */
export function saveUploadedImage(projectRoot, { dataBase64, filename, folder = 'figures' } = {}) {
  if (typeof filename !== 'string' || !filename.trim()) {
    throw new Error('Image filename is required.')
  }
  if (typeof dataBase64 !== 'string' || !dataBase64.trim()) {
    throw new Error('Image data is required.')
  }

  const rawExt = path.extname(filename)
  const ext = rawExt.toLowerCase()
  if (!ALLOWED_IMAGE_EXTS.has(ext)) {
    throw new Error(`Unsupported image format "${ext || '(none)'}". Allowed formats: ${[...ALLOWED_IMAGE_EXTS].join(', ')}.`)
  }

  const safeFolder = folder === '' ? '' : 'figures'
  const baseSlug = slugifyName(path.basename(filename, rawExt), 'uploaded-image')
  const safeName = `${baseSlug}${ext}`

  const stripped = dataBase64.replace(/^data:[^;]+;base64,/i, '').trim()
  const buffer = Buffer.from(stripped, 'base64')
  if (buffer.length === 0) {
    throw new Error('Uploaded image file is empty.')
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Uploaded image exceeds the 10 MB limit.')
  }

  const imagesRoot = path.resolve(projectRoot, 'content', '_assets', 'images')
  const targetDir = safeFolder ? path.join(imagesRoot, safeFolder) : imagesRoot
  const targetPath = path.resolve(targetDir, safeName)
  if (!targetPath.startsWith(`${imagesRoot}${path.sep}`)) {
    throw new Error('Invalid image upload destination.')
  }

  fs.ensureDirSync(targetDir)
  fs.writeFileSync(targetPath, buffer)

  const src = safeFolder ? `${safeFolder}/${safeName}` : safeName
  return {
    filename: safeName,
    previewUrl: `/content-images/${src}`,
    relativePath: path.relative(projectRoot, targetPath).split(path.sep).join('/'),
    sizeBytes: buffer.length,
    src
  }
}

/**
 * Recursively scan all author Markdown pages under `<projectRoot>/content/`.
 *
 * @param  {String} projectRoot
 * @return {Array<Object>}
 */
export function scanProjectPages(projectRoot) {
  const contentDir = path.join(projectRoot, 'content')
  const pages = []

  const walk = (dir) => {
    if (!fs.existsSync(dir)) return
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath)
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const relPath = path.relative(contentDir, fullPath).split(path.sep).join('/')
        const raw = fs.readFileSync(fullPath, 'utf8')
        const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
        let fm = {}
        if (match) {
          try {
            fm = yaml.load(match[1]) || {}
          } catch {
            fm = {}
          }
        }
        pages.push({
          layout: fm.layout || 'page',
          menu: fm.menu !== false,
          order: typeof fm.order === 'number' ? fm.order : 9999,
          path: relPath,
          title: fm.title || path.basename(relPath, '.md'),
          toc: fm.toc !== false
        })
      }
    }
  }

  walk(contentDir)
  pages.sort((a, b) => a.order - b.order || a.path.localeCompare(b.path))
  return pages
}

/**
 * Run project-wide YAML, outline, image, and frontmatter validation without exiting the process.
 *
 * @param  {String} projectRoot
 * @return {{ ok: Boolean, errors: Array<String> }}
 */
export function runProjectValidation(projectRoot) {
  const { errors, ok } = validateProject(projectRoot)
  return { errors, ok }
}

/**
 * Clean empty strings out of a nested theme config object so saved `theme.yaml` stays concise,
 * while preserving unknown top-level keys (so schema validation rejects them) and `local_fonts` arrays.
 */
function pruneEmptyThemeFields(input) {
  if (!input || typeof input !== 'object') return {}
  const knownSections = new Set(['colors', 'typography', 'layout', 'print'])
  const result = {}
  for (const [section, rawSection] of Object.entries(input)) {
    if (!knownSections.has(section)) {
      result[section] = rawSection
      continue
    }
    if (!rawSection || typeof rawSection !== 'object') continue
    const cleaned = {}
    for (const [key, val] of Object.entries(rawSection)) {
      if (val === undefined || val === null) continue
      if (key === 'local_fonts' && Array.isArray(val)) {
        const cleanFonts = val
          .filter((item) => item && typeof item === 'object' && String(item.family || '').trim() && String(item.src || '').trim())
          .map((item) => {
            const entry = {
              family: String(item.family).trim(),
              src: String(item.src).trim()
            }
            if (item.weight !== undefined && item.weight !== null && String(item.weight).trim()) {
              entry.weight = item.weight
            }
            if (item.style && String(item.style).trim()) {
              entry.style = String(item.style).trim()
            }
            return entry
          })
        if (cleanFonts.length > 0) {
          cleaned.local_fonts = cleanFonts
        }
        continue
      }
      if (typeof val === 'string' && !val.trim()) continue
      cleaned[key] = typeof val === 'string' ? val.trim() : val
    }
    if (Object.keys(cleaned).length > 0) {
      result[section] = cleaned
    }
  }
  return result
}

/**
 * Extract leading comment block (if any) from an existing YAML file so saves preserve author notes.
 */
function extractLeadingComments(filePath) {
  if (!fs.existsSync(filePath)) return ''
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
  const headerLines = []
  for (const line of lines) {
    if (line.trim().startsWith('#') || (headerLines.length > 0 && line.trim() === '')) {
      headerLines.push(line)
    } else {
      break
    }
  }
  return headerLines.length ? `${headerLines.join('\n').trimEnd()}\n\n` : ''
}

/**
 * Validate a YAML payload against the existing schema pipeline before committing to disk.
 * Uses an isolated per-request temp directory in `os.tmpdir()` to avoid concurrent save races.
 */
function validateYamlTextBeforeSave(targetPath, yamlText, projectRoot) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-studio-validate-'))
  const stagedFile = path.join(tempDir, path.basename(targetPath))
  try {
    fs.writeFileSync(stagedFile, yamlText, 'utf8')
    yamlValidation(stagedFile, projectRoot)
  } catch (error) {
    const cleanPath = path.relative(projectRoot, targetPath) || path.basename(targetPath)
    if (error.reason) {
      error.reason = error.reason.replaceAll(stagedFile, cleanPath)
    }
    if (error.message) {
      error.message = error.message.replaceAll(stagedFile, cleanPath)
    }
    throw error
  } finally {
    fs.removeSync(tempDir)
  }
}

/**
 * Parse a JSON request body safely with a 15 MB cap (allowing base64 image uploads up to 10 MB).
 * Buffers raw bytes before UTF-8 decoding so multi-byte characters split across TCP chunks never corrupt.
 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let totalBytes = 0
    let exceeded = false
    req.on('data', (chunk) => {
      if (exceeded) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      totalBytes += buf.length
      if (totalBytes > 15 * 1024 * 1024) {
        exceeded = true
        reject(new Error('Request body exceeds 15 MB limit.'))
        req.destroy()
        return
      }
      chunks.push(buf)
    })
    req.on('end', () => {
      if (exceeded) return
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw.trim()) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new Error('Invalid JSON payload.'))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8'
  })
  res.end(JSON.stringify(payload))
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Guard against DNS rebinding by requiring the Host header to target loopback
 * (and match the active listening port when one is bound).
 */
export function isAllowedHost(req, listenPort) {
  const hostHeader = req.headers.host
  if (!hostHeader) return true
  try {
    const parsed = new URL(`http://${hostHeader}`)
    if (!LOOPBACK_HOSTS.has(parsed.hostname)) return false
    if (listenPort && parsed.port && String(parsed.port) !== String(listenPort)) return false
    return true
  } catch {
    return false
  }
}

/**
 * Verify that mutating requests originate from the exact local Studio server origin
 * when an Origin header is sent (blocking cross-site and cross-port localhost CSRF).
 */
export function isAllowedOrigin(req, listenPort) {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    const parsed = new URL(origin)
    if (!LOOPBACK_HOSTS.has(parsed.hostname)) return false
    if (listenPort) {
      const originPort = parsed.port || (parsed.protocol === 'https:' ? '443' : '80')
      if (String(originPort) !== String(listenPort)) return false
    }
    return true
  } catch {
    return false
  }
}

/**
 * Create the local `quire studio` HTTP server for a Quire publication directory.
 *
 * @param  {String} projectRoot
 * @param  {Object} [options]
 * @param  {Function} [options.runCliCommand]  Optional command runner override for unit tests
 * @return {http.Server}
 */
export function createStudioServer(projectRoot, options = {}) {
  const resolvedRoot = path.resolve(projectRoot)
  let buildInProgress = false

  const runCliCommand = options.runCliCommand || (async (args) => {
    const started = Date.now()
    const result = await execa(process.execPath, [CLI_BIN_PATH, ...args], {
      all: true,
      cwd: resolvedRoot,
      reject: false
    })
    return {
      durationMs: Date.now() - started,
      exitCode: result.exitCode,
      ok: result.exitCode === 0,
      output: result.all || ''
    }
  })

  const server = http.createServer(async (req, res) => {
    try {
      const addr = server.address()
      const listenPort = addr && typeof addr === 'object' ? addr.port : undefined

      if (!isAllowedHost(req, listenPort)) {
        sendJson(res, 403, { error: 'Requests with non-loopback Host headers are blocked by Quire Studio.' })
        return
      }

      const urlObj = new URL(req.url || '/', 'http://127.0.0.1')
      const pathname = urlObj.pathname

      if (['POST', 'PUT', 'DELETE'].includes(req.method) && !isAllowedOrigin(req, listenPort)) {
        sendJson(res, 403, { error: 'Cross-origin write requests are blocked by Quire Studio.' })
        return
      }

      // 1. Studio HTML UI
      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        const html = fs.readFileSync(STUDIO_UI_PATH, 'utf8')
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(html)
        return
      }

      // 2. Live thumbnails from content/_assets/images/
      if (req.method === 'GET' && pathname.startsWith('/content-images/')) {
        const imagesRoot = path.join(resolvedRoot, 'content', '_assets', 'images')
        const subUrl = pathname.slice('/content-images'.length)
        const filePath = resolveStaticPath(imagesRoot, subUrl)
        if (!filePath) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('Image not found')
          return
        }
        // Sandbox SVG responses so uploaded SVGs cannot execute same-origin scripts
        if (path.extname(filePath).toLowerCase() === '.svg') {
          res.setHeader('Content-Security-Policy', 'default-src \'none\'; sandbox')
          res.setHeader('X-Content-Type-Options', 'nosniff')
        }
        streamStaticFile(res, filePath)
        return
      }

      // 3. Built site live preview under /preview/
      if (req.method === 'GET' && (pathname === '/preview' || pathname.startsWith('/preview/'))) {
        const siteRoot = path.join(resolvedRoot, '_site')
        if (!fs.existsSync(siteRoot)) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(
            '<!doctype html><html><body style="font-family:system-ui,sans-serif;padding:3rem;color:#333;background:#faf8f5">' +
            '<h2>No built preview yet</h2><p>Click <strong>Build Preview</strong> in Quire Studio to generate your site.</p></body></html>'
          )
          return
        }
        const subUrl = pathname === '/preview' ? '/' : pathname.slice('/preview'.length)
        const filePath = resolveStaticPath(siteRoot, subUrl)
        if (!filePath) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('404 Not Found')
          return
        }
        streamStaticFile(res, filePath)
        return
      }

      // 4. Fallback static asset resolution for absolute /_assets/... links rendered inside /preview/ iframe
      if (req.method === 'GET' && !pathname.startsWith('/api/')) {
        const siteRoot = path.join(resolvedRoot, '_site')
        if (fs.existsSync(siteRoot)) {
          const filePath = resolveStaticPath(siteRoot, pathname)
          if (filePath) {
            streamStaticFile(res, filePath)
            return
          }
        }
      }

      // 5. API: Project Status
      if (req.method === 'GET' && pathname === '/api/status') {
        const decoupled = isDecoupledProject(resolvedRoot)
        const engineVersion = readEngineVersion(resolvedRoot)
        const pages = scanProjectPages(resolvedRoot)
        const countList = (filename, prop) => {
          const p = path.join(resolvedRoot, 'content', '_data', filename)
          if (!fs.existsSync(p)) return 0
          try {
            const doc = yaml.load(fs.readFileSync(p, 'utf8'))
            return Array.isArray(doc?.[prop]) ? doc[prop].length : 0
          } catch {
            return 0
          }
        }
        const pdfBrowser = detectPdfBrowser()
        const validation = runProjectValidation(resolvedRoot)
        sendJson(res, 200, {
          artworkCount: countList('objects.yaml', 'object_list'),
          engineLayout: decoupled ? 'decoupled (.quire-engine/)' : 'ejected (project root)',
          engineVersion,
          figureCount: countList('figures.yaml', 'figure_list'),
          hasOutline: fs.existsSync(path.join(resolvedRoot, 'content', '_data', 'outline.yaml')),
          hasSite: fs.existsSync(path.join(resolvedRoot, '_site', 'index.html')),
          hasTheme: fs.existsSync(path.join(resolvedRoot, 'content', '_data', 'theme.yaml')),
          pageCount: pages.length,
          pdfRenderer: pdfBrowser ? { label: pdfBrowser.label, source: pdfBrowser.source } : null,
          projectName: path.basename(resolvedRoot),
          referenceCount: countList('references.yaml', 'entries'),
          validation
        })
        return
      }

      // 6. API: Image Upload (`content/_assets/images/[figures/]`)
      if (req.method === 'POST' && pathname === '/api/uploads') {
        const body = await readJsonBody(req)
        try {
          const uploaded = saveUploadedImage(resolvedRoot, body)
          sendJson(res, 201, { ok: true, ...uploaded })
        } catch (error) {
          sendJson(res, 400, { error: error.message })
        }
        return
      }

      // 7. API: Publication Metadata (`publication.yaml`)
      if (pathname === '/api/publication') {
        const pubPath = path.join(resolvedRoot, 'content', '_data', 'publication.yaml')
        if (req.method === 'GET') {
          const doc = fs.existsSync(pubPath) ? (yaml.load(fs.readFileSync(pubPath, 'utf8')) || {}) : {}
          if (doc.pub_date instanceof Date) {
            doc.pub_date = doc.pub_date.toISOString().slice(0, 10)
          }
          sendJson(res, 200, { publication: doc })
          return
        }
        if (req.method === 'PUT') {
          const body = await readJsonBody(req)
          const existing = fs.existsSync(pubPath) ? (yaml.load(fs.readFileSync(pubPath, 'utf8')) || {}) : {}
          const merged = { ...existing }
          if (merged.pub_date instanceof Date) {
            merged.pub_date = merged.pub_date.toISOString().slice(0, 10)
          }

          if (body.title !== undefined) merged.title = String(body.title)
          if (body.subtitle !== undefined) merged.subtitle = String(body.subtitle)
          if (body.url !== undefined) merged.url = String(body.url)
          if (body.pub_date !== undefined && String(body.pub_date).trim()) {
            merged.pub_date = String(body.pub_date).trim()
          }
          if (body.language !== undefined) merged.language = String(body.language)
          if (body.description_full !== undefined) {
            merged.description = {
              ...(existing.description && typeof existing.description === 'object' ? existing.description : {}),
              full: String(body.description_full)
            }
          }
          if (body.copyright !== undefined) {
            merged.copyright = String(body.copyright)
          }
          if (body.isbn !== undefined) {
            merged.identifier = {
              ...(existing.identifier && typeof existing.identifier === 'object' ? existing.identifier : {}),
              isbn: String(body.isbn).trim() || null
            }
          }
          if (body.publisher_name !== undefined || body.publisher_location !== undefined || body.publisher_url !== undefined) {
            const publishers = Array.isArray(existing.publisher) && existing.publisher.length
              ? existing.publisher.map((p) => ({ ...p }))
              : [{}]
            publishers[0] = {
              ...publishers[0],
              ...(body.publisher_name !== undefined ? { name: String(body.publisher_name) } : {}),
              ...(body.publisher_location !== undefined ? { location: String(body.publisher_location) } : {}),
              ...(body.publisher_url !== undefined ? { url: String(body.publisher_url).trim() || null } : {})
            }
            merged.publisher = publishers
          }
          if (body.license_name !== undefined || body.license_abbreviation !== undefined || body.license_url !== undefined) {
            merged.license = {
              ...(existing.license && typeof existing.license === 'object' ? existing.license : {}),
              ...(body.license_name !== undefined ? { name: String(body.license_name) } : {}),
              ...(body.license_abbreviation !== undefined ? { abbreviation: String(body.license_abbreviation) } : {}),
              ...(body.license_url !== undefined ? { url: String(body.license_url) } : {})
            }
          }

          if (Array.isArray(body.contributors)) {
            const existingById = new Map(
              (Array.isArray(existing.contributor) ? existing.contributor : [])
                .filter((item) => item && item.id)
                .map((item) => [String(item.id), item])
            )
            merged.contributor = body.contributors
              .filter((c) => c && (String(c.first_name || '').trim() || String(c.last_name || '').trim() || String(c.full_name || '').trim()))
              .map((c, idx) => {
                const first = String(c.first_name || '').trim()
                const last = String(c.last_name || '').trim()
                const fullName = String(c.full_name || '').trim()
                const id = String(c.id || '').trim() || slugifyName(`${first[0] || ''}${last || first || fullName || `contrib-${idx + 1}`}`, `contrib${idx + 1}`).replace(/-/g, '')
                const prior = existingById.get(id) || {}
                const entry = {
                  ...prior,
                  id,
                  type: c.type === 'secondary' ? 'secondary' : 'primary'
                }
                if (first || last || (!fullName && !prior.full_name)) {
                  entry.first_name = first
                  entry.last_name = last
                }
                if (fullName) {
                  entry.full_name = fullName
                }
                if (c.title !== undefined) {
                  if (String(c.title).trim()) entry.title = String(c.title).trim()
                  else delete entry.title
                }
                if (c.affiliation !== undefined) {
                  if (String(c.affiliation).trim()) entry.affiliation = String(c.affiliation).trim()
                  else delete entry.affiliation
                }
                if (c.bio !== undefined) {
                  if (String(c.bio).trim()) entry.bio = String(c.bio).trim()
                  else delete entry.bio
                }
                if (c.role !== undefined) {
                  if (String(c.role).trim()) entry.role = String(c.role).trim()
                  else delete entry.role
                }
                if (c.url !== undefined) {
                  if (String(c.url).trim()) entry.url = String(c.url).trim()
                  else delete entry.url
                }
                if (c.image !== undefined) {
                  if (String(c.image).trim()) entry.image = String(c.image).trim()
                  else delete entry.image
                }
                return entry
              })
          } else if (body.primary_author_first !== undefined || body.primary_author_last !== undefined) {
            const contributors = Array.isArray(existing.contributor) ? [...existing.contributor] : []
            if (contributors.length === 0) {
              contributors.push({
                first_name: String(body.primary_author_first || ''),
                id: 'author',
                last_name: String(body.primary_author_last || ''),
                type: 'primary'
              })
            } else {
              contributors[0] = {
                ...contributors[0],
                ...(body.primary_author_first !== undefined ? { first_name: String(body.primary_author_first) } : {}),
                ...(body.primary_author_last !== undefined ? { last_name: String(body.primary_author_last) } : {})
              }
            }
            merged.contributor = contributors
          }

          const commentHeader = extractLeadingComments(pubPath)
          const dumpedBody = yaml
            .dump(merged, { lineWidth: -1, noRefs: true })
            .replace(/^pub_date:\s*['"](\d{4}-\d{2}-\d{2})['"]\s*$/m, 'pub_date: $1')
          const dumped = `${commentHeader}${dumpedBody}`

          try {
            validateYamlTextBeforeSave(pubPath, dumped, resolvedRoot)
          } catch (error) {
            sendJson(res, 400, { error: error.reason || error.message })
            return
          }

          fs.ensureDirSync(path.dirname(pubPath))
          fs.writeFileSync(pubPath, dumped, 'utf8')
          sendJson(res, 200, { ok: true, publication: merged })
          return
        }
      }

      // 8. API: Theme Styling (`theme.yaml`)
      if (pathname === '/api/theme') {
        const themePath = path.join(resolvedRoot, 'content', '_data', 'theme.yaml')
        if (req.method === 'GET') {
          const doc = fs.existsSync(themePath) ? (yaml.load(fs.readFileSync(themePath, 'utf8')) || {}) : {}
          sendJson(res, 200, {
            theme: {
              colors: doc.colors || {},
              layout: doc.layout || {},
              print: doc.print || {},
              typography: doc.typography || {}
            }
          })
          return
        }
        if (req.method === 'PUT') {
          const body = await readJsonBody(req)
          const existing = fs.existsSync(themePath) ? (yaml.load(fs.readFileSync(themePath, 'utf8')) || {}) : {}
          const incoming = body.theme || body
          const mergedTheme = { ...(existing && typeof existing === 'object' ? existing : {}) }
          if (incoming && typeof incoming === 'object') {
            for (const [section, value] of Object.entries(incoming)) {
              if (value && typeof value === 'object' && !Array.isArray(value)) {
                mergedTheme[section] = {
                  ...(mergedTheme[section] && typeof mergedTheme[section] === 'object' ? mergedTheme[section] : {}),
                  ...value
                }
              } else {
                mergedTheme[section] = value
              }
            }
          }
          const cleaned = pruneEmptyThemeFields(mergedTheme)
          const header = '# Managed by Quire Studio — upgrade-safe design & print overrides\n'
          const dumped = Object.keys(cleaned).length > 0
            ? `${header}${yaml.dump(cleaned, { lineWidth: -1, noRefs: true })}`
            : `${header}colors:\ntypography:\nlayout:\nprint:\n`

          try {
            validateYamlTextBeforeSave(themePath, dumped, resolvedRoot)
          } catch (error) {
            sendJson(res, 400, { error: error.reason || error.message })
            return
          }

          fs.ensureDirSync(path.dirname(themePath))
          fs.writeFileSync(themePath, dumped, 'utf8')
          sendJson(res, 200, { ok: true, theme: cleaned })
          return
        }
      }

      // 9. API: Outline & Page Ordering (`outline.yaml`)
      if (pathname === '/api/outline') {
        const outlinePath = path.join(resolvedRoot, 'content', '_data', 'outline.yaml')
        if (req.method === 'GET') {
          const discovered = scanProjectPages(resolvedRoot)
          const byPath = new Map(discovered.map((p) => [p.path, p]))
          const resolveOutlineMeta = (rawEntry) => {
            const norm = normalizeOutlinePath(rawEntry)
            return byPath.get(norm) || byPath.get(`${norm}.md`) || byPath.get(`${norm}/index.md`) || null
          }
          const hasOutlineFile = fs.existsSync(outlinePath)
          let ordered = []

          if (hasOutlineFile) {
            const doc = yaml.load(fs.readFileSync(outlinePath, 'utf8')) || {}
            const seen = new Set()
            for (const item of doc.pages || []) {
              const p = typeof item === 'string' ? item : item?.path
              if (!p) continue
              const meta = resolveOutlineMeta(p)
              if (!meta || seen.has(meta.path)) continue
              seen.add(meta.path)
              ordered.push({
                ...meta,
                menu: typeof item === 'object' && typeof item.menu === 'boolean' ? item.menu : meta.menu,
                toc: typeof item === 'object' && typeof item.toc === 'boolean' ? item.toc : meta.toc
              })
            }
            for (const p of discovered) {
              if (!seen.has(p.path)) ordered.push(p)
            }
          } else {
            ordered = discovered
          }

          sendJson(res, 200, { hasOutlineFile, pages: ordered })
          return
        }

        if (req.method === 'PUT') {
          const body = await readJsonBody(req)
          if (!Array.isArray(body.pages) || body.pages.length === 0) {
            sendJson(res, 400, { error: 'Outline must include at least one page.' })
            return
          }

          const compactPages = body.pages.map((entry) => {
            if (typeof entry === 'string') return entry
            const p = String(entry.path || '').trim()
            const hasOverride = entry.toc === false || entry.menu === false
            if (!hasOverride) return p
            const obj = { path: p }
            if (entry.toc === false) obj.toc = false
            if (entry.menu === false) obj.menu = false
            return obj
          })

          const doc = { pages: compactPages }
          const dumped = `# Managed by Quire Studio — centralized page order and visibility\n${yaml.dump(doc, { lineWidth: -1, noRefs: true })}`

          try {
            validateOutlinePaths(doc, outlinePath, resolvedRoot)
            validateYamlTextBeforeSave(outlinePath, dumped, resolvedRoot)
          } catch (error) {
            sendJson(res, 400, { error: error.reason || error.message })
            return
          }

          fs.ensureDirSync(path.dirname(outlinePath))
          fs.writeFileSync(outlinePath, dumped, 'utf8')
          sendJson(res, 200, { ok: true, outline: doc })
          return
        }
      }

      // 10. API: Read / Update individual Markdown page
      if (pathname === '/api/page') {
        if (req.method === 'GET') {
          const relPath = urlObj.searchParams.get('path') || ''
          const fullPath = resolveContentMarkdownPath(resolvedRoot, relPath)
          if (!fullPath || !fs.existsSync(fullPath)) {
            sendJson(res, 404, { error: `Page "${relPath}" was not found.` })
            return
          }
          const raw = fs.readFileSync(fullPath, 'utf8')
          sendJson(res, 200, { path: relPath, raw })
          return
        }

        if (req.method === 'PUT') {
          const body = await readJsonBody(req)
          const fullPath = resolveContentMarkdownPath(resolvedRoot, body.path)
          if (!fullPath) {
            sendJson(res, 400, { error: 'Invalid page path. Only Markdown files inside content/ can be edited.' })
            return
          }
          const raw = String(body.raw ?? '')
          const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
          if (match) {
            try {
              yaml.load(match[1])
            } catch (error) {
              sendJson(res, 400, { error: `Frontmatter YAML error: ${error.reason || error.message}` })
              return
            }
          }
          fs.ensureDirSync(path.dirname(fullPath))
          fs.writeFileSync(fullPath, raw, 'utf8')
          sendJson(res, 200, { ok: true, path: body.path })
          return
        }
      }

      // 11. API: Create new page (`addPage`)
      if (req.method === 'POST' && pathname === '/api/pages') {
        const body = await readJsonBody(req)
        try {
          const created = addPage(resolvedRoot, {
            layout: body.layout || 'essay',
            section: body.section || '',
            slug: body.slug || '',
            subtitle: body.subtitle || '',
            title: body.title
          })
          const outlinePath = path.join(resolvedRoot, 'content', '_data', 'outline.yaml')
          if (fs.existsSync(outlinePath)) {
            const doc = yaml.load(fs.readFileSync(outlinePath, 'utf8')) || {}
            if (Array.isArray(doc.pages)) {
              const relUnderContent = path.relative(path.join(resolvedRoot, 'content'), created.filePath).split(path.sep).join('/')
              doc.pages.push(relUnderContent)
              fs.writeFileSync(outlinePath, yaml.dump(doc, { lineWidth: -1, noRefs: true }), 'utf8')
            }
          }
          sendJson(res, 201, { created, ok: true })
        } catch (error) {
          sendJson(res, 400, { error: error.message })
        }
        return
      }

      // 12. API: Figures (`figures.yaml`) Full CRUD
      if (pathname === '/api/figures') {
        const figuresPath = path.join(resolvedRoot, 'content', '_data', 'figures.yaml')
        const loadFigures = () => (fs.existsSync(figuresPath) ? (yaml.load(fs.readFileSync(figuresPath, 'utf8')) || { figure_list: [] }) : { figure_list: [] })

        if (req.method === 'GET') {
          const doc = loadFigures()
          sendJson(res, 200, { figure_list: Array.isArray(doc.figure_list) ? doc.figure_list : [] })
          return
        }

        if (req.method === 'POST' || req.method === 'PUT') {
          const body = await readJsonBody(req)
          const doc = loadFigures()
          const list = Array.isArray(doc.figure_list) ? [...doc.figure_list] : []
          const id = String(body.id || '').trim()
          if (!id) {
            sendJson(res, 400, { error: 'Figure "id" is required.' })
            return
          }
          const src = String(body.src || '').trim()
          if (!src) {
            sendJson(res, 400, { error: 'Figure image "src" is required.' })
            return
          }

          const record = {
            alt: String(body.alt || body.caption || id),
            caption: String(body.caption || ''),
            credit: String(body.credit || ''),
            id,
            label: String(body.label || `Fig. ${id}`),
            src,
            zoom: Boolean(body.zoom)
          }

          const lookupId = req.method === 'PUT' ? String(body.originalId || id) : id
          const existingIdx = list.findIndex((f) => String(f.id) === lookupId)

          if (req.method === 'POST') {
            if (existingIdx !== -1) {
              sendJson(res, 400, { error: `A figure with id "${id}" already exists.` })
              return
            }
            list.push(record)
          } else {
            if (existingIdx === -1) {
              sendJson(res, 404, { error: `Figure "${lookupId}" was not found.` })
              return
            }
            list[existingIdx] = { ...list[existingIdx], ...record }
          }

          const nextDoc = { ...doc, figure_list: list }
          const dumped = yaml.dump(nextDoc, { lineWidth: -1, noRefs: true })
          try {
            validateYamlTextBeforeSave(figuresPath, dumped, resolvedRoot)
          } catch (error) {
            sendJson(res, 400, { error: error.reason || error.message })
            return
          }

          fs.ensureDirSync(path.dirname(figuresPath))
          fs.writeFileSync(figuresPath, dumped, 'utf8')
          sendJson(res, req.method === 'POST' ? 201 : 200, { figure: record, ok: true })
          return
        }

        if (req.method === 'DELETE') {
          const body = await readJsonBody(req)
          const id = String(urlObj.searchParams.get('id') || body.id || '').trim()
          if (!id) {
            sendJson(res, 400, { error: 'Figure "id" is required to delete.' })
            return
          }
          const doc = loadFigures()
          const list = Array.isArray(doc.figure_list) ? doc.figure_list : []
          const nextList = list.filter((f) => String(f.id) !== id)
          if (nextList.length === list.length) {
            sendJson(res, 404, { error: `Figure "${id}" was not found.` })
            return
          }
          fs.writeFileSync(figuresPath, yaml.dump({ ...doc, figure_list: nextList }, { lineWidth: -1, noRefs: true }), 'utf8')
          sendJson(res, 200, { deletedId: id, ok: true })
          return
        }
      }

      // 13. API: Catalogue Objects (`objects.yaml`) Full CRUD
      if (pathname === '/api/objects') {
        const objectsPath = path.join(resolvedRoot, 'content', '_data', 'objects.yaml')
        const figuresPath = path.join(resolvedRoot, 'content', '_data', 'figures.yaml')
        const loadObjects = () => (fs.existsSync(objectsPath) ? (yaml.load(fs.readFileSync(objectsPath, 'utf8')) || { object_list: [] }) : { object_list: [] })

        if (req.method === 'GET') {
          const doc = loadObjects()
          const figDoc = fs.existsSync(figuresPath) ? (yaml.load(fs.readFileSync(figuresPath, 'utf8')) || {}) : {}
          const figMap = new Map((figDoc.figure_list || []).map((f) => [String(f.id), f]))
          const list = (Array.isArray(doc.object_list) ? doc.object_list : []).map((obj) => {
            const firstFigId = Array.isArray(obj.figure) && obj.figure[0]?.id ? String(obj.figure[0].id) : null
            const fig = firstFigId ? figMap.get(firstFigId) : null
            return {
              ...obj,
              _figureId: firstFigId,
              _imageSrc: fig?.src || null
            }
          })
          sendJson(res, 200, { object_list: list })
          return
        }

        if (req.method === 'POST') {
          const body = await readJsonBody(req)
          try {
            let localImageAbsPath
            if (body.image_src && typeof body.image_src === 'string' && body.image_src.trim()) {
              const candidate = resolveSafeImagePath(resolvedRoot, body.image_src)
              if (!candidate) {
                sendJson(res, 400, { error: 'Invalid image path: image_src must stay within content/_assets/images/.' })
                return
              }
              if (fs.existsSync(candidate)) localImageAbsPath = candidate
            }
            const created = addArtwork(resolvedRoot, {
              artist: body.artist,
              dimensions: body.dimensions,
              imagePath: localImageAbsPath,
              location: body.location,
              medium: body.medium,
              title: body.title,
              year: body.year
            })
            const outlinePath = path.join(resolvedRoot, 'content', '_data', 'outline.yaml')
            if (fs.existsSync(outlinePath) && created.entryPath) {
              const doc = yaml.load(fs.readFileSync(outlinePath, 'utf8')) || {}
              if (Array.isArray(doc.pages)) {
                const absEntry = path.resolve(resolvedRoot, created.entryPath)
                const relUnderContent = path.relative(path.join(resolvedRoot, 'content'), absEntry).split(path.sep).join('/')
                const alreadyListed = doc.pages.some((p) => (typeof p === 'string' ? p : p?.path) === relUnderContent)
                if (!alreadyListed) {
                  doc.pages.push(relUnderContent)
                  fs.writeFileSync(outlinePath, yaml.dump(doc, { lineWidth: -1, noRefs: true }), 'utf8')
                }
              }
            }
            sendJson(res, 201, { created, ok: true })
          } catch (error) {
            sendJson(res, 400, { error: error.message })
          }
          return
        }

        if (req.method === 'PUT') {
          const body = await readJsonBody(req)
          const id = String(body.id ?? '').trim()
          if (!id) {
            sendJson(res, 400, { error: 'Artwork "id" is required to update.' })
            return
          }
          const doc = loadObjects()
          const list = Array.isArray(doc.object_list) ? [...doc.object_list] : []
          const idx = list.findIndex((o) => String(o.id) === id)
          if (idx === -1) {
            sendJson(res, 404, { error: `Artwork "${id}" was not found.` })
            return
          }

          const updated = { ...list[idx] }
          if (body.title !== undefined) updated.title = String(body.title)
          if (body.artist !== undefined) updated.artist = String(body.artist)
          if (body.year !== undefined) {
            const rawYear = String(body.year).trim()
            updated.year = /^\d{4}$/.test(rawYear) ? Number(rawYear) : rawYear
          }
          if (body.medium !== undefined) updated.medium = String(body.medium)
          if (body.dimensions !== undefined) updated.dimensions = String(body.dimensions)
          if (body.location !== undefined) updated.location = String(body.location)
          list[idx] = updated

          const nextDoc = { ...doc, object_list: list }
          const dumped = yaml.dump(nextDoc, { lineWidth: -1, noRefs: true })
          try {
            validateYamlTextBeforeSave(objectsPath, dumped, resolvedRoot)
          } catch (error) {
            sendJson(res, 400, { error: error.reason || error.message })
            return
          }

          // Optionally swap linked figure image src in figures.yaml
          if (body.image_src && typeof body.image_src === 'string' && fs.existsSync(figuresPath)) {
            const firstFigId = Array.isArray(updated.figure) && updated.figure[0]?.id ? String(updated.figure[0].id) : null
            if (firstFigId) {
              const figDoc = yaml.load(fs.readFileSync(figuresPath, 'utf8')) || {}
              if (Array.isArray(figDoc.figure_list)) {
                const fig = figDoc.figure_list.find((f) => String(f.id) === firstFigId)
                if (fig) {
                  fig.src = body.image_src.trim()
                  const figDumped = yaml.dump(figDoc, { lineWidth: -1, noRefs: true })
                  try {
                    validateYamlTextBeforeSave(figuresPath, figDumped, resolvedRoot)
                    fs.writeFileSync(figuresPath, figDumped, 'utf8')
                  } catch (error) {
                    sendJson(res, 400, { error: error.reason || error.message })
                    return
                  }
                }
              }
            }
          }

          fs.writeFileSync(objectsPath, dumped, 'utf8')
          sendJson(res, 200, { object: updated, ok: true })
          return
        }

        if (req.method === 'DELETE') {
          const body = await readJsonBody(req)
          const id = String(urlObj.searchParams.get('id') || body.id || '').trim()
          if (!id) {
            sendJson(res, 400, { error: 'Artwork "id" is required to delete.' })
            return
          }
          const doc = loadObjects()
          const list = Array.isArray(doc.object_list) ? doc.object_list : []
          const nextList = list.filter((o) => String(o.id) !== id)
          if (nextList.length === list.length) {
            sendJson(res, 404, { error: `Artwork "${id}" was not found.` })
            return
          }

          // Parse outline.yaml before mutating disk so malformed YAML doesn't leave partial deletes
          const entryRel = `catalogue/${id}.md`
          const outlinePath = path.join(resolvedRoot, 'content', '_data', 'outline.yaml')
          let nextOutlineDumped = null
          if (fs.existsSync(outlinePath)) {
            const outDoc = yaml.load(fs.readFileSync(outlinePath, 'utf8')) || {}
            if (Array.isArray(outDoc.pages)) {
              outDoc.pages = outDoc.pages.filter((p) => (typeof p === 'string' ? p : p?.path) !== entryRel)
              nextOutlineDumped = yaml.dump(outDoc, { lineWidth: -1, noRefs: true })
            }
          }

          fs.writeFileSync(objectsPath, yaml.dump({ ...doc, object_list: nextList }, { lineWidth: -1, noRefs: true }), 'utf8')

          // Also remove matching catalogue/<id>.md entry (strictly contained) and prune it from outline.yaml if listed
          const entryFull = resolveSafeCatalogueEntryPath(resolvedRoot, id)
          if (entryFull && fs.existsSync(entryFull)) {
            fs.removeSync(entryFull)
          }
          if (nextOutlineDumped !== null) {
            fs.writeFileSync(outlinePath, nextOutlineDumped, 'utf8')
          }

          sendJson(res, 200, { deletedId: id, ok: true })
          return
        }
      }

      // 14. API: Scholarly References (`references.yaml`) Full CRUD
      if (pathname === '/api/references') {
        const refsPath = path.join(resolvedRoot, 'content', '_data', 'references.yaml')
        const loadRefs = () => (fs.existsSync(refsPath) ? (yaml.load(fs.readFileSync(refsPath, 'utf8')) || { entries: [] }) : { entries: [] })

        if (req.method === 'GET') {
          const doc = loadRefs()
          sendJson(res, 200, { entries: Array.isArray(doc.entries) ? doc.entries : [] })
          return
        }

        if (req.method === 'POST' || req.method === 'PUT') {
          const body = await readJsonBody(req)
          const id = String(body.id || '').trim()
          const full = String(body.full || '').trim()
          if (!id || !full) {
            sendJson(res, 400, { error: 'Both citation "id" (e.g. "Smith 2024") and "full" bibliography text are required.' })
            return
          }
          const doc = loadRefs()
          const entries = Array.isArray(doc.entries) ? [...doc.entries] : []
          const lookupId = req.method === 'PUT' ? String(body.originalId || id) : id
          const idx = entries.findIndex((e) => String(e.id) === lookupId)

          let savedEntry
          if (req.method === 'POST') {
            if (idx !== -1) {
              sendJson(res, 400, { error: `Reference "${id}" already exists.` })
              return
            }
            savedEntry = { full, id }
            if (body.short && String(body.short).trim()) savedEntry.short = String(body.short).trim()
            if (body.sort_as && String(body.sort_as).trim()) savedEntry.sort_as = String(body.sort_as).trim()
            entries.push(savedEntry)
          } else {
            if (idx === -1) {
              sendJson(res, 404, { error: `Reference "${lookupId}" was not found.` })
              return
            }
            savedEntry = { ...entries[idx], full, id }
            if (body.short !== undefined) {
              if (String(body.short).trim()) savedEntry.short = String(body.short).trim()
              else delete savedEntry.short
            }
            if (body.sort_as !== undefined) {
              if (String(body.sort_as).trim()) savedEntry.sort_as = String(body.sort_as).trim()
              else delete savedEntry.sort_as
            }
            entries[idx] = savedEntry
          }

          const dumped = yaml.dump({ entries }, { lineWidth: -1, noRefs: true })
          try {
            validateYamlTextBeforeSave(refsPath, dumped, resolvedRoot)
          } catch (error) {
            sendJson(res, 400, { error: error.reason || error.message })
            return
          }

          fs.ensureDirSync(path.dirname(refsPath))
          fs.writeFileSync(refsPath, dumped, 'utf8')
          sendJson(res, req.method === 'POST' ? 201 : 200, { entry: savedEntry, ok: true })
          return
        }

        if (req.method === 'DELETE') {
          const body = await readJsonBody(req)
          const id = String(urlObj.searchParams.get('id') || body.id || '').trim()
          if (!id) {
            sendJson(res, 400, { error: 'Reference "id" is required to delete.' })
            return
          }
          const doc = loadRefs()
          const entries = Array.isArray(doc.entries) ? doc.entries : []
          const next = entries.filter((e) => String(e.id) !== id)
          if (next.length === entries.length) {
            sendJson(res, 404, { error: `Reference "${id}" was not found.` })
            return
          }
          fs.writeFileSync(refsPath, yaml.dump({ entries: next }, { lineWidth: -1, noRefs: true }), 'utf8')
          sendJson(res, 200, { deletedId: id, ok: true })
          return
        }
      }

      // 15. API: Validate
      if (req.method === 'POST' && pathname === '/api/validate') {
        const result = runProjectValidation(resolvedRoot)
        sendJson(res, 200, result)
        return
      }

      // 16. API: Build
      if (req.method === 'POST' && pathname === '/api/build') {
        if (buildInProgress) {
          sendJson(res, 409, { error: 'A build or export is already running. Please wait for it to finish.' })
          return
        }
        buildInProgress = true
        try {
          const result = await runCliCommand(['build'])
          sendJson(res, result.ok ? 200 : 500, result)
        } finally {
          buildInProgress = false
        }
        return
      }

      // 17. API: Export (Web, EPUB, and optional PDF)
      if (req.method === 'POST' && pathname === '/api/export') {
        if (buildInProgress) {
          sendJson(res, 409, { error: 'A build or export is already running. Please wait for it to finish.' })
          return
        }
        const body = await readJsonBody(req)
        const formats = typeof body.formats === 'string' && body.formats.trim()
          ? body.formats.trim()
          : 'web,epub'
        buildInProgress = true
        try {
          const result = await runCliCommand(['export', '--formats', formats])
          const downloadsDir = path.join(resolvedRoot, '_site', '_assets', 'downloads')
          const artifacts = []
          if (fs.existsSync(downloadsDir)) {
            for (const entry of fs.readdirSync(downloadsDir)) {
              const full = path.join(downloadsDir, entry)
              const stat = fs.statSync(full)
              if (stat.isFile()) {
                artifacts.push({
                  name: entry,
                  sizeBytes: stat.size,
                  url: `/preview/_assets/downloads/${encodeURIComponent(entry)}`
                })
              }
            }
          }
          sendJson(res, result.ok ? 200 : 500, { ...result, artifacts })
        } finally {
          buildInProgress = false
        }
        return
      }

      // 18. API: Deploy / Sandbox Scaffolding
      if (req.method === 'POST' && pathname === '/api/deploy') {
        const body = await readJsonBody(req)
        const decoupled = isDecoupledProject(resolvedRoot)
        const force = Boolean(body.force)
        const created = []

        if (body.githubPages !== false) {
          created.push(
            writeScaffoldFile(
              path.join(resolvedRoot, '.github', 'workflows', 'deploy.yml'),
              buildGitHubActionsWorkflow({ branch: body.branch || detectGitBranch(resolvedRoot), decoupled }),
              { force }
            )
          )
        }
        if (body.netlify) {
          created.push(
            writeScaffoldFile(
              path.join(resolvedRoot, 'netlify.toml'),
              buildNetlifyConfig({ decoupled }),
              { force }
            )
          )
        }
        if (body.devcontainer) {
          created.push(
            writeScaffoldFile(
              path.join(resolvedRoot, '.devcontainer', 'devcontainer.json'),
              buildDevcontainerConfig({ decoupled }),
              { force }
            ),
            writeScaffoldFile(
              path.join(resolvedRoot, '.vscode', 'settings.json'),
              buildVscodeSettings(),
              { force }
            )
          )
        }

        sendJson(res, 200, {
          files: created.map((c) => ({
            path: path.relative(resolvedRoot, c.targetPath),
            status: c.status
          })),
          ok: true
        })
        return
      }

      sendJson(res, 404, { error: 'Not found' })
    } catch (error) {
      if (!res.headersSent) {
        sendJson(res, 500, { error: error.message || 'Internal Studio error' })
      } else {
        res.end()
      }
    }
  })

  return server
}
