import chalk from 'chalk'
import { execa } from 'execa'
import fs from 'node:fs'
import path from 'node:path'
import { resolveProjectPaths } from './paths.js'

/**
 * A factory function to configure an Eleventy CLI command
 *
 * @param  {Object}  options  Eleventy configuration options
 * @return  {Object} Eleventy CLI options, env, and resolved projectRoot
 */
const factory = (options = {}) => {
  const paths = resolveProjectPaths(options.cwd || process.cwd())
  const { config, eleventyRoot, input, output, projectRoot } = paths

  if (options.debug) {
    console.debug('[CLI:11ty] projectRoot %s\n%o', projectRoot, paths)
  }

  /**
   * Use the version of Eleventy installed in the project engine
   *
   * NB: in eleventy v3 the CLI extension (".cjs") is load-bearing but v2 is simply ".js"
   */
  const eleventyModuleDir = path.join(eleventyRoot, 'node_modules', '@11ty', 'eleventy')
  const packagePath = path.join(eleventyModuleDir, 'package.json')

  if (!fs.existsSync(packagePath)) {
    const installHint = eleventyRoot !== projectRoot
      ? `npm install --prefix ${path.relative(projectRoot, eleventyRoot)}`
      : 'npm install'
    const message = `Quire engine dependencies are missing (${path.relative(projectRoot, eleventyModuleDir)}). Fix: Run "${installHint}" or "quire update" to restore dependencies.`
    console.error(chalk.red(`Quire engine dependencies are missing (${path.relative(projectRoot, eleventyModuleDir)}).`))
    console.error(chalk.yellow(`Fix: Run "${installHint}" or "quire update" to restore dependencies.`))
    const err = new Error(message)
    err.exitCode = 1
    throw err
  }

  let pack
  try {
    pack = JSON.parse(fs.readFileSync(packagePath, 'utf8'))
  } catch (error) {
    const err = new Error(`Could not parse Eleventy package.json at ${packagePath}: ${error.message}`)
    err.exitCode = 1
    throw err
  }

  const { version } = pack

  const eleventyMajorVer = version.split('.').at(0)

  let eleventy = path.join(eleventyModuleDir, 'cmd.cjs')

  if (Number(eleventyMajorVer) < 3) {
    eleventy = path.join(eleventyModuleDir, 'cmd.js')
  }

  const command = [
    eleventy,
    `--config=${config}`,
    `--input=${input}`,
    `--output=${output}`
  ]

  if (options.quiet) command.push('--quiet')
  if (options.verbose) command.push('--verbose')

  /**
   * Set execa environment variables
   * @see https://github.com/sindresorhus/execa#env
   *
   * Set environment variables for paths relative to eleventy `input` dir,
   * to allow `quire-11ty` to be decouple from the project input directory.
   * Nota bene: environment variables read into the eleventy configuration
   * file _must_ be set before the eleventy configuration file is parsed.
   * @see https://github.com/11ty/eleventy/issues/2655
   */
  const env = {
    ELEVENTY_DATA: paths.data,
    ELEVENTY_INCLUDES: paths.includes,
    ELEVENTY_LAYOUTS: paths.layouts,
  }

  if (options.debug) {
    env.DEBUG = 'Eleventy*'
    env.QUIRE_DEBUG_LOG = 'DEBUG'
  }

  return { command, env, projectRoot }
}

/**
 * A wrapper module for using the Eleventy CLI programmatically
 * @see https://www.11ty.dev/docs/usage/#command-line-usage
 */
export default {
  build: async (options = {}) => {
    if (options.debug) {
      console.info('[CLI:11ty] running eleventy build')
    }

    const { command, env, projectRoot } = factory(options)

    if (options.dryRun) command.push('--dryrun')
    if (options.debug) env.QUIRE_DEBUG_LOG = 'DEBUG'
    env.ELEVENTY_ENV = 'production'

    const buildProcess = execa('node', command, {
      all: true,
      cwd: projectRoot,
      env,
      nodePath: process.execPath,
      reject: false
    })
    buildProcess.all.pipe(process.stdout)
    const result = await buildProcess

    if (result.exitCode !== 0) {
      console.error(
        chalk.red('\nQuire build failed. Review the error above, run "quire validate" to check your YAML and images, or re-run with "--debug" for full technical details.')
      )
      const err = new Error('Quire build failed.')
      err.exitCode = result.exitCode || 1
      throw err
    }
  },

  serve: async (options = {}) => {
    if (options.debug) {
      console.info('[CLI:11ty] running eleventy serve')
    }

    const { command, env, projectRoot } = factory(options)

    command.push('--serve')

    if (options.port) command.push(`--port=${options.port}`)
    if (options.debug) env.QUIRE_DEBUG_LOG = 'DEBUG'

    env.ELEVENTY_ENV = 'development'

    const serveProcess = execa('node', command, {
      all: true,
      cwd: projectRoot,
      env,
      nodePath: process.execPath,
      reject: false
    })
    serveProcess.all.pipe(process.stdout)
    const result = await serveProcess

    if (result.exitCode && result.exitCode !== 0 && !result.isTerminated) {
      console.error(
        chalk.red('\nQuire preview stopped with an error. Run "quire validate" to check your YAML and images, or re-run with "--debug" for full details.')
      )
      const err = new Error('Quire preview stopped with an error.')
      err.exitCode = result.exitCode || 1
      throw err
    }
  }
}
