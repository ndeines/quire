import { getEleventyRoot, isDecoupledProject } from '#lib/11ty/paths.js'
import Command from '#src/Command.js'
import chalk from 'chalk'
import { execaCommand } from 'execa'
import fs from 'fs-extra'
import isQuire from '#helpers/is-quire.js'
import os from 'node:os'
import packageConfig from '#src/packageConfig.js'
import path from 'node:path'
import semver from 'semver'
import { validateContentPages } from '#src/validators/utils.js'
import yamlValidation from '#src/validators/validate-yaml.js'

/**
 * Recursively check whether a Puppeteer Chrome/Chromium cache directory contains an executable
 */
function hasPuppeteerChrome() {
  const cacheDir = process.env.PUPPETEER_CACHE_DIR || path.join(os.homedir(), '.cache', 'puppeteer')
  const chromeDir = path.join(cacheDir, 'chrome')
  if (!fs.existsSync(chromeDir)) return false
  try {
    return fs.readdirSync(chromeDir).length > 0
  } catch {
    return false
  }
}

/**
 * Run a shell version probe safely without throwing
 */
async function probeCommand(cmd) {
  try {
    const { stdout } = await execaCommand(cmd)
    return { ok: true, output: stdout.trim().split('\n')[0] }
  } catch {
    return { ok: false, output: null }
  }
}

/**
 * Quire CLI `doctor` Command
 *
 * Runs preflight diagnostics for the local environment (Node, npm, Git, PDF renderer, Pandoc)
 * and, when invoked inside a Quire project, verifies project dependencies, version compatibility,
 * YAML files, and Markdown frontmatter.
 *
 * @class      DoctorCommand
 * @extends    {Command}
 */
export default class DoctorCommand extends Command {
  static definition = {
    name: 'doctor',
    description: 'Check your environment and Quire project health',
    summary: 'run preflight diagnostics',
    version: '1.0.0',
    args: [],
    options: [
      [ '--debug', 'run doctor with debug output' ],
    ],
  }

  constructor() {
    super(DoctorCommand.definition)
  }

  async action(options) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const cwd = process.cwd()
    let failures = 0
    let warnings = 0

    const pass = (label, detail = '') => {
      console.info(`${chalk.green('✔')} ${label}${detail ? chalk.dim(` — ${detail}`) : ''}`)
    }
    const warn = (label, detail = '', fix = '') => {
      warnings += 1
      console.warn(`${chalk.yellow('⚠')} ${label}${detail ? chalk.dim(` — ${detail}`) : ''}`)
      if (fix) console.warn(`  ${chalk.yellow('Fix:')} ${fix}`)
    }
    const fail = (label, detail = '', fix = '') => {
      failures += 1
      console.error(`${chalk.red('✖')} ${label}${detail ? chalk.dim(` — ${detail}`) : ''}`)
      if (fix) console.error(`  ${chalk.red('Fix:')} ${fix}`)
    }

    console.info(chalk.bold('\nQuire Environment Check\n'))

    // 1. Quire CLI version
    pass('Quire CLI', `v${packageConfig.version}`)

    // 2. Node.js version
    const cliRequiredNode = packageConfig.engines?.node || '>=22.0.0'
    if (semver.satisfies(process.version, cliRequiredNode)) {
      pass('Node.js', `${process.version} (satisfies ${cliRequiredNode})`)
    } else {
      warn(
        'Node.js',
        `running ${process.version}, Quire expects ${cliRequiredNode}`,
        'Install Node.js v22 LTS from https://nodejs.org/'
      )
    }

    // 3. npm
    const npmCheck = await probeCommand('npm --version')
    if (npmCheck.ok) {
      pass('npm', `v${npmCheck.output}`)
    } else {
      fail('npm', 'not found on PATH', 'Install Node.js (which includes npm) from https://nodejs.org/')
    }

    // 4. Git
    const gitCheck = await probeCommand('git --version')
    if (gitCheck.ok) {
      pass('Git', gitCheck.output)
    } else {
      fail('Git', 'not found on PATH', 'Install Git (macOS: xcode-select --install; Windows: https://gitforwindows.org/)')
    }

    // 5. PDF Renderer (Puppeteer Chrome or PrinceXML)
    const princeCheck = await probeCommand('prince --version')
    const chromeReady = hasPuppeteerChrome()
    if (chromeReady && princeCheck.ok) {
      pass('PDF renderer', `Paged.js (Puppeteer Chrome cached) & PrinceXML (${princeCheck.output})`)
    } else if (chromeReady) {
      pass('PDF renderer', 'Paged.js (Puppeteer Chrome cached)')
    } else if (princeCheck.ok) {
      pass('PDF renderer', `PrinceXML (${princeCheck.output})`)
    } else {
      warn(
        'PDF renderer',
        'Puppeteer Chrome cache and PrinceXML were not found (web & EPUB will still work)',
        'Run "npx puppeteer browsers install chrome" to enable "quire pdf"'
      )
    }

    // 6. Optional Pandoc
    const pandocCheck = await probeCommand('pandoc --version')
    if (pandocCheck.ok) {
      pass('Pandoc (optional)', pandocCheck.output)
    } else {
      console.info(`${chalk.dim('ℹ')} Pandoc (optional) — not installed (only needed for Word .docx conversion or "--lib pandoc")`)
    }

    // 7. Project-level checks if inside a Quire project
    if (isQuire(cwd)) {
      console.info(chalk.bold(`\nProject Check (${path.basename(cwd)})\n`))

      const engineRoot = getEleventyRoot(cwd)
      const decoupled = isDecoupledProject(cwd)
      const nodeModulesPath = path.join(engineRoot, 'node_modules')
      const relEngine = path.relative(cwd, engineRoot)

      if (decoupled) {
        pass('Quire engine layout', 'decoupled (.quire-engine/) — safe for "quire update"')
      } else {
        console.info(`${chalk.dim('ℹ')} Quire engine layout — ejected in project root (run "quire update --migrate" to move engine into .quire-engine/)`)
      }

      if (fs.existsSync(nodeModulesPath)) {
        pass('Project dependencies', `${relEngine ? `${relEngine}/` : ''}node_modules installed`)
      } else {
        const installCmd = relEngine ? `npm install --prefix ${relEngine}` : 'npm install'
        fail('Project dependencies', 'node_modules directory is missing', `Run "${installCmd}" in this project folder`)
      }

      // Project package.json & Node engine compatibility
      const pkgPath = path.join(engineRoot, 'package.json')
      if (fs.existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
          const engineRange = pkg?.engines?.node
          if (engineRange && !semver.satisfies(process.version, engineRange)) {
            warn(
              'Project Node compatibility',
              `project pins Node ${engineRange}, current is ${process.version}`,
              `Switch to Node ${engineRange} to avoid build incompatibilities`
            )
          } else {
            pass('Quire 11ty template', `v${pkg.version || 'unknown'}`)
          }
        } catch {
          warn('Project package.json', 'could not parse package.json')
        }
      }

      // Run YAML & frontmatter validation
      const dataPath = path.join(cwd, 'content', '_data')
      const yamlFiles = fs.existsSync(dataPath)
        ? fs.readdirSync(dataPath)
          .filter((file) => file.endsWith('.yaml') || file.endsWith('.yml'))
          .map((file) => path.join(dataPath, file))
        : []

      const parsedData = {}
      const validationErrors = []
      for (const file of yamlFiles) {
        try {
          const doc = yamlValidation(file, cwd)
          parsedData[path.basename(file, path.extname(file))] = doc
        } catch (error) {
          validationErrors.push(error.reason || error.message)
        }
      }

      for (const err of validateContentPages(cwd, parsedData)) {
        validationErrors.push(err.reason || err.message)
      }

      if (validationErrors.length === 0) {
        pass('YAML & page frontmatter', 'valid (no issues found)')
      } else {
        fail(
          'YAML & page frontmatter',
          `${validationErrors.length} error${validationErrors.length === 1 ? '' : 's'} found`,
          'Run "quire validate" for full details'
        )
      }
    } else {
      console.info(chalk.dim('\nNot inside a Quire project directory (run inside a project to check YAML & dependencies).'))
    }

    // Summary
    console.info('')
    if (failures > 0) {
      console.error(chalk.red.bold(`Doctor found ${failures} blocking issue${failures === 1 ? '' : 's'} and ${warnings} warning${warnings === 1 ? '' : 's'}.`))
      process.exitCode = 1
    } else if (warnings > 0) {
      console.warn(chalk.yellow.bold(`Doctor finished with ${warnings} warning${warnings === 1 ? '' : 's'} (no blocking issues).`))
    } else {
      console.info(chalk.green.bold('All checks passed! Your Quire setup looks great.'))
    }
  }
}
