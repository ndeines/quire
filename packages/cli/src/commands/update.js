import { ENGINE_DIR_NAME, LEGACY_ENGINE_ENTRIES, quire } from '#src/lib/quire/index.js'
import { isDecoupledProject } from '#lib/11ty/paths.js'
import { readEngineVersion } from '#lib/quire/project-info.js'
import Command from '#src/Command.js'
import boxen from 'boxen'
import chalk from 'chalk'
import { execaCommand, execaSync } from 'execa'
import fs from 'fs-extra'
import ora from 'ora'
import packageConfig from '#src/packageConfig.js'
import path from 'node:path'
import semver from 'semver'
import testcwd from '#helpers/test-cwd.js'

const IGNORED_BACKUP_ENTRIES = new Set(['node_modules', 'package-lock.json'])
const IGNORED_DIFF_ENTRIES = new Set([
  'node_modules',
  'package-lock.json',
  '.node-version',
  'eslint.config.js',
  'lighthouserc.json',
  '_tests',
])

/**
 * Recursively collect relative file paths under `dirPath`.
 *
 * @param  {String} dirPath
 * @param  {String} [prefix='']
 * @return {Array<String>}
 */
function collectFilesRecursive(dirPath, prefix = '') {
  const results = []
  if (!fs.existsSync(dirPath)) return results
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const rel = prefix ? path.posix.join(prefix, entry.name) : entry.name
    const full = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      results.push(...collectFilesRecursive(full, rel))
    } else if (entry.isFile()) {
      results.push(rel)
    }
  }
  return results
}

/**
 * Detect customized or extra files inside legacy root-ejected engine directories
 * and `content/_computed/` compared against a baseline `targetEngineDir`.
 *
 * @param  {String} cwd
 * @param  {String} [targetEngineDir]
 * @return {Array<{ path: String, reason: String }>}
 */
export function detectLegacyCustomizations(cwd, targetEngineDir) {
  const customized = []
  const candidates = [...LEGACY_ENGINE_ENTRIES, path.posix.join('content', '_computed')]

  for (const entry of candidates) {
    if (IGNORED_DIFF_ENTRIES.has(entry)) continue
    const legacyPath = path.join(cwd, entry)
    if (!fs.existsSync(legacyPath)) continue

    if (entry === 'package.json') {
      if (!targetEngineDir) continue
      try {
        const legacyPkg = JSON.parse(fs.readFileSync(legacyPath, 'utf8'))
        const enginePkgPath = path.join(targetEngineDir, 'package.json')
        const enginePkg = fs.existsSync(enginePkgPath)
          ? JSON.parse(fs.readFileSync(enginePkgPath, 'utf8'))
          : {}
        const engineScripts = new Set(Object.keys(enginePkg.scripts || {}))
        const engineDeps = new Set([
          ...Object.keys(enginePkg.dependencies || {}),
          ...Object.keys(enginePkg.devDependencies || {}),
        ])
        const customScripts = Object.keys(legacyPkg.scripts || {}).filter((s) => !engineScripts.has(s))
        const customDeps = [
          ...Object.keys(legacyPkg.dependencies || {}),
          ...Object.keys(legacyPkg.devDependencies || {}),
        ].filter((d) => !engineDeps.has(d))
        if (customScripts.length > 0 || customDeps.length > 0) {
          const details = [
            customScripts.length ? `scripts: ${customScripts.join(', ')}` : '',
            customDeps.length ? `deps: ${customDeps.join(', ')}` : '',
          ].filter(Boolean).join('; ')
          customized.push({ path: 'package.json', reason: `custom ${details}` })
        }
      } catch {
        customized.push({ path: 'package.json', reason: 'unreadable or modified' })
      }
      continue
    }

    const stat = fs.statSync(legacyPath)
    if (stat.isDirectory()) {
      const files = collectFilesRecursive(legacyPath, entry)
      for (const relFile of files) {
        const legacyFile = path.join(cwd, relFile)
        if (!targetEngineDir) {
          customized.push({ path: relFile, reason: 'legacy engine file' })
          continue
        }
        const engineFile = path.join(targetEngineDir, relFile)
        if (!fs.existsSync(engineFile)) {
          customized.push({ path: relFile, reason: 'custom file (not in standard engine)' })
        } else {
          const a = fs.readFileSync(legacyFile)
          const b = fs.readFileSync(engineFile)
          if (!a.equals(b)) {
            customized.push({ path: relFile, reason: 'modified compared to target engine' })
          }
        }
      }
    } else if (stat.isFile()) {
      if (!targetEngineDir) continue
      const engineFile = path.join(targetEngineDir, entry)
      if (!fs.existsSync(engineFile)) {
        customized.push({ path: entry, reason: 'custom file' })
      } else {
        const a = fs.readFileSync(legacyPath)
        const b = fs.readFileSync(engineFile)
        if (!a.equals(b)) {
          customized.push({ path: entry, reason: 'modified compared to target engine' })
        }
      }
    }
  }

  return customized
}

/**
 * Copy all non-node_modules legacy root-ejected engine entries and `content/_computed/`
 * into `.quire-migration-backup/<timestamp>/` before removing them from the project root.
 *
 * @param  {String} cwd
 * @return {String|null} Relative backup directory path (or null if nothing to back up)
 */
export function backupLegacyEngineEntries(cwd) {
  const entriesToBackup = [
    ...LEGACY_ENGINE_ENTRIES.filter((entry) => !IGNORED_BACKUP_ENTRIES.has(entry)),
    path.posix.join('content', '_computed'),
  ].filter((entry) => fs.existsSync(path.join(cwd, entry)))

  if (entriesToBackup.length === 0) return null

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const relBackupDir = path.posix.join('.quire-migration-backup', timestamp)
  const absBackupDir = path.join(cwd, relBackupDir)
  fs.ensureDirSync(absBackupDir)

  for (const entry of entriesToBackup) {
    const src = path.join(cwd, entry)
    const dest = path.join(absBackupDir, entry)
    fs.ensureDirSync(path.dirname(dest))
    fs.copySync(src, dest)
  }

  return relBackupDir
}

/**
 * Detect locally modified or added files inside `.quire-engine/` (checking `git status`
 * when in a git repo plus any custom files in `_layouts/`, `_includes/`, `_plugins/`
 * not present in `targetEngineDir`).
 *
 * @param  {String} cwd
 * @param  {String} engineDir
 * @param  {String} [targetEngineDir]
 * @return {Array<{ path: String, reason: String }>}
 */
export function detectDecoupledEngineCustomizations(cwd, engineDir, targetEngineDir) {
  const customized = []
  const seen = new Set()

  // 1. Check custom/extra files inside key template & plugin directories
  if (targetEngineDir && fs.existsSync(engineDir)) {
    for (const sub of ['_layouts', '_includes', '_plugins', '_lib']) {
      const srcSub = path.join(engineDir, sub)
      if (!fs.existsSync(srcSub)) continue
      for (const relFile of collectFilesRecursive(srcSub, sub)) {
        const targetFile = path.join(targetEngineDir, relFile)
        if (!fs.existsSync(targetFile)) {
          const fullRel = path.posix.join(ENGINE_DIR_NAME, relFile)
          seen.add(fullRel)
          customized.push({ path: fullRel, reason: 'custom file added inside .quire-engine/' })
        }
      }
    }
  }

  // 2. Check git working-tree modifications/untracked files AND committed post-install edits inside `.quire-engine/`
  if (fs.existsSync(path.join(cwd, '.git'))) {
    try {
      const out = fs.existsSync(engineDir)
        ? execaSync('git', ['status', '--porcelain', '--', ENGINE_DIR_NAME], { cwd }).stdout
        : ''
      for (const rawLine of out.split(/\r?\n/)) {
        if (!rawLine || rawLine.length < 4) continue
        const fileRel = rawLine.slice(3).trim().replace(/^"|"$/g, '')
        if (!fileRel || fileRel.includes('node_modules')) continue
        if (!seen.has(fileRel)) {
          seen.add(fileRel)
          customized.push({ path: fileRel, reason: 'modified or untracked in git' })
        }
      }

      // Also detect committed user edits to `.quire-engine/` made after the most recent engine install/update commit
      const logOut = execaSync(
        'git',
        ['log', '--format=%H\t%s', '-n', '20', '--', ENGINE_DIR_NAME],
        { cwd }
      ).stdout
      const engineCommits = logOut
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [hash, ...rest] = line.split('\t')
          return { hash, subject: rest.join('\t') }
        })
      const lastManagedIdx = engineCommits.findIndex((c) =>
        /Adds `@thegetty\/quire-11ty` files|Update Quire engine|Migrate Quire engine/i.test(c.subject)
      )
      if (lastManagedIdx > 0) {
        const baseCommit = engineCommits[lastManagedIdx].hash
        const diffOut = execaSync(
          'git',
          ['diff', '--name-only', `${baseCommit}..HEAD`, '--', ENGINE_DIR_NAME],
          { cwd }
        ).stdout
        for (const rel of diffOut.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
          if (rel.includes('node_modules') || rel.endsWith('package-lock.json')) continue
          if (!seen.has(rel)) {
            seen.add(rel)
            customized.push({ path: rel, reason: 'committed edit inside .quire-engine/' })
          }
        }
      }
    } catch {
      // Non-fatal if git is unavailable
    }
  }

  return customized
}

/**
 * Copy `.quire-engine/` (excluding `node_modules` and `package-lock.json`) into
 * `.quire-migration-backup/<timestamp>/.quire-engine/` before replacing it on update.
 *
 * @param  {String} cwd
 * @param  {String} engineDir
 * @return {String} Relative backup directory path
 */
export function backupDecoupledEngineDir(cwd, engineDir) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const relBackupDir = path.posix.join('.quire-migration-backup', timestamp)
  const destDir = path.join(cwd, relBackupDir, ENGINE_DIR_NAME)
  fs.ensureDirSync(destDir)
  fs.copySync(engineDir, destDir, {
    filter: (src) => {
      const name = path.basename(src)
      return !IGNORED_BACKUP_ENTRIES.has(name)
    }
  })
  return relBackupDir
}

const readCurrentEngineVersion = readEngineVersion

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
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
      return pkg.version || 'local'
    } catch (error) {
      throw new Error(`Could not parse package.json at ${pkgPath}: ${error.message}`, { cause: error })
    }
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
        const baselineDir = options.quirePath ? path.resolve(options.quirePath) : undefined
        const customItems = detectLegacyCustomizations(cwd, baselineDir)
        if (customItems.length > 0) {
          console.info('')
          const label = baselineDir
            ? `Detected ${customItems.length} customized legacy engine file(s) that will be backed up to .quire-migration-backup/:`
            : `Found ${customItems.length} legacy root engine file(s) that will be backed up to .quire-migration-backup/ on migration:`
          console.info(chalk.yellow(`  ${label}`))
          for (const item of customItems.slice(0, 10)) {
            console.info(chalk.dim(`    - ${item.path} (${item.reason})`))
          }
          if (customItems.length > 10) {
            console.info(chalk.dim(`    ... and ${customItems.length - 10} more`))
          }
        }
        console.info('')
        console.info(chalk.yellow('This project uses the legacy ejected layout. Run "quire update --migrate" to move the engine into .quire-engine/ (legacy root files will be backed up to .quire-migration-backup/).'))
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
        chalk.cyan('Run "quire update --migrate" to safely move the Quire engine into .quire-engine/ (existing root engine files will be backed up to .quire-migration-backup/ and your content/ pages & data are never touched).')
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

    let customizedFiles
    let migrationBackupDir = null

    // Atomic swap with rollback protection
    try {
      if (decoupled) {
        customizedFiles = detectDecoupledEngineCustomizations(cwd, engineDir, tmpEngineDir)
        if (customizedFiles.length > 0) {
          migrationBackupDir = backupDecoupledEngineDir(cwd, engineDir)
        }
        fs.moveSync(engineDir, backupEngineDir, { overwrite: true })
        fs.moveSync(tmpEngineDir, engineDir, { overwrite: true })
        fs.removeSync(backupEngineDir)
      } else {
        // Detect any author customizations & back up legacy root engine files BEFORE removing anything
        customizedFiles = detectLegacyCustomizations(cwd, tmpEngineDir)
        migrationBackupDir = backupLegacyEngineEntries(cwd)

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
      if (migrationBackupDir) {
        console.error(chalk.yellow(`Your legacy engine files were backed up to ${migrationBackupDir}/.`))
      }
      process.exitCode = 1
      return
    }

    // Sync client-side engine JS assets without touching author custom.js
    quire.syncEngineAssets(engineDir, cwd, { preserveCustomJs: true })
    quire.ensureGitignoreEntries(cwd)

    // Update `.quire` metadata file safely (preserve existing fields or legacy plain-text version)
    const versionFilePath = path.join(cwd, versionFileName)
    let versionInfo = {}
    if (fs.existsSync(versionFilePath)) {
      const raw = fs.readFileSync(versionFilePath, 'utf8').trim()
      if (raw.startsWith('{')) {
        try {
          versionInfo = JSON.parse(raw)
        } catch {
          console.warn(chalk.yellow(`[quire update] Warning: existing ${versionFileName} was invalid JSON; resetting version metadata.`))
          versionInfo = {}
        }
      } else if (raw) {
        versionInfo = { cli: '<=1.0.0.rc-7', previousQuire11ty: raw }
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
    ]

    if (migrationBackupDir) {
      lines.push(`Backup:  ${chalk.yellow(`${migrationBackupDir}/`)}`)
    }

    if (customizedFiles.length > 0) {
      lines.push('')
      lines.push(chalk.yellow.bold(`⚠ ${customizedFiles.length} customized legacy file(s) preserved in ${migrationBackupDir}/:`))
      for (const item of customizedFiles.slice(0, 12)) {
        lines.push(chalk.yellow(`  • ${item.path} (${item.reason})`))
      }
      if (customizedFiles.length > 12) {
        lines.push(chalk.yellow(`  ... and ${customizedFiles.length - 12} more`))
      }
      lines.push(chalk.dim('Review or port these customizations from the backup folder, then delete it when ready.'))
    }

    lines.push(
      '',
      chalk.dim('Your content/ pages, YAML data, images, styles, theme.yaml, and custom.js were left untouched.'),
      chalk.dim('Run "quire validate" or "quire preview" to verify your publication.')
    )

    console.info(boxen(lines.join('\n'), {
      borderColor: customizedFiles.length > 0 ? 'yellow' : 'green',
      borderStyle: 'round',
      margin: 1,
      padding: 1
    }))
  }

  preAction(command) {
    testcwd(command)
  }
}
