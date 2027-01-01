import { cli, paths, projectRoot } from '#lib/11ty/index.js'
import Command from '#src/Command.js'
import chalk from 'chalk'
import { clean } from '#helpers/clean.js'
import fs from 'fs-extra'
import http from 'node:http'
import open from 'open'
import path from 'node:path'
import testcwd from '#helpers/test-cwd.js'

const MIME_TYPES = {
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
 * Resolve a URL path safely within the built site root directory
 *
 * @param  {String} siteRoot
 * @param  {String} rawUrl
 * @return {String|null}
 */
export function resolveStaticPath(siteRoot, rawUrl = '/') {
  const cleanUrl = decodeURIComponent((rawUrl || '/').split('?')[0])
  const resolvedRoot = path.resolve(siteRoot)
  let targetPath = path.resolve(resolvedRoot, `.${cleanUrl}`)

  // Prevent directory traversal outside siteRoot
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
 * Create a lightweight Node HTTP server for serving a built Quire `_site` directory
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

    const ext = path.extname(filePath).toLowerCase()
    const contentType = MIME_TYPES[ext] || 'application/octet-stream'
    res.writeHead(200, { 'Content-Type': contentType })
    fs.createReadStream(filePath).pipe(res)
  })
}

/**
 * Quire CLI `server` Command
 *
 * Starts a local HTTP server to inspect the built `_site/` output without requiring Python or third-party tools.
 *
 * @class      ServerCommand
 * @extends    {Command}
 */
export default class ServerCommand extends Command {
  static definition = {
    name: 'server',
    aliases: ['serve'],
    description: 'Start a local web server to preview a built Quire site',
    summary: 'serve built site locally',
    version: '1.0.0',
    args: [],
    options: [
      [ '-p', '--port <port>', 'port to run the local server on', '8000' ],
      [ '--no-build', 'skip running `quire build` if `_site` does not exist' ],
      [ '--open', 'open the site in your default web browser' ],
      [ '--debug', 'run server with debug output' ],
    ],
  }

  constructor() {
    super(ServerCommand.definition)
  }

  async action(options) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const siteRoot = path.join(projectRoot, paths.output)
    if (!fs.existsSync(siteRoot)) {
      if (options.build === false) {
        console.error(chalk.red(`[quire server]: Built site directory not found at ${siteRoot}.\nPlease run "quire build" first.`))
        process.exit(1)
      }
      console.info('Built site not found — running "quire build" first...')
      clean(projectRoot, paths, options)
      await cli.build(options)
    }

    const port = Number(options.port) || 8000
    const server = createStaticServer(siteRoot)

    await new Promise((resolve, reject) => {
      server.on('error', (error) => {
        if (error.code === 'EADDRINUSE') {
          console.error(chalk.red(`[quire server]: Port ${port} is already in use. Try another port with "quire server --port ${port + 1}".`))
        } else {
          console.error(chalk.red(`[quire server]: ${error.message}`))
        }
        process.exit(1)
      })

      server.listen(port, '127.0.0.1', () => {
        const url = `http://localhost:${port}/`
        console.info(chalk.green(`Serving built publication from ${path.relative(projectRoot, siteRoot) || siteRoot}/`))
        console.info(`Open in your browser: ${chalk.cyan(url)}`)
        console.info(chalk.dim('Press Ctrl+C to stop the server.'))
        if (options.open) open(url)
      })

      const shutdown = () => {
        server.close(() => resolve())
      }
      process.on('SIGINT', shutdown)
      process.on('SIGTERM', shutdown)
    })
  }

  preAction(command) {
    testcwd(command)
  }
}
