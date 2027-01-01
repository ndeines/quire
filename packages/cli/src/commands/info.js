import { getEleventyRoot, isDecoupledProject } from '#lib/11ty/paths.js'
import Command from '#src/Command.js'
import { execaCommand } from 'execa'
import fs from 'node:fs'
import os from 'node:os'
import packageConfig from '#src/packageConfig.js'
import path from 'node:path'
import semver from 'semver'
import testcwd from '#helpers/test-cwd.js'

/**
 * Quire CLI `info` Command
 *
 * Lists the quire-cli, quire-11ty, starter, node, and npm versions for the current project.
 *
 * @class      InfoCommand
 * @extends    {Command}
 */
export default class InfoCommand extends Command {
  static definition = {
    name: 'info',
    description: 'List Quire cli, quire-11ty, and node versions',
    summary: 'list info',
    version: '1.0.0',
    args: [],
    options: [
      ['--debug', 'include os versions in output']
    ],
  }

  constructor() {
    super(InfoCommand.definition)
  }

  async action(options, command) {
    if (options.debug) {
      console.debug(
        '[CLI] Command \'%s\' called with options %o',
        this.name(),
        options
      )
    }

    // Load filename from config with a default constraint if it doesn't exist
    const versionFileName = this.config.get('versionFile')
    let versionInfo = { cli: '<=1.0.0.rc-7' }

    try {
      const versionFileData = fs.readFileSync(versionFileName, { encoding: 'utf8' })

      versionInfo = JSON.parse(versionFileData)
    } catch (error) {
      console.warn(
        'This project was generated with the quire-cli prior to version 1.0.0.rc-8. Updating the version file to the new format, though this project\'s version file will not contain specific starter version information.'
      )

      fs.writeFileSync(versionFileName, JSON.stringify(versionInfo))
    }

    const cwd = process.cwd()
    const engineRoot = getEleventyRoot(cwd)
    const enginePkgPath = path.join(engineRoot, 'package.json')
    const decoupled = isDecoupledProject(cwd)
    const { name: projectDirectory } = path.parse(cwd)

    const versions = [
      {
        title: `[${projectDirectory}]`,
        items: [
          {
            name: 'quire-cli',
            get: () => versionInfo.cli,
          },
          {
            name: 'quire-11ty',
            get: () => {
              if (fs.existsSync(enginePkgPath)) {
                const { version } = JSON.parse(fs.readFileSync(enginePkgPath, 'utf8'))
                return version
              }
              return versionInfo['quire-11ty'] || 'unknown'
            },
          },
          {
            name: 'engine',
            get: () => decoupled ? 'decoupled (.quire-engine)' : 'ejected (project root)',
          },
          {
            name: 'starter',
            get: () => versionInfo.starter,
          },
        ],
      },
      {
        title: '[System]',
        items: [
          {
            name: 'quire-cli',
            get: () => packageConfig.version,
          },
          {
            debug: true,
            name: 'node',
            get: () => process.version,
          },
          {
            debug: true,
            name: 'npm',
            get: async () => {
              const { stdout } = await execaCommand('npm --version')
              return stdout
            },
          },
          {
            debug: true,
            name: 'os',
            get: () => `${os.type()} ${os.release()}`,
          },
        ],
      },
    ]

    /**
     * Filter the command output based on `debug` settings
     */
    for (const { items, title } of versions) {
      const resolved = await Promise.all(
        items
          .filter(({ debug }) => !debug || (options.debug && debug))
          .map(async ({ name, get }) => `${name} ${await get()}`)
      )
      console.info(`${title}\n ${resolved.join('\n ')}`)
    }

    /**
     * Gently surface Node version compatibility warnings if the project pins a Node range
     */
    try {
      const pkg = JSON.parse(fs.readFileSync(enginePkgPath, 'utf8'))
      const requiredNode = pkg?.engines?.node
      if (requiredNode && !semver.satisfies(process.version, requiredNode)) {
        console.warn(
          `\nWarning: This project expects Node.js ${requiredNode}, but you are running ${process.version}.`
        )
      }
    } catch {
      // ignore if package.json is absent or unreadable
    }
  }

  preAction(command) {
    testcwd(command)
  }
}
