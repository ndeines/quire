import { ENGINE_DIR_NAME } from '#src/lib/quire/index.js'
import { isDecoupledProject } from '#lib/11ty/paths.js'
import Command from '#src/Command.js'
import chalk from 'chalk'
import fs from 'fs-extra'
import path from 'node:path'
import testcwd from '#helpers/test-cwd.js'

const SKIPPED_ENGINE_ENTRIES = new Set([
  '_site',
  '_epub',
  '_pdf',
  'public',
  '.11ty-vite',
  '.temp',
  '.git',
])

/**
 * Recursively merge files from `srcDir` into `destDir`.
 * Existing files in `destDir` are preserved unless `force` is true.
 *
 * @param  {String} srcDir
 * @param  {String} destDir
 * @param  {String} relPrefix
 * @param  {Object} options
 * @param  {Boolean} options.dryRun
 * @param  {Boolean} options.force
 * @param  {Object} report
 */
function mergeDirectory(srcDir, destDir, relPrefix, { dryRun, force }, report) {
  if (!dryRun) {
    fs.ensureDirSync(destDir)
  }

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name)
    const destPath = path.join(destDir, entry.name)
    const relPath = relPrefix ? path.posix.join(relPrefix, entry.name) : entry.name

    if (entry.isDirectory()) {
      if (!fs.existsSync(destPath)) {
        report.promoted.push(`${relPath}/`)
        if (!dryRun) {
          fs.moveSync(srcPath, destPath)
        }
      } else {
        mergeDirectory(srcPath, destPath, relPath, { dryRun, force }, report)
      }
    } else {
      if (fs.existsSync(destPath)) {
        if (force) {
          report.overwritten.push(relPath)
          if (!dryRun) {
            fs.moveSync(srcPath, destPath, { overwrite: true })
          }
        } else {
          report.preservedOverrides.push(relPath)
        }
      } else {
        report.promoted.push(relPath)
        if (!dryRun) {
          fs.moveSync(srcPath, destPath)
        }
      }
    }
  }
}

/**
 * Promote a decoupled `.quire-engine/` project to full root-ejected ownership.
 *
 * @param  {String} projectRoot
 * @param  {Object} [options]
 * @param  {Boolean} [options.dryRun=false]
 * @param  {Boolean} [options.force=false]
 * @return {Object} Summary of promoted, preserved, and overwritten paths
 */
export function ejectProject(projectRoot, { dryRun = false, force = false } = {}) {
  const resolvedRoot = path.resolve(projectRoot)
  const engineDir = path.join(resolvedRoot, ENGINE_DIR_NAME)

  const report = {
    alreadyEjected: false,
    dryRun,
    overwritten: [],
    preservedOverrides: [],
    promoted: [],
  }

  if (!isDecoupledProject(resolvedRoot)) {
    report.alreadyEjected = true
    return report
  }

  const engineEntries = fs.readdirSync(engineDir, { withFileTypes: true })
  for (const entry of engineEntries) {
    if (SKIPPED_ENGINE_ENTRIES.has(entry.name)) continue

    const srcPath = path.join(engineDir, entry.name)

    // Only promote `content/_computed/` from engine `content/`; never touch user pages/data/assets
    if (entry.name === 'content') {
      const engineComputedDir = path.join(srcPath, '_computed')
      if (fs.existsSync(engineComputedDir)) {
        const destComputedDir = path.join(resolvedRoot, 'content', '_computed')
        if (!fs.existsSync(destComputedDir)) {
          report.promoted.push('content/_computed/')
          if (!dryRun) {
            fs.ensureDirSync(path.dirname(destComputedDir))
            fs.moveSync(engineComputedDir, destComputedDir)
          }
        } else {
          // If both engine and project define `eleventyComputed.js`, merge them via a wrapper
          // (unless `--force`) so engine computed properties (`order`, `canonicalURL`, `pageData`) stay intact.
          const engineComputedFile = path.join(engineComputedDir, 'eleventyComputed.js')
          const projectComputedFile = path.join(destComputedDir, 'eleventyComputed.js')
          if (!force && fs.existsSync(engineComputedFile) && fs.existsSync(projectComputedFile)) {
            report.preservedOverrides.push('content/_computed/eleventyComputed.js (merged with engine defaults)')
            if (!dryRun) {
              fs.moveSync(projectComputedFile, path.join(destComputedDir, 'eleventyComputed.custom.js'), { overwrite: true })
              fs.moveSync(engineComputedFile, path.join(destComputedDir, 'eleventyComputed.engine.js'), { overwrite: true })
              fs.writeFileSync(
                projectComputedFile,
                [
                  'import engineComputed from \'./eleventyComputed.engine.js\'',
                  'import customComputed from \'./eleventyComputed.custom.js\'',
                  '',
                  'export default {',
                  '  ...engineComputed,',
                  '  ...customComputed,',
                  '}',
                  '',
                ].join('\n'),
                'utf8'
              )
            }
          }
          mergeDirectory(engineComputedDir, destComputedDir, 'content/_computed', { dryRun, force }, report)
        }
      }
      continue
    }

    const destPath = path.join(resolvedRoot, entry.name)
    if (entry.isDirectory()) {
      if (!fs.existsSync(destPath)) {
        report.promoted.push(`${entry.name}/`)
        if (!dryRun) {
          fs.moveSync(srcPath, destPath)
        }
      } else {
        mergeDirectory(srcPath, destPath, entry.name, { dryRun, force }, report)
      }
    } else if (fs.existsSync(destPath)) {
      if (force) {
        report.overwritten.push(entry.name)
        if (!dryRun) {
          fs.moveSync(srcPath, destPath, { overwrite: true })
        }
      } else {
        report.preservedOverrides.push(entry.name)
      }
    } else {
      report.promoted.push(entry.name)
      if (!dryRun) {
        fs.moveSync(srcPath, destPath)
      }
    }
  }

  if (!dryRun) {
    fs.removeSync(engineDir)

    // Update `.quire` metadata if present and JSON
    const quireFile = path.join(resolvedRoot, '.quire')
    if (fs.existsSync(quireFile)) {
      try {
        const meta = JSON.parse(fs.readFileSync(quireFile, 'utf8'))
        meta.ejected = true
        fs.writeFileSync(quireFile, JSON.stringify(meta, null, 2) + '\n', 'utf8')
      } catch {
        // Legacy plain-text `.quire` version string — leave untouched
      }
    }

    // Ensure root `node_modules/` is ignored in `.gitignore`
    const gitignorePath = path.join(resolvedRoot, '.gitignore')
    const existing = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf8') : ''
    const lines = new Set(existing.split(/\r?\n/).map((line) => line.trim()))
    if (!lines.has('node_modules/') && !lines.has('node_modules')) {
      const prefix = existing && !existing.endsWith('\n') ? '\n' : ''
      fs.writeFileSync(gitignorePath, `${existing}${prefix}node_modules/\n`, 'utf8')
    }
  }

  return report
}

/**
 * Quire CLI `eject` Command
 *
 * Promotes a decoupled `.quire-engine/` project to full root-ejected ownership
 * when a developer needs to directly modify core engine plugins or configuration.
 *
 * @class      EjectCommand
 * @extends    {Command}
 */
export default class EjectCommand extends Command {
  static definition = {
    name: 'eject',
    description: 'Move .quire-engine/ files into the project root for full template and plugin ownership',
    summary: 'eject decoupled engine to project root',
    version: '1.0.0',
    args: [],
    options: [
      [ '--dry-run', 'preview files to move and check for conflicts without modifying anything' ],
      [ '--force', 'overwrite existing project-root files that conflict with engine files' ],
      [ '--debug', 'run eject with debug output' ],
    ],
  }

  constructor() {
    super(EjectCommand.definition)
  }

  async action(options = {}) {
    const cwd = process.cwd()

    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const report = ejectProject(cwd, {
      dryRun: Boolean(options.dryRun),
      force: Boolean(options.force),
    })

    if (report.alreadyEjected) {
      console.info(chalk.yellow('This project is already ejected (no .quire-engine/ directory found).'))
      return
    }

    const modeLabel = report.dryRun ? '[dry-run] Would eject' : 'Ejected'
    console.info(chalk.green(`${modeLabel} Quire engine from ${ENGINE_DIR_NAME}/ to project root.`))
    console.info(`  Promoted entries: ${report.promoted.length}`)
    if (options.dryRun || options.debug) {
      for (const item of report.promoted) {
        console.info(`    + ${item}`)
      }
    }

    if (report.preservedOverrides.length > 0) {
      console.info(chalk.yellow(`  Preserved ${report.preservedOverrides.length} existing project-root override(s):`))
      for (const item of report.preservedOverrides) {
        console.info(`    • ${item}`)
      }
    }

    if (report.overwritten.length > 0) {
      console.info(chalk.yellow(`  Overwrote ${report.overwritten.length} conflicting file(s) (--force):`))
      for (const item of report.overwritten) {
        console.info(`    ! ${item}`)
      }
    }

    if (report.dryRun) {
      console.info('\nRun `quire eject` without `--dry-run` to apply these changes.')
    } else {
      console.info('\nYour project now owns `_layouts/`, `_includes/`, `_plugins/`, `.eleventy.js`, and `package.json` directly.')
      console.info('Tip: You can still customize layouts or plugins without ejecting in future projects using `quire.config.js` and project-root `_layouts/` / `_includes/`.')
    }
  }

  preAction(command) {
    testcwd(command)
  }
}
