import Command from '#src/Command.js'
import chalk from 'chalk'
import { projectRoot } from '#lib/11ty/index.js'
import testcwd from '../helpers/test-cwd.js'
import { validateProject } from '../validators/project.js'

/**
 * Quire CLI `validate` Command
 *
 * @class     ValidateCommand
 * @extends   {Command}
 */
export default class ValidateCommand extends Command {
  static definition = {
    name: 'validate',
    description: 'Validate configuration files',
    summary: 'run validation',
    version: '1.0.0',
    options: [
      [ '--debug', 'run validate with debug output to console' ],
    ],
  }

  constructor() {
    super(ValidateCommand.definition)
  }

  action(options, command) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    console.log('Validating YAML files and page frontmatter...')
    const { errors } = validateProject(projectRoot)

    if (errors.length > 0) {
      errors.forEach((msg) => {
        console.error(chalk.red(msg))
      })
      console.error(
        chalk.red(`\nValidation failed with ${errors.length} error${errors.length === 1 ? '' : 's'}.`)
      )
      process.exitCode = 1
    } else {
      console.log(chalk.green('Validation complete. No issues found.'))
    }
  }

  preAction(options, command) {
    testcwd(command)
  }
}
