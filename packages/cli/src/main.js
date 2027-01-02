import { Argument, Command, Option } from 'commander'
import commands from '#src/commands/index.js'
import config from '#lib/conf/config.js'
import packageConfig from '#src/packageConfig.js'

const { version } = packageConfig

/**
 * Quire CLI implements the command pattern.
 *
 * The `main` module acts as the _receiver_, parsing input from the client,
 * calling the appropriate command module(s), managing messages between modules,
 * and sending formatted messages to the client for display.
 */
const program = new Command()

program
  .name('quire')
  .description('Quire command-line interface')
  .version(version,  '-v, --version', 'output quire version number')
  .configureHelp({
    helpWidth: 80,
    sortOptions: false,
    sortSubcommands: false,
  })

/**
 * Register a Commander option from a Quire command definition tuple or object.
 * Supports Commander `choices` and `default` configuration without mutating
 * the original command definition array.
 *
 * @param  {Command}      subCommand
 * @param  {Array|Object} entry
 */
export function registerOption(subCommand, entry) {
  if (Array.isArray(entry)) {
    const tuple = [...entry]
    // Ensure we can join the first two attributes as the option flags
    // when only the short or the long flag is defined in the tuple
    if (typeof tuple[0] === 'string' && tuple[0].startsWith('--')) {
      tuple.unshift('\u0020'.repeat(4))
    }
    if (
      typeof tuple[0] === 'string' &&
      tuple[0].startsWith('-') &&
      (typeof tuple[1] !== 'string' || !tuple[1].startsWith('--'))
    ) {
      tuple.splice(1, 0, '')
    }

    const [ short, long, description, fourth, fifth ] = tuple
    const shortFlag = typeof short === 'string' ? short.trim() : ''
    const longFlag = typeof long === 'string' ? long.trim() : ''
    const flags = /^-\w/.test(shortFlag) && /^--\w/.test(longFlag)
      ? `${shortFlag}, ${longFlag}`
      : (shortFlag || longFlag)

    const hasConfigInFourth = fourth && typeof fourth === 'object' && !Array.isArray(fourth)
    const defaultValue = hasConfigInFourth ? undefined : fourth
    const configuration = hasConfigInFourth
      ? fourth
      : (fifth && typeof fifth === 'object' && !Array.isArray(fifth) ? fifth : {})

    const option = new Option(flags, description)
    if (Array.isArray(configuration.choices)) {
      option.choices(configuration.choices)
    }
    if (configuration.default !== undefined) {
      option.default(configuration.default)
    } else if (defaultValue !== undefined) {
      option.default(defaultValue)
    }
    subCommand.addOption(option)
    return
  }

  if (entry && typeof entry === 'object' && typeof entry.flags === 'string') {
    const option = new Option(entry.flags, entry.description)
    if (Array.isArray(entry.choices)) option.choices(entry.choices)
    if (entry.default !== undefined) option.default(entry.default)
    subCommand.addOption(option)
  }
}

/**
 * Register each command as a subcommand of this program
 *
 * @todo refactor command definition to allow for per-command custom help text
 * @see https://github.com/tj/commander.js?tab=readme-ov-file#automated-help
 */
commands.forEach((command) => {
  const { action, alias, aliases, args, description, name, options } = command

  const subCommand = program
    .command(name)
    .description(description)
    .addHelpCommand()
    .showHelpAfterError()

  if (typeof alias === 'string' && alias.length > 0) {
    subCommand.alias(alias)
  }

  if (Array.isArray(aliases)) {
    subCommand.aliases(aliases)
  }

  /**
   * @see https://github.com/tj/commander.js#more-configuration-1
   */
  if (Array.isArray(args)) {
    args.forEach(([ name, description, configuration = {} ]) => {
      const argument = new Argument(name, description)
      if (configuration.choices) argument.choices(configuration.choices)
      if (configuration.default !== undefined) argument.default(configuration.default)
      subCommand.addArgument(argument)
    })
  }

  /**
   * @see https://github.com/tj/commander.js/#options
   */
  if (Array.isArray(options)) {
    options.forEach((entry) => {
      registerOption(subCommand, entry)
    })
  }

  if (command.postAction) {
    subCommand.hook('postAction', (thisCommand, actionCommand) => {
      command.postAction.call(command, thisCommand, actionCommand)
    })
  }

  if (command.preAction) {
    subCommand.hook('preAction', (thisCommand, actionCommand) => {
      command.preAction.call(command, thisCommand, actionCommand)
    })
  }

  if (command.preSubcommand) {
    subCommand.hook('preSubcommand', (thisCommand, theSubcommand) => {
      command.preSubcommand.call(command, thisCommand, theSubcommand)
    })
  }

  // subCommand.action((args) => action.apply(command, args))
  subCommand.action(action)

  /**
   * Inject the CLI configuration into commands
   */
  subCommand.config = config
})

/**
 * Export the command program
 */
export default program
