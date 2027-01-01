import { ENGINE_DIR_NAME, LEGACY_ENGINE_ENTRIES, quire } from '#src/lib/quire/index.js'
import { getEleventyRoot, isDecoupledProject } from '#lib/11ty/paths.js'
import Command from '#src/Command.js'
import boxen from 'boxen'
import chalk from 'chalk'
import { execaCommand } from 'execa'
import fs from 'fs-extra'
import ora from 'ora'
import packageConfig from '#src/packageConfig.js'
import path from 'node:path'
import semver from 'semver'
import testcwd from '#helpers/test-cwd.js'

/**
 * Read the installed `@thegetty/quire-11ty` version from the engine's package.json
 * or fall back to the `.quire` version metadata file.
 *
 * @param  {String} cwd
 * @param  {String} versionFileName
 * @return {String}
 */
function readCurrentEngineVersion(cwd, versionFileName) {
  const engineRoot = getEleventyRoot(cwd)
  const pkgPath = path.join(engineRoot, 'package.json')
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
      if (pkg.version) return pkg.version
    } catch {
      // fall back to version file
    }
  }

  const versionFilePath = path.join(cwd, versionFileName)
  if (fs.existsSync(versionFilePath)) {
    try {
      const info = JSON.parse(fs.readFileSync(versionFilePath, 'utf8'))
      if (info['quire-11ty']) return info['quire-11ty']
    } catch {
      // ignore
    }
  }

  return 'unknown'
}

/**
 * Determine target `@thegetty/quire-11ty` version from `--quire-path`, `--quire-version`,
 * or npm registry `latest`.
 *
 * @param  {Object} options
 * @return {Promise<String>}
 */
async function resolveTargetVersion(options) {
  if (options.quirePath) {
    const resolvedPath = path.resolve(options.quirePath)
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Local quire-11ty path does not exist: ${resolvedPath}`)
    }
    const pkgPath = path.join(resolvedPath, 'package.json')
    if (!fs.existsSync(pkgPath)) {
      throw new Error(`No package.json found at local quire-11ty path: ${resolvedPath}`)
    }
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
    return pkg.version || 'local'
  }

  return quire.latest(options.quireVersion || 'latest')
}

/**
 * Quire CLI `update` Command
 *
 * Safely updates a project's decoupled `.quire-engine/` directory to a newer
 * `@thegetty/quire-11ty` release without modifying any files in `content/`,
 * or migrates a legacy root-ejected Quire project into `.quire-engine/` with `--migrate`.
 *
 * @class      UpdateCommand
 * @extends    {Command}
 */
export default class UpdateCommand extends Command {
  static definition = {
    name: 'update',
    description: 'Safely update the Quire engine (.quire-engine/) without touching your content.',
    summary: 'update the Quire engine',
    version: '1.0.0',
    args: [],
    options: [
      [ '--check', 'check for available updates without making changes', false ],
      [ '--dry-run', 'alias for --check', false ],
      [ '--migrate', 'migrate a legacy root-ejected project into .quire-engine/', false ],
      [ '--quire-path <path>', 'update from a local path to @thegetty/quire-11ty' ],
      [ '--quire-version <version>', 'update to a specific quire-11ty version' ],
      [ '--debug', 'run update with debug output', false ],
    ],
  }

  constructor() {
    super(UpdateCommand.definition)
  }

  async action(options = {}) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const cwd = options.cwd || process.cwd()
    const versionFileName = this.config.get('versionFile') || '.quire'
    const decoupled = isDecoupledProject(cwd)
    const currentVersion = readCurrentEngineVersion(cwd, versionFileName)
    const isCheckOnly = Boolean(options.check || options.dryRun)

    let targetVersion
    try {
      targetVersion = await resolveTargetVersion(options)
    } catch (error) {
      console.error(chalk.red(`[quire update] ${error.message}`))
      process.exitCode = 1
      return
    }

    const currentValid = semver.valid(currentVersion)
    const targetValid = semver.valid(targetVersion)
    const isNewer = currentValid && targetValid
      ? semver.gt(targetValid, currentValid)
      : targetVersion !== currentVersion

    if (isCheckOnly) {
      console.info(chalk.bold('\nQuire Engine Status\n'))
      console.info(`  Layout:          ${decoupled ? chalk.green('decoupled (.quire-engine/)') : chalk.yellow('ejected (legacy project root)')}`)
      console.info(`  Current version: ${chalk.cyan(currentVersion)}`)
      console.info(`  Target version:  ${chalk.cyan(targetVersion)}`)

      if (!decoupled) {
        console.info('')
        console.info(chalk.yellow('This project uses the legacy ejected layout. Run "quire update --migrate" to move the engine into .quire-engine/ for safe future updates.'))
      } else if (isNewer) {
        console.info('')
        console.info(chalk.green(`Update available: ${currentVersion} -> ${targetVersion}. Run "quire update" to apply.`))
      } else {
        console.info('')
        console.info(chalk.green('Your Quire engine is up to date!'))
      }
      return
    }

    if (!decoupled && !options.migrate) {
      console.error(
        chalk.yellow(
          'This project uses the legacy ejected layout where Quire engine files live directly in the project root.'
        )
      )
      console.error(
        'To avoid overwriting custom template edits, "quire update" will not modify root-ejected files automatically.'
      )
      console.error(
        chalk.cyan('Run "quire update --migrate" to safely move the Quire engine into .quire-engine/ (your content/ folder is never touched).')
      )
      process.exitCode = 1
      return
    }

    const engineDir = path.join(cwd, ENGINE_DIR_NAME)
    const tmpEngineDir = path.join(cwd, `${ENGINE_DIR_NAME}.tmp`)
    const backupEngineDir = path.join(cwd, `${ENGINE_DIR_NAME}.bak`)

    // Clean any leftover temp staging directory from an interrupted run
    fs.removeSync(tmpEngineDir)
    fs.removeSync(backupEngineDir)

    const stageSpinner = !options.debug
      ? ora(`Downloading Quire engine (${targetVersion})...`).start()
      : null

    try {
      await quire.stageQuireEngine(tmpEngineDir, targetVersion, {
        debug: options.debug,
        quirePath: options.quirePath ? path.resolve(options.quirePath) : undefined
      })
      stageSpinner?.succeed(`Staged Quire engine (${targetVersion})`)
    } catch (error) {
      stageSpinner?.fail('Failed to stage Quire engine.')
      fs.removeSync(tmpEngineDir)
      console.error(chalk.red(`[quire update] ${error.message}`))
      process.exitCode = 1
      return
    }

    const depsSpinner = !options.debug
      ? ora('Installing engine dependencies in staging directory...').start()
      : null

    try {
      await execaCommand('npm install --save-dev', { cwd: tmpEngineDir })
      depsSpinner?.succeed('Installed engine dependencies')
    } catch (error) {
      depsSpinner?.fail('Failed to install engine dependencies.')
      fs.removeSync(tmpEngineDir)
      console.error(chalk.red(`[quire update] Could not install dependencies: ${error.shortMessage || error.message}`))
      console.error(chalk.dim('Your existing project was left untouched.'))
      process.exitCode = 1
      return
    }

    // Atomic swap with rollback protection
    try {
      if (decoupled) {
        fs.moveSync(engineDir, backupEngineDir, { overwrite: true })
        fs.moveSync(tmpEngineDir, engineDir, { overwrite: true })
        fs.removeSync(backupEngineDir)
      } else {
        // Migrating legacy root-ejected project into `.quire-engine/`
        fs.moveSync(tmpEngineDir, engineDir, { overwrite: true })

        for (const entry of LEGACY_ENGINE_ENTRIES) {
          const legacyPath = path.join(cwd, entry)
          if (fs.existsSync(legacyPath)) {
            fs.removeSync(legacyPath)
          }
        }

        // Remove legacy content/_computed since `.quire-engine/content/_computed` replaces it
        const legacyComputed = path.join(cwd, 'content', '_computed')
        if (fs.existsSync(legacyComputed)) {
          fs.removeSync(legacyComputed)
        }
      }
    } catch (error) {
      // Roll back if swap failed mid-flight
      if (decoupled && fs.existsSync(backupEngineDir) && !fs.existsSync(engineDir)) {
        fs.moveSync(backupEngineDir, engineDir, { overwrite: true })
      }
      fs.removeSync(tmpEngineDir)
      console.error(chalk.red(`[quire update] Failed while swapping engine files: ${error.message}`))
      process.exitCode = 1
      return
    }

    // Sync client-side engine JS assets without touching author custom.js
    quire.syncEngineAssets(engineDir, cwd, { preserveCustomJs: true })
    quire.ensureGitignoreEntries(cwd)

    // Update `.quire` metadata file
    const versionFilePath = path.join(cwd, versionFileName)
    let versionInfo = {}
    if (fs.existsSync(versionFilePath)) {
      try {
        versionInfo = JSON.parse(fs.readFileSync(versionFilePath, 'utf8'))
      } catch {
        versionInfo = {}
      }
    }
    versionInfo['quire-11ty'] = targetVersion
    versionInfo.cli = packageConfig.version
    fs.writeFileSync(versionFilePath, JSON.stringify(versionInfo), 'utf8')

    const headline = !decoupled
      ? chalk.green.bold('Project migrated to .quire-engine/ and updated!')
      : chalk.green.bold('Quire engine updated successfully!')

    const lines = [
      headline,
      '',
      `Version: ${chalk.dim(currentVersion)} -> ${chalk.cyan.bold(targetVersion)}`,
      `Engine:  ${chalk.bold(`${ENGINE_DIR_NAME}/`)}`,
      '',
      chalk.dim('Your content/ folder (pages, YAML data, images, styles, theme.yaml, and custom.js) was left untouched.'),
      chalk.dim('Run "quire validate" or "quire preview" to verify your publication.')
    ]

    console.info(boxen(lines.join('\n'), {
      borderColor: 'green',
      borderStyle: 'round',
      margin: 1,
      padding: 1
    }))
  }

  preAction(command) {
    testcwd(command)
  }
}
