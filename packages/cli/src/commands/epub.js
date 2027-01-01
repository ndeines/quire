import { cli, paths, projectRoot } from '#lib/11ty/index.js'
import Command from '#src/Command.js'
import chalk from 'chalk'
import { clean } from '#helpers/clean.js'
import fs from 'fs-extra'
import libEpub from '#lib/epub/index.js'
import open from 'open'
import path from 'node:path'
import testcwd from '#helpers/test-cwd.js'

/**
 * Quire CLI `build epub` Command
 *
 * Generate EPUB from Eleventy `build` output.
 *
 * @class      EpubCommand
 * @extends    {Command}
 */
export default class EpubCommand extends Command {
  static definition = {
    name: 'epub',
    description: 'Generate publication EPUB',
    summary: 'run build epub',
    version: '1.0.0',
    args: [],
    options: [
      [
        '--lib <module>', 'use the specified epub library', 'epubjs',
        { choices: ['epubjs', 'pandoc'], default: 'epubjs' }
      ],
      [ '--no-build', 'skip running `quire build` if EPUB input is missing' ],
      [ '--open', 'open EPUB in default application' ],
      [ '--debug', 'run epub with debug output' ],
    ],
  }

  constructor() {
    super(EpubCommand.definition)
  }

  async action(options, command) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const input = path.join(projectRoot, paths.epub)

    if (!fs.existsSync(input)) {
      if (options.build === false) {
        console.error(chalk.red(`[quire epub]: Unable to find EPUB input at ${input}\nPlease first run the 'quire build' command.`))
        process.exitCode = 1
        return
      }
      console.info('Site build not found — running "quire build" first...')
      await clean(projectRoot, paths, options)
      await cli.build(options)
    }

    const siteOutput = path.join(projectRoot, paths.output, '_assets', 'downloads', 'publication.epub')
    const legacyOutput = path.join(projectRoot, `${options.lib}.epub`)

    try {
      const epubLib = await libEpub(options.lib, { debug: options.debug })
      await epubLib(input, siteOutput)

      if (!fs.existsSync(siteOutput)) {
        console.error(chalk.red(`[quire epub]: EPUB generation finished without creating ${siteOutput}.`))
        process.exitCode = 1
        return
      }

      // Preserve legacy root output for backwards compatibility with existing scripts and tests
      fs.copyFileSync(siteOutput, legacyOutput)

      const relSiteOutput = path.relative(projectRoot, siteOutput) || siteOutput
      const relLegacyOutput = path.relative(projectRoot, legacyOutput) || legacyOutput
      console.info(chalk.green(`EPUB generated: ${relSiteOutput}`))
      if (options.debug) {
        console.debug(`[CLI:epub] Compatibility copy written to ${relLegacyOutput}`)
      }

      if (options.open) {
        await open(siteOutput).catch(() => {})
      }
    } catch (error) {
      console.error(chalk.red(`[quire epub]: ${error.message || error}`))
      process.exitCode = 1
    }
  }

  preAction(command) {
    testcwd(command)
    const options = command.opts()
    if (options.debug) {
      console.debug('[CLI] Calling \'epub\' command pre-action with options', options)
    }
  }
}
