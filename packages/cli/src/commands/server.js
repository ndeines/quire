import { cli, paths, projectRoot } from '#lib/11ty/index.js'
import { createStaticServer, resolveStaticPath } from '#lib/http/static.js'
import Command from '#src/Command.js'
import chalk from 'chalk'
import { clean } from '#helpers/clean.js'
import fs from 'fs-extra'
import open from 'open'
import path from 'node:path'
import testcwd from '#helpers/test-cwd.js'

export { createStaticServer, resolveStaticPath }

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
      [ '--no-open', 'do not open the site in your default web browser' ],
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
        process.exitCode = 1
        return
      }
      console.info('Built site not found — running "quire build" first...')
      await clean(projectRoot, paths, options)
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
        process.exitCode = 1
        resolve()
      })

      server.listen(port, '127.0.0.1', () => {
        const url = `http://localhost:${port}/`
        console.info(chalk.green(`Serving built publication from ${path.relative(projectRoot, siteRoot) || siteRoot}/`))
        console.info(`Open in your browser: ${chalk.cyan(url)}`)
        console.info(chalk.dim('Press Ctrl+C to stop the server.'))
        if (options.open) open(url).catch(() => {})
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
