import { ENGINE_DIR_NAME } from '#lib/11ty/paths.js'
import { execa, execaCommand } from 'execa'
import { isModernCssProject, rewriteAppJsForModernCss } from './modern-theme.js'
import config from '#lib/conf/config.js'
import { cwd } from 'node:process'
import fs from 'fs-extra'
import git from '#lib/git/index.js'
import { isEmpty } from '#helpers/is-empty.js'
import ora from 'ora'
import packageConfig from '#src/packageConfig.js'
import path from 'node:path'
import semver from 'semver'

const PACKAGE_NAME = '@thegetty/quire-11ty'

/**
 * Read the required quire-11ty version from the project `.quire` version file
 *
 * @param    {String}   projectPath  Absolute system path to the project root
 *
 * @return  {String|null}  version  Quire-11ty semantic version
 */
function getVersion(projectPath) {
  projectPath = projectPath || path.resolve(cwd())
  const versionFile = config.get('versionFile') || '.quire'
  const versionFilePath = path.join(projectPath, versionFile)
  if (!fs.existsSync(versionFilePath)) return null
  const version = fs.readFileSync(versionFilePath, { encoding: 'utf8' })
  const projectName = path.basename(projectPath)
  console.debug(`${projectName} set to use quire-11ty@${version}`)
  return version
}

/**
 * Read required quire-11ty and starter versions from starter peerDependencies
 *
 * @param    {String}   projectPath  Absolute system path to the project root
 *
 * @return  {Object}
 * @property {String} quire11tyVersion  Latest compatible Quire-11ty semantic version
 * @property {String} starterVersion  Starter project version defined in the starter package.json
 */
function getVersionsFromStarter(projectPath) {
  const pkgPath = path.join(projectPath, 'package.json')
  if (!fs.existsSync(pkgPath)) {
    return { quire11tyVersion: undefined, starterVersion: undefined }
  }
  const projectPackageConfig = fs.readFileSync(pkgPath, { encoding: 'utf8' })
  const { peerDependencies = {}, version: starterVersion } = JSON.parse(projectPackageConfig)
  const quire11tyVersion = peerDependencies[PACKAGE_NAME]
  return { quire11tyVersion, starterVersion }
}

/**
 * Resolve a starter repository URL or local filesystem path (absolute or relative to `process.cwd()`).
 *
 * @param  {String} starter
 * @return {String} path or URL to starter template
 */
export function resolveStarterPath(starter) {
  if (path.isAbsolute(starter) || starter.includes('://')) {
    return starter
  }

  return path.resolve(cwd(), starter)
}

/**
 * Clone or copy a Quire starter project
 *
 * @param    {String}   starter   A repository URL or an absolute path to local starter
 * @TODO resolve both absolute and relative paths to local starter repositories 
 * @param    {String}   projectPath  Absolute system path to the project root
 *
 * @return   {String}   quireVersion  A string indicating the current version
 *                                    of quire being used with a new project
 */
async function initStarter (starter, projectPath, options = {}) {
  projectPath = projectPath || cwd()
  const resolvedProjectPath = path.resolve(projectPath)

  // ensure that the target path exists
  fs.ensureDirSync(projectPath)

  // if the target directory exists it must be empty
  if (!isEmpty(projectPath)) {
    const location = projectPath === '.' ? 'the current directory' : resolvedProjectPath
    throw new Error(`[CLI] cannot create a starter project in ${location} because it is not empty`)
  }

  const resolvedStarter = resolveStarterPath(starter)
  if (options?.debug) {
    console.debug('[CLI:quire] init-starter',
      `\n  project: ${resolvedProjectPath}`,
      `\n  starter: ${resolvedStarter}`
    )
  }

  /**
   * Clone starter project repository
   */
  const spinner = !options?.debug
    ? ora(`Creating project in ${path.basename(resolvedProjectPath)}...`).start()
    : null

  if (options?.debug) {
    git.outputHandler((_command, stdout, stderr) => {
      stdout.pipe(process.stdout)
      stderr.pipe(process.stderr)
    })
  }

  try {
    await git
      .cwd(projectPath)
      .clone(resolvedStarter, '.', {
        ...(options?.debug && { '--progress': null })
      })
  } catch (error) {
    spinner?.fail('Could not download the starter project.')
    throw new Error(`Unable to clone starter project from ${resolvedStarter}: ${error.message}`, { cause: error })
  }

  /**
   * Determine the quire-11ty version to use in the new project,
   * from the quireVersion option or as required by the starter project.
   *
   * Uses 'latest' to get the latest semantic version compatible with version ranges
   */
  const { quire11tyVersion, starterVersion } = getVersionsFromStarter(projectPath)
  let quireVersion
  if (options.quirePath && fs.existsSync(path.join(options.quirePath, 'package.json'))) {
    const localPkg = JSON.parse(fs.readFileSync(path.join(options.quirePath, 'package.json'), 'utf8'))
    quireVersion = localPkg.version || await latest(options.quireVersion || quire11tyVersion)
  } else {
    quireVersion = await latest(options.quireVersion || quire11tyVersion)
  }
  const projectName = path.basename(resolvedProjectPath)
  if (spinner) {
    spinner.succeed(`Starter template ready (${projectName} using quire-11ty@${quireVersion})`)
  } else {
    console.info(`${projectName} set to use quire-11ty@${quireVersion}`)
  }

  /**
   * Write quire-11ty, quire-cli, starter versions to the version file
   */
  const versionInfo = {
    'quire-11ty': quireVersion,
    cli: packageConfig.version,
    starter: `${resolvedStarter}@${starterVersion}`,
  }
  const versionFile = config.get('versionFile') || '.quire'
  fs.writeFileSync(path.join(projectPath, versionFile), JSON.stringify(versionInfo))

  await fs.remove(path.join(projectPath, '.git'))
  await fs.remove(path.join(projectPath, 'package.json'))
  await execaCommand('npm init --yes', { cwd: projectPath })

  const projectFiles = fs.readdirSync(projectPath)
  try {
    await git.init({ '--initial-branch': 'main' }).add(projectFiles).commit('Initial Commit')
  } catch {
    await git.init().add(projectFiles).commit('Initial Commit')
  }
  return quireVersion
}

export { ENGINE_DIR_NAME }

export const LEGACY_ENGINE_ENTRIES = [
  '_includes',
  '_layouts',
  '_lib',
  '_plugins',
  '_tests',
  '.eleventy.js',
  '.eleventyignore',
  '.node-version',
  'eslint.config.js',
  'lighthouserc.json',
  'package.json',
  'package-lock.json',
  'node_modules',
]

const IGNORED_ENGINE_DIRS = new Set(['node_modules', '_site', '_epub', 'public', '.11ty-vite', '.temp'])

/**
 * Ensure project `.gitignore` excludes engine dependencies and build artifacts.
 * Uses only standard `fs` methods for compatibility with `memfs` test doubles.
 *
 * @param  {String} projectPath
 */
function ensureGitignoreEntries(projectPath) {
  const gitignorePath = path.join(projectPath, '.gitignore')
  const requiredEntries = [
    `${ENGINE_DIR_NAME}/node_modules/`,
    '.quire-migration-backup/',
    '.11ty-vite/',
    'public/',
    '.temp/',
  ]

  let existing = ''
  if (fs.existsSync(gitignorePath)) {
    existing = fs.readFileSync(gitignorePath, 'utf8')
  }

  const lines = new Set(existing.split(/\r?\n/).map((line) => line.trim()))
  const missing = requiredEntries.filter((entry) => !lines.has(entry))

  if (missing.length > 0) {
    const prefix = existing && !existing.endsWith('\n') ? '\n' : ''
    const header = existing ? '\n# Quire engine dependencies & build cache\n' : '# Quire engine dependencies & build cache\n'
    fs.writeFileSync(gitignorePath, `${existing}${prefix}${header}${missing.join('\n')}\n`, 'utf8')
  }
}

/**
 * Copy required engine client-side assets (`content/_assets/javascript/`) into the project's
 * `content/_assets/` folder so Vite/Eleventy can serve them, optionally preserving `custom.js`.
 *
 * @param  {String} engineSourceDir
 * @param  {String} projectPath
 * @param  {Object} [options]
 * @param  {Boolean} [options.preserveCustomJs=false]
 */
function syncEngineAssets(engineSourceDir, projectPath, { preserveCustomJs = false } = {}) {
  const srcAssets = path.join(engineSourceDir, 'content', '_assets')
  if (!fs.existsSync(srcAssets)) return

  const destAssets = path.join(projectPath, 'content', '_assets')
  const modernCssActive = isModernCssProject(projectPath)
  const customJsPath = path.join(destAssets, 'javascript', 'custom.js')
  const savedCustomJs = preserveCustomJs && fs.existsSync(customJsPath)
    ? fs.readFileSync(customJsPath, 'utf8')
    : null

  fs.mkdirSync(destAssets, { recursive: true })
  fs.cpSync(srcAssets, destAssets, { recursive: true })

  if (savedCustomJs !== null) {
    fs.writeFileSync(customJsPath, savedCustomJs, 'utf8')
  } else if (!fs.existsSync(customJsPath)) {
    fs.mkdirSync(path.dirname(customJsPath), { recursive: true })
    fs.writeFileSync(customJsPath, '// Add custom client-side JavaScript for your publication here.\n', 'utf8')
  }

  if (modernCssActive) {
    rewriteAppJsForModernCss(projectPath)
  }
}

/**
 * Stage a `@thegetty/quire-11ty` package (from local `--quire-path` or npm tarball) into `targetDir`.
 *
 * @param  {String} targetDir
 * @param  {String} quireVersion
 * @param  {Object} [options]
 */
async function stageQuireEngine(targetDir, quireVersion, options = {}) {
  const { quirePath } = options
  const quire11tyPackage = `${PACKAGE_NAME}@${quireVersion}`

  fs.mkdirSync(targetDir, { recursive: true })

  if (quirePath && fs.existsSync(quirePath)) {
    fs.cpSync(quirePath, targetDir, {
      recursive: true,
      filter: (src) => !IGNORED_ENGINE_DIRS.has(path.basename(src))
    })
  } else {
    const packArgs = [
      'pack',
      ...(options.debug ? ['--loglevel', 'verbose'] : ['--quiet']),
      '--pack-destination',
      targetDir,
      quire11tyPackage
    ]
    await execa('npm', packArgs)

    // Extract only the package dir from the tarball and strip it from the extracted path
    const tarballPath = path.join(targetDir, `thegetty-quire-11ty-${quireVersion}.tgz`)
    await execa('tar', ['-xzf', tarballPath, '-C', targetDir, '--strip-components=1', 'package/'])

    fs.rmSync(tarballPath)
  }
}

/**
 * Install `quire-11ty` into a quire project.
 * By default, installs engine files cleanly into `.quire-engine/` so the project root
 * stays focused on `content/` and `README.md`. Pass `{ eject: true }` for the legacy
 * root-ejected layout.
 *
 * @param  {String}  projectPath  Absolute system path to the project root
 * @param  {String}  quireVersion Semantic version of `@thegetty/quire-11ty`
 * @param  {Object}  options      options passed from `quire new` command
 * @return  {Promise}
 */
async function installInProject(projectPath, quireVersion, options = {}) {
  const { eject = false } = options
  const quire11tyPackage = `${PACKAGE_NAME}@${quireVersion}`
  const engineTargetDir = eject ? projectPath : path.join(projectPath, ENGINE_DIR_NAME)

  if (options.debug) {
    console.debug(
      `[CLI:quire] installing ${quire11tyPackage} into ${path.resolve(engineTargetDir)} (${eject ? 'ejected' : 'decoupled'})`
    )
  }

  const themeSpinner = !options.debug
    ? ora(`Installing Quire engine (${quire11tyPackage})...`).start()
    : null

  /**
   * Remove the temporary starter `package.json` created by `initStarter`
   */
  await git
    .cwd(projectPath)
    .rm(['package.json'])
    .catch((error) => console.error('[CLI:error] ', error))
  fs.rmSync(path.join(projectPath, 'package.json'), { force: true })

  const temp11tyDirectory = '.temp'
  const tempDir = path.join(projectPath, temp11tyDirectory)

  try {
    await stageQuireEngine(tempDir, quireVersion, options)

    if (eject) {
      // Legacy root-ejected installation: copy everything directly into projectPath
      fs.cpSync(tempDir, projectPath, { recursive: true })
    } else {
      // Clean decoupled installation: keep engine files in `.quire-engine/` and copy only JS assets to `content/_assets/`
      fs.mkdirSync(engineTargetDir, { recursive: true })
      fs.cpSync(tempDir, engineTargetDir, { recursive: true })
      syncEngineAssets(tempDir, projectPath)
      ensureGitignoreEntries(projectPath)
    }
    themeSpinner?.succeed(`Installed Quire engine (${quire11tyPackage})`)
  } catch (error) {
    themeSpinner?.fail('Failed to install Quire engine.')
    fs.rmSync(tempDir, { force: true, recursive: true })
    throw error
  }

  if (options.debug) {
    console.debug('[CLI:quire] installing dev dependencies into quire engine')
  }

  const depsSpinner = !options.debug
    ? ora('Installing project dependencies (this may take a minute)...').start()
    : null

  /**
   * Manually install necessary dev dependencies to run 11ty;
   * these must be `devDependencies` so that they are not bundled into
   * the final `_site` package when running `quire build`
   */
  try {
    await execaCommand('npm install --save-dev', { cwd: engineTargetDir })
    depsSpinner?.succeed('Installed project dependencies')
  } catch (error) {
    depsSpinner?.fail('Failed to install project dependencies.')
    if (options.debug) {
      console.warn('[CLI:error]', error)
    }
    fs.rmSync(projectPath, { force: true, recursive: true })
    throw new Error(`Could not install project dependencies: ${error.shortMessage || error.message}`, { cause: error })
  }

  const stagedEntries = fs
    .readdirSync(tempDir)
    .filter((filePath) => !IGNORED_ENGINE_DIRS.has(filePath))

  let filesToCommit
  if (eject) {
    filesToCommit = [...stagedEntries, 'package-lock.json']
  } else {
    filesToCommit = stagedEntries.map((entry) => path.join(ENGINE_DIR_NAME, entry))
    if (fs.existsSync(path.join(engineTargetDir, 'package-lock.json'))) {
      filesToCommit.push(path.join(ENGINE_DIR_NAME, 'package-lock.json'))
    }
    if (fs.existsSync(path.join(projectPath, '.gitignore'))) {
      filesToCommit.push('.gitignore')
    }
    if (fs.existsSync(path.join(projectPath, 'content', '_assets'))) {
      filesToCommit.push(path.join('content', '_assets'))
    }
  }

  /**
   * Create an additional commit of new `@thegetty/quire-11ty` files in repository
   * @todo use a localized string for the commit message
   */
  await git.add(filesToCommit).commit('Adds `@thegetty/quire-11ty` files')

  // remove temporary 11ty install directory
  fs.rmSync(path.join(projectPath, temp11tyDirectory), { force: true, recursive: true })
}

/**
 * Retrieve latest published version of the `quire-11ty` package
 * or the latest compatible version with the provided semantic version string
 * 
 * @param {String} version A semantic version string, i.e `1.0.0`
 * @return {String} `quire-11ty@latest` semantic version string
 */
async function latest(version) {
  if (!version || version === 'latest') {
    const { stdout } = await execa('npm', ['view', PACKAGE_NAME, 'version'])
    return stdout.trim()
  }

  const response = await fetch(`https://registry.npmjs.org/${PACKAGE_NAME}`)
  if (!response.ok) {
    throw new Error(`[CLI:quire] Failed to fetch ${PACKAGE_NAME} versions from npm registry (HTTP ${response.status}).`)
  }
  const json = await response.json()
  const versions = Object.keys(json.versions || {})
  const quireVersion = semver.maxSatisfying(versions, version)

  if (!quireVersion) {
    throw new Error(`[CLI:quire] Sorry, we couldn't find a version of quire-11ty compatible with the version "${version}". You can set the quire-11ty version in the starter project's package.json or specify a version when running \`quire new\` with the \`--quire-version\` flag. You can run \`npm view @thegetty/quire-11ty versions\` to view all versions.`)
  }

  return quireVersion
}

export const quire = {
  ensureGitignoreEntries,
  getVersion,
  initStarter,
  installInProject,
  latest,
  stageQuireEngine,
  syncEngineAssets,
}
