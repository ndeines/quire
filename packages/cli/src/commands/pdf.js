import { cli, eleventyRoot, paths, projectRoot } from '#lib/11ty/index.js'
import Command from '#src/Command.js'
import chalk from 'chalk'
import { clean } from '#helpers/clean.js'
import fs from 'fs-extra'
import libPdf from '#lib/pdf/index.js'
import open from 'open'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import testcwd from '#helpers/test-cwd.js'
import yaml from 'js-yaml'

/**
 * @function loadConfig(path) - loads and validates quire config, returns an empty object if not found
 *
 * @param {path} string - file path to config file
 *
 * @return {Object|undefined} User configuration object or undefined
 *
 * @todo consider hardcoding a version check against .quire / project's package.json ver
 */
async function loadConfig(configPath) {
  if (!fs.existsSync(configPath)) {
    return undefined
  }

  let config
  try {
    const data = fs.readFileSync(configPath, 'utf8')
    config = yaml.load(data) || {}
  } catch (error) {
    throw new Error(`Could not parse ${configPath}: ${error.message}`, { cause: error })
  }

  // NB: Schemas and validators are specific to the 11ty version of the project being built
  const schemaPath = path.join(eleventyRoot, '_plugins', 'schemas', 'config.json')
  const validatorPath = path.join(eleventyRoot, '_plugins', 'globalData', 'validator.js')

  if (fs.existsSync(schemaPath) && fs.existsSync(validatorPath)) {
    const { validateUserConfig } = await import(pathToFileURL(validatorPath))

    const schemaJSON = fs.readFileSync(schemaPath)
    const schema = JSON.parse(schemaJSON)

    config = validateUserConfig('config', config, { config: schema })
  }

  return config
}

/**
 * Quire CLI `pdf` Command
 *
 * Generate PDF from Eleventy `build` output.
 *
 * @class      PDFCommand
 * @extends    {Command}
 */
export default class PDFCommand extends Command {
  static definition = {
    name: 'pdf',
    description: 'Generate publication PDF',
    summary: 'run build pdf',
    version: '1.0.0',
    args: [
    ],
    options: [
      [
        '--lib <module>', 'use the specified pdf module', 'pagedjs',
        { choices: ['pagedjs', 'prince'], default: 'pagedjs' }
      ],
      [ '--no-build', 'skip running `quire build` if PDF input is missing' ],
      [ '--open', 'open PDF in default application' ],
      [ '--debug', 'run build with debug output to console' ],
    ],
  }

  constructor() {
    super(PDFCommand.definition)
  }

  async action(options, command) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const publicationInput = path.join(projectRoot, paths.output, 'pdf.html')
    const coversInput = path.join(projectRoot, paths.output, 'pdf-covers.html')

    let quireConfig
    try {
      quireConfig = await loadConfig(path.join(projectRoot, 'content', '_data', 'config.yaml'))
    } catch (error) {
      console.error(chalk.red(`[quire pdf]: ${error.message || error}`))
      process.exitCode = 1
      return
    }

    if (quireConfig === undefined) {
      console.error(chalk.red(`[quire pdf]: Unable to find a configuration file at ${path.join(projectRoot, 'content', '_data', 'config.yaml')}\nIs the command being run in a Quire project?`))
      process.exitCode = 1
      return
    }

    if (!fs.existsSync(publicationInput)) {
      if (options.build === false) {
        console.error(chalk.red(`[quire pdf]: Unable to find PDF input at ${publicationInput}\nPlease first run the 'quire build' command.`))
        process.exitCode = 1
        return
      }
      console.info('Site build not found — running "quire build" first...')
      await clean(projectRoot, paths, options)
      await cli.build(options)
    }

    const pdfConf = quireConfig?.pdf && typeof quireConfig.pdf === 'object' ? quireConfig.pdf : null
    const output = pdfConf
      ? path.join(projectRoot, paths.output, pdfConf.outputDir || '/_assets/downloads', `${pdfConf.filename || 'publication'}.pdf`)
      : path.join(projectRoot, `${options.lib}.pdf`)

    try {
      const pdfLib = await libPdf(options.lib, { ...options, pdfConfig: pdfConf })
      await pdfLib(publicationInput, coversInput, output)

      if (!fs.existsSync(output)) {
        console.error(chalk.red(`[quire pdf]: PDF generation finished without creating ${output}.`))
        process.exitCode = 1
        return
      }

      const relOutput = path.relative(projectRoot, output) || output
      console.info(chalk.green(`PDF generated: ${relOutput}`))

      if (options.open) {
        await open(output).catch(() => {})
      }
    } catch (error) {
      console.error(chalk.red(`[quire pdf]: ${error.message || error}`))
      process.exitCode = 1
    }
  }

  preAction(command) {
    testcwd(command)
  }
}
