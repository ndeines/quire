import { ARCHETYPES, applyArchetype, slugifyName } from '#src/lib/quire/archetypes.js'
import { applyModernCssTheme } from '#src/lib/quire/modern-theme.js'
import Command from '#src/Command.js'
import boxen from 'boxen'
import chalk from 'chalk'
import fs from 'fs-extra'
import git from '#lib/git/index.js'
import inquirer from 'inquirer'
import path from 'node:path'
import { quire } from '#src/lib/quire/index.js'

/**
 * Quire CLI `new` Command
 *
 * Running `quire new` will start a new project at the specified local path;
 * when the local path does not exist it is created,
 * when `path` exists but is not an empty directory an error is thrown.
 *
 * @class      CreateCommand
 * @extends    {Command}
 */
export default class CreateCommand extends Command {
  static definition = {
    name: 'new',
    description: 'Start a new Quire project from a template.',
    summary: 'create a new project',
    version: '1.0.0',
    args: [
      [ '[projectPath]', 'local path to the new project' ],
      [ '[starter]', 'repository url or local path for a starter project' ],
    ],
    options: [
      [ '-t', '--template <archetype>', `starting template (${ARCHETYPES.join(', ')})` ],
      [ '--title <title>', 'publication title' ],
      [ '--subtitle <subtitle>', 'publication subtitle' ],
      [ '--author <name>', 'primary author or curator name' ],
      [ '--modern-css', 'use modern, Bulma-free CSS-variables theme (zero Sass)', false ],
      [ '-y', '--yes', 'skip interactive setup prompts and use defaults', false ],
      [ '--quire-path <path>', 'local path to quire-11ty package' ],
      [ '--quire-version <version>', 'quire-11ty version to install' ],
      [ '--eject', 'install quire-11ty files directly in project root instead of .quire-engine/', false ],
      [ '--debug', 'debug the `quire new` command', false ],
    ],
  }

  constructor() {
    super(CreateCommand.definition)
  }

  /**
   * Prompt the user with a short, opinionated 4-question onboarding wizard when running interactively
   *
   * @param  {String|undefined} projectPath
   * @param  {Object}           options
   * @return {Promise<Object>}
   */
  async promptWizard(projectPath, options) {
    const defaultTitle = projectPath && projectPath !== '.'
      ? path.basename(projectPath).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : 'My Quire Publication'

    console.info(chalk.bold('\nWelcome to Quire! Let\'s set up your publication.\n'))

    const answers = await inquirer.prompt([
      {
        default: defaultTitle,
        message: 'Publication title:',
        name: 'title',
        type: 'input',
        when: !options.title
      },
      {
        default: '',
        message: 'Subtitle (optional):',
        name: 'subtitle',
        type: 'input',
        when: options.subtitle === undefined
      },
      {
        default: '',
        message: 'Primary author or curator name (optional):',
        name: 'author',
        type: 'input',
        when: !options.author
      },
      {
        choices: [
          { name: 'Blank Book — clean slate with zero demo content', value: 'blank' },
          { name: 'Scholarly Monograph — sample essay with footnotes & bibliography', value: 'monograph' },
          { name: 'Exhibition Catalogue — sample artwork entry, tombstone & catalogue grid', value: 'catalogue' },
          { name: 'Full Getty Demo — complete New Deal Photography showcase', value: 'demo' }
        ],
        default: 'blank',
        message: 'Choose a starting template:',
        name: 'template',
        type: 'list',
        when: !options.template
      }
    ])

    const title = options.title || answers.title || defaultTitle
    const resolvedProjectPath = projectPath || slugifyName(title, 'my-quire-book')

    return {
      author: options.author || answers.author || undefined,
      projectPath: resolvedProjectPath,
      subtitle: options.subtitle !== undefined ? options.subtitle : answers.subtitle,
      template: options.template || answers.template || 'demo',
      title
    }
  }

  /**
   * @param      {String}  projectPath
   * @param      {String}  starter
   * @param      {Object}  options
   * @return     {Promise}
   */
  async action(projectPath, starter, options = {}) {
    if (options.debug) {
      console.info('Command \'%s\' called with options %o', CreateCommand.name, options)
    }

    const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY)
    const hasExplicitSetupFlags = Boolean(options.template || options.title || options.author)
    const shouldPrompt = isInteractive && !options.yes && !starter && !hasExplicitSetupFlags

    let setup = {
      author: options.author,
      projectPath: projectPath || process.cwd(),
      subtitle: options.subtitle,
      template: options.template || 'demo',
      title: options.title
    }

    if (shouldPrompt) {
      setup = await this.promptWizard(projectPath, options)
    }

    if (setup.template && !ARCHETYPES.includes(setup.template.toLowerCase())) {
      console.error(
        chalk.red(`Unknown template "${setup.template}". Valid templates are: ${ARCHETYPES.join(', ')}.`)
      )
      process.exitCode = 1
      return
    }

    starter = starter || this.config.get('projectTemplate')
    projectPath = setup.projectPath

    const doesExist = fs.existsSync(projectPath)

    try {
      const quireVersion = await quire.initStarter(starter, projectPath, options)
      await quire.installInProject(projectPath, quireVersion, options)

      const appliedArchetype = setup.template !== 'demo' || setup.title || setup.subtitle || setup.author
      if (appliedArchetype) {
        applyArchetype(projectPath, setup)
      }
      if (options.modernCss) {
        applyModernCssTheme(projectPath)
      }
      if (appliedArchetype || options.modernCss) {
        try {
          if (fs.existsSync(path.join(projectPath, '.git'))) {
            const msg = options.modernCss
              ? `Apply "${setup.template}" template with modern CSS theme`
              : `Apply "${setup.template}" publication template`
            await git.cwd(projectPath).add(['-A']).commit(msg)
          }
        } catch {
          // Non-fatal if git commit is unavailable in mocked/test environments
        }
      }

      const resolvedPath = path.resolve(projectPath)
      const relativePath = path.relative(process.cwd(), resolvedPath)
      const displayDir = relativePath && !relativePath.startsWith('..')
        ? relativePath
        : resolvedPath
      const cdStep = relativePath && relativePath !== '.'
        ? `  1. ${chalk.cyan(`cd ${displayDir}`)}\n  2. ${chalk.cyan('quire preview')}`
        : `  1. ${chalk.cyan('quire preview')}`

      const templateLabel = setup.template !== 'demo'
        ? `Template: ${chalk.bold(setup.template)}\n`
        : ''
      const stylesLabel = options.modernCss
        ? `Styles:   ${chalk.bold('Modern CSS (Bulma-free, zero Sass)')}\n`
        : ''

      const message = [
        chalk.green.bold('Theme and dependencies successfully installed!'),
        '',
        `${templateLabel}${stylesLabel}Project created at: ${chalk.bold(resolvedPath)}`,
        '',
        chalk.bold('Next steps:'),
        cdStep,
        '',
        chalk.dim('Tip: Run "quire studio" for a visual editor, "quire doctor" to check setup, or "quire deploy" for GitHub Pages.')
      ].join('\n')

      console.info(boxen(message, {
        borderColor: 'green',
        borderStyle: 'round',
        margin: 1,
        padding: 1
      }))
    } catch (error) {
      console.error(chalk.red(error.message))
      if (!doesExist && fs.existsSync(projectPath)) {
        fs.removeSync(projectPath)
      }
      process.exitCode = 1
    }
  }
}
