import Command from '#src/Command.js'
import boxen from 'boxen'
import chalk from 'chalk'
import { createStudioServer } from '#src/lib/studio/server.js'
import open from 'open'
import { projectRoot } from '#lib/11ty/index.js'
import testcwd from '#helpers/test-cwd.js'

/**
 * Quire CLI `studio` Command
 *
 * Launches a lightweight local browser companion (`http://localhost:4040`) backed 100% by the
 * project's plain-text YAML and Markdown files—giving non-developers visual forms for Book Info,
 * Pages & Outline ordering, Catalogue artworks, Theme/Print styling, and Live Preview/Export.
 *
 * @class      StudioCommand
 * @extends    {Command}
 */
export default class StudioCommand extends Command {
  static definition = {
    name: 'studio',
    description: 'Launch the local Quire Studio visual editor in your web browser',
    summary: 'launch local visual companion',
    version: '1.0.0',
    args: [],
    options: [
      [ '-p', '--port <port>', 'port to run Quire Studio on', '4040' ],
      [ '--no-open', 'do not automatically open the browser' ],
      [ '--debug', 'run Quire Studio with debug output', false ],
    ],
  }

  constructor() {
    super(StudioCommand.definition)
  }

  async action(options = {}) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const root = options.cwd || projectRoot
    const port = Number(options.port) || 4040
    const server = createStudioServer(root)

    await new Promise((resolve) => {
      server.on('error', (error) => {
        if (error.code === 'EADDRINUSE') {
          console.error(
            chalk.red(`[quire studio]: Port ${port} is already in use. Try another port with "quire studio --port ${port + 1}".`)
          )
        } else {
          console.error(chalk.red(`[quire studio]: ${error.message}`))
        }
        process.exit(1)
      })

      server.listen(port, '127.0.0.1', () => {
        const url = `http://localhost:${port}/`
        const msg = [
          chalk.green.bold('Quire Studio is running!'),
          '',
          `Open in your browser: ${chalk.cyan.bold(url)}`,
          '',
          chalk.dim('All edits save directly to your plain-text YAML & Markdown files in content/.'),
          chalk.dim('Press Ctrl+C to stop Quire Studio.')
        ].join('\n')

        console.info(boxen(msg, {
          borderColor: 'green',
          borderStyle: 'round',
          margin: 1,
          padding: 1
        }))

        if (options.open !== false) {
          open(url).catch(() => {
            // Non-fatal in headless environments without a desktop browser
          })
        }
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
