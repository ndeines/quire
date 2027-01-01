import Command from '#src/Command.js'
import chalk from 'chalk'
import fs from 'fs-extra'
import path from 'node:path'
import { projectRoot } from '#lib/11ty/index.js'
import testcwd from '../helpers/test-cwd.js'
import { validateContentPages } from '../validators/utils.js'
import yamlValidation from '../validators/validate-yaml.js'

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

    const dataPath = path.join(projectRoot, 'content', '_data')
    const files = fs.existsSync(dataPath)
      ? fs.readdirSync(dataPath)
        .filter((file) => file.endsWith('.yaml') || file.endsWith('.yml'))
        .map((file) => path.join(dataPath, file))
      : []

    const errorList = []
    const parsedData = {}
    console.log('Validating YAML files and page frontmatter...')

    for (const file of files) {
      try {
        const doc = yamlValidation(file, projectRoot)
        const key = path.basename(file, path.extname(file))
        parsedData[key] = doc
      } catch (error) {
        errorList.push(error)
      }
    }

    const pageErrors = validateContentPages(projectRoot, parsedData)
    errorList.push(...pageErrors)

    if (errorList.length > 0) {
      errorList.forEach((err) => {
        console.error(chalk.red(err.reason || err.message))
      })
      console.error(
        chalk.red(`\nValidation failed with ${errorList.length} error${errorList.length === 1 ? '' : 's'}.`)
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
