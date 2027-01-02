import fs from 'fs-extra'
import http from 'node:http'
import path from 'node:path'

/**
 * Shared MIME type map for serving Quire static sites, Studio assets,
 * fonts, audio, video, and publication downloads.
 */
export const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.eot': 'application/vnd.ms-fontobject',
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
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.otf': 'font/otf',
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
 * Resolve a URL path safely within `siteRoot` (preventing path traversal and
 * handling malformed percent-encoding without throwing).
 *
 * @param  {String} siteRoot
 * @param  {String} rawUrl
 * @return {String|null}
 */
export function resolveStaticPath(siteRoot, rawUrl = '/') {
  let cleanUrl
  try {
    cleanUrl = decodeURIComponent((rawUrl || '/').split('?')[0])
  } catch {
    return null
  }
  const resolvedRoot = path.resolve(siteRoot)
  let targetPath = path.resolve(resolvedRoot, `.${cleanUrl}`)

  if (targetPath !== resolvedRoot && !targetPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    return null
  }

  if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) {
    targetPath = path.join(targetPath, 'index.html')
  }

  if (fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
    return targetPath
  }

  return null
}

/**
 * Stream a static file to an HTTP response with safe error handling.
 *
 * @param  {http.ServerResponse} res
 * @param  {String} filePath
 */
export function streamStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase()
  const contentType = MIME_TYPES[ext] || 'application/octet-stream'
  const headers = {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
  }
  if (ext === '.svg') {
    headers['Content-Security-Policy'] = 'default-src \'none\'; sandbox'
  }
  res.writeHead(200, headers)
  const stream = fs.createReadStream(filePath)
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    }
    res.end('500 Internal Server Error')
  })
  stream.pipe(res)
}

/**
 * Create a lightweight Node HTTP server for serving a built Quire `_site` directory.
 *
 * @param  {String} siteRoot
 * @return {http.Server}
 */
export function createStaticServer(siteRoot) {
  return http.createServer((req, res) => {
    const filePath = resolveStaticPath(siteRoot, req.url)
    if (!filePath) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('404 Not Found')
      return
    }
    streamStaticFile(res, filePath)
  })
}
