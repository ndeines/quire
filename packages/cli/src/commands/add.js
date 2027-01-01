import { addArtwork, addPage } from '#src/lib/quire/content-helpers.js'
import Command from '#src/Command.js'
import chalk from 'chalk'
import inquirer from 'inquirer'
import { projectRoot } from '#lib/11ty/index.js'
import testcwd from '#helpers/test-cwd.js'

const VALID_TYPES = ['page', 'artwork']

/**
 * Quire CLI `add` Command
 *
 * Guided helper for creating new pages (`quire add page`) or syncing all 4 files
 * of a new catalogue artwork entry (`quire add artwork`) without manual YAML wiring.
 *
 * @class      AddCommand
 * @extends    {Command}
 */
export default class AddCommand extends Command {
  static definition = {
    name: 'add',
    description: 'Add a new page or catalogue artwork entry to your publication',
    summary: 'add page or artwork',
    version: '1.0.0',
    args: [
      [ '<type>', 'content type to add (page or artwork)', { choices: VALID_TYPES } ],
      [ '[title]', 'title for the new page or artwork' ],
    ],
    options: [
      [ '--title <title>', 'title for the new page or artwork' ],
      [ '--layout <layout>', 'page layout (page, essay, splash)', 'page' ],
      [ '--section <dir>', 'optional subfolder under content/' ],
      [ '--order <number>', 'explicit page order number' ],
      [ '--subtitle <subtitle>', 'optional page subtitle' ],
      [ '--artist <name>', 'artwork artist name (for artwork)' ],
      [ '--year <year>', 'artwork year (for artwork)' ],
      [ '--medium <medium>', 'artwork medium (for artwork)' ],
      [ '--dimensions <dimensions>', 'artwork dimensions (for artwork)' ],
      [ '--location <location>', 'artwork collection/location (for artwork)' ],
      [ '--image <path>', 'path to local image file to copy into figures/ (for artwork)' ],
      [ '--credit <credit>', 'image credit line (for artwork)' ],
      [ '--alt <alt>', 'image alt text (for artwork)' ],
      [ '--zoom', 'enable IIIF zooming for artwork image', false ],
      [ '--debug', 'run add with debug output' ],
    ],
  }

  constructor() {
    super(AddCommand.definition)
  }

  async action(type, title, options = {}) {
    const resolvedTitle = title || options.title
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with type=%s title=%s options=%o', this.name(), type, resolvedTitle, options)
    }

    const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY)

    try {
      if (type === 'page') {
        let params = { ...options, title: resolvedTitle }
        if (isInteractive && !resolvedTitle) {
          const answers = await inquirer.prompt([
            {
              message: 'Page title:',
              name: 'title',
              type: 'input',
              validate: (v) => (v && v.trim() ? true : 'Please enter a title.')
            },
            {
              choices: [
                { name: 'Standard Page (page)', value: 'page' },
                { name: 'Scholarly Essay (essay)', value: 'essay' },
                { name: 'Splash Header Page (splash)', value: 'splash' }
              ],
              default: options.layout || 'page',
              message: 'Page layout:',
              name: 'layout',
              type: 'list'
            },
            {
              default: options.section || '',
              message: 'Subfolder under content/ (optional, e.g. part-one):',
              name: 'section',
              type: 'input'
            }
          ])
          params = { ...params, ...answers }
        }

        const created = addPage(projectRoot, params)
        console.info(chalk.green(`✔ Created page: ${created.relativePath}`) + chalk.dim(` (order: ${created.order})`))
        return
      }

      if (type === 'artwork') {
        let params = {
          alt: options.alt,
          artist: options.artist,
          credit: options.credit,
          dimensions: options.dimensions,
          imagePath: options.image,
          location: options.location,
          medium: options.medium,
          title: resolvedTitle,
          year: options.year,
          zoom: options.zoom
        }

        if (isInteractive && !resolvedTitle) {
          const answers = await inquirer.prompt([
            {
              message: 'Artwork title:',
              name: 'title',
              type: 'input',
              validate: (v) => (v && v.trim() ? true : 'Please enter an artwork title.')
            },
            {
              default: options.artist || '',
              message: 'Artist / Maker:',
              name: 'artist',
              type: 'input'
            },
            {
              default: options.year || String(new Date().getFullYear()),
              message: 'Year (e.g. 2024 or "circa 1936"):',
              name: 'year',
              type: 'input'
            },
            {
              default: options.medium || '',
              message: 'Medium (optional):',
              name: 'medium',
              type: 'input'
            },
            {
              default: options.dimensions || '',
              message: 'Dimensions (optional):',
              name: 'dimensions',
              type: 'input'
            },
            {
              default: options.location || '',
              message: 'Collection / Location (optional):',
              name: 'location',
              type: 'input'
            },
            {
              default: options.image || '',
              message: 'Path to artwork image file (leave blank for placeholder):',
              name: 'imagePath',
              type: 'input'
            }
          ])
          params = { ...params, ...answers }
        }

        const created = addArtwork(projectRoot, params)
        console.info(chalk.green(`✔ Added artwork "${params.title}" (object "${created.objectId}", figure "${created.figureId}")`))
        console.info(`  • Entry page: ${chalk.cyan(created.entryPath)} ${chalk.dim(`(order: ${created.order})`)}`)
        console.info(`  • Image:      ${chalk.cyan(`content/_assets/images/${created.imageSrc}`)}`)
        console.info(`  • Updated:    ${chalk.dim('content/_data/figures.yaml, content/_data/objects.yaml')}`)
        if (created.createdIndex) {
          console.info(`  • Created:    ${chalk.cyan('content/catalogue/index.md')}`)
        }
        return
      }

      console.error(chalk.red(`Unknown type "${type}". Use "quire add page" or "quire add artwork".`))
      process.exitCode = 1
    } catch (error) {
      console.error(chalk.red(`[quire add]: ${error.message}`))
      process.exitCode = 1
    }
  }

  preAction(command) {
    testcwd(command)
  }
}
