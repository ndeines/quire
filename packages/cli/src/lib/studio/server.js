import { addArtwork, addPage } from '#src/lib/quire/content-helpers.js'
import {
  buildDevcontainerConfig,
  buildGitHubActionsWorkflow,
  buildNetlifyConfig,
  buildVscodeSettings,
  detectGitBranch,
  writeScaffoldFile
} from '#src/lib/quire/deploy-templates.js'
import { getEleventyRoot, isDecoupledProject } from '#lib/11ty/paths.js'
import { validateContentPages, validateOutlinePaths } from '#src/validators/utils.js'
import { execa } from 'execa'
import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'
import http from 'node:http'
import path from 'node:path'
import { resolveStaticPath } from '#src/commands/server.js'
import yaml from 'js-yaml'
import yamlValidation from '#src/validators/validate-yaml.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CLI_BIN_PATH = path.resolve(__dirname, '..', '..', '..', 'bin', 'cli.js')
const STUDIO_UI_PATH = path.join(__dirname, 'ui.html')

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.epub': 'application/epub+zip',
  '.gif': 'image/gif',
  '.htm': 'text/html; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8'
}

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
  const dataPath = path.join(projectRoot, 'content', '_data')
  const yamlFiles = fs.existsSync(dataPath)
    ? fs.readdirSync(dataPath)
      .filter((file) => file.endsWith('.yaml') || file.endsWith('.yml'))
      .map((file) => path.join(dataPath, file))
    : []

  const parsedData = {}
  const errors = []

  for (const file of yamlFiles) {
    try {
      const doc = yamlValidation(file, projectRoot)
      parsedData[path.basename(file, path.extname(file))] = doc
    } catch (error) {
      errors.push(error.reason || error.message)
    }
  }

  for (const err of validateContentPages(projectRoot, parsedData)) {
    errors.push(err.reason || err.message)
  }

  return { errors, ok: errors.length === 0 }
}

/**
 * Clean empty strings out of a nested theme config object so saved `theme.yaml` stays concise,
 * while preserving unknown top-level keys so schema validation rejects them with HTTP 400.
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
 * Validate a YAML payload against the existing schema pipeline before committing to disk.
 */
function validateYamlTextBeforeSave(targetPath, yamlText, projectRoot) {
  const tempDir = path.join(projectRoot, '.temp-studio-validate')
  const stagedFile = path.join(tempDir, path.basename(targetPath))
  try {
    fs.ensureDirSync(tempDir)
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
 * Parse a JSON request body safely with a size cap (2 MB).
 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 2 * 1024 * 1024) {
        reject(new Error('Request body exceeds 2 MB limit.'))
        req.destroy()
      }
    })
    req.on('end', () => {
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

/**
 * Verify that mutating requests originate from loopback (localhost / 127.0.0.1) when an Origin header is sent.
 */
function isAllowedOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    const parsed = new URL(origin)
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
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

  return http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', 'http://127.0.0.1')
      const pathname = urlObj.pathname

      if (['POST', 'PUT', 'DELETE'].includes(req.method) && !isAllowedOrigin(req)) {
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

      // 2. Built site live preview under /preview/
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
        const ext = path.extname(filePath).toLowerCase()
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
        fs.createReadStream(filePath).pipe(res)
        return
      }

      // 3. Fallback static asset resolution for absolute /_assets/... links rendered inside /preview/ iframe
      if (req.method === 'GET' && !pathname.startsWith('/api/')) {
        const siteRoot = path.join(resolvedRoot, '_site')
        if (fs.existsSync(siteRoot)) {
          const filePath = resolveStaticPath(siteRoot, pathname)
          if (filePath) {
            const ext = path.extname(filePath).toLowerCase()
            res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
            fs.createReadStream(filePath).pipe(res)
            return
          }
        }
      }

      // 4. API: Project Status
      if (req.method === 'GET' && pathname === '/api/status') {
        const decoupled = isDecoupledProject(resolvedRoot)
        const engineRoot = getEleventyRoot(resolvedRoot)
        let engineVersion = 'unknown'
        const pkgPath = path.join(engineRoot, 'package.json')
        if (fs.existsSync(pkgPath)) {
          try {
            engineVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || 'unknown'
          } catch {
            // ignore
          }
        }
        const pages = scanProjectPages(resolvedRoot)
        const objectsPath = path.join(resolvedRoot, 'content', '_data', 'objects.yaml')
        let artworkCount = 0
        if (fs.existsSync(objectsPath)) {
          try {
            const objDoc = yaml.load(fs.readFileSync(objectsPath, 'utf8'))
            artworkCount = Array.isArray(objDoc?.object_list) ? objDoc.object_list.length : 0
          } catch {
            artworkCount = 0
          }
        }
        const validation = runProjectValidation(resolvedRoot)
        sendJson(res, 200, {
          artworkCount,
          engineLayout: decoupled ? 'decoupled (.quire-engine/)' : 'ejected (project root)',
          engineVersion,
          hasOutline: fs.existsSync(path.join(resolvedRoot, 'content', '_data', 'outline.yaml')),
          hasSite: fs.existsSync(path.join(resolvedRoot, '_site', 'index.html')),
          hasTheme: fs.existsSync(path.join(resolvedRoot, 'content', '_data', 'theme.yaml')),
          pageCount: pages.length,
          projectName: path.basename(resolvedRoot),
          validation
        })
        return
      }

      // 5. API: Publication Metadata (`publication.yaml`)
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
          if (body.primary_author_first !== undefined || body.primary_author_last !== undefined) {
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

          const dumped = yaml
            .dump(merged, { lineWidth: -1, noRefs: true })
            .replace(/^pub_date:\s*['"](\d{4}-\d{2}-\d{2})['"]\s*$/m, 'pub_date: $1')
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

      // 6. API: Theme Styling (`theme.yaml`)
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

      // 7. API: Outline & Page Ordering (`outline.yaml`)
      if (pathname === '/api/outline') {
        const outlinePath = path.join(resolvedRoot, 'content', '_data', 'outline.yaml')
        if (req.method === 'GET') {
          const discovered = scanProjectPages(resolvedRoot)
          const byPath = new Map(discovered.map((p) => [p.path, p]))
          const hasOutlineFile = fs.existsSync(outlinePath)
          let ordered = []

          if (hasOutlineFile) {
            const doc = yaml.load(fs.readFileSync(outlinePath, 'utf8')) || {}
            const seen = new Set()
            for (const item of doc.pages || []) {
              const p = typeof item === 'string' ? item : item?.path
              if (!p) continue
              const norm = p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^content\//, '')
              const meta = byPath.get(norm)
              if (!meta) continue
              seen.add(norm)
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

      // 8. API: Read / Update individual Markdown page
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

      // 9. API: Create new page (`addPage`)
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
          // If outline.yaml is active, append the newly created page so its order stays managed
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

      // 10. API: Catalogue Objects (`objects.yaml`) & Add Artwork (`addArtwork`)
      if (pathname === '/api/objects') {
        const objectsPath = path.join(resolvedRoot, 'content', '_data', 'objects.yaml')
        if (req.method === 'GET') {
          const doc = fs.existsSync(objectsPath) ? (yaml.load(fs.readFileSync(objectsPath, 'utf8')) || {}) : {}
          sendJson(res, 200, {
            object_list: Array.isArray(doc.object_list) ? doc.object_list : []
          })
          return
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req)
          try {
            const created = addArtwork(resolvedRoot, {
              artist: body.artist,
              dimensions: body.dimensions,
              location: body.location,
              medium: body.medium,
              title: body.title,
              year: body.year
            })
            const outlinePath = path.join(resolvedRoot, 'content', '_data', 'outline.yaml')
            if (fs.existsSync(outlinePath) && created.entryPath) {
              const doc = yaml.load(fs.readFileSync(outlinePath, 'utf8')) || {}
              if (Array.isArray(doc.pages)) {
                const relUnderContent = path.relative(path.join(resolvedRoot, 'content'), created.entryPath).split(path.sep).join('/')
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
      }

      // 11. API: Validate
      if (req.method === 'POST' && pathname === '/api/validate') {
        const result = runProjectValidation(resolvedRoot)
        sendJson(res, 200, result)
        return
      }

      // 12. API: Build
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

      // 13. API: Export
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

      // 14. API: Deploy / Sandbox Scaffolding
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
      sendJson(res, 500, { error: error.message || 'Internal Studio error' })
    }
  })
}
