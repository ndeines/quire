import {
  buildDevcontainerConfig,
  buildGitHubActionsWorkflow,
  buildNetlifyConfig,
  buildVscodeSettings,
  detectGitBranch,
  writeScaffoldFile
} from '#src/lib/quire/deploy-templates.js'
import Command from '#src/Command.js'
import boxen from 'boxen'
import chalk from 'chalk'
import { isDecoupledProject } from '#lib/11ty/paths.js'
import path from 'node:path'
import testcwd from '#helpers/test-cwd.js'

/**
 * Quire CLI `deploy` Command
 *
 * Scaffolds zero-config publishing workflows (GitHub Pages Actions, Netlify) and/or a
 * one-click cloud sandbox (`.devcontainer/devcontainer.json`) tailored to the current
 * project's engine layout (`.quire-engine/` or legacy root).
 *
 * @class      DeployCommand
 * @extends    {Command}
 */
export default class DeployCommand extends Command {
  static definition = {
    name: 'deploy',
    aliases: ['publish-setup'],
    description: 'Generate ready-to-use publishing workflows (GitHub Pages, Netlify) or a Codespaces sandbox',
    summary: 'set up publishing or cloud sandbox',
    version: '1.0.0',
    args: [],
    options: [
      [ '--github-pages', 'generate .github/workflows/deploy.yml for automatic GitHub Pages publishing', false ],
      [ '--netlify', 'generate netlify.toml for Netlify publishing', false ],
      [ '--devcontainer', 'generate .devcontainer/devcontainer.json for one-click GitHub Codespaces', false ],
      [ '--all', 'generate GitHub Pages workflow, Netlify config, and Codespaces devcontainer', false ],
      [ '--branch <name>', 'git branch to deploy from (auto-detects current branch)' ],
      [ '--force', 'overwrite existing workflow or config files', false ],
      [ '--debug', 'run deploy command with debug output', false ],
    ],
  }

  constructor() {
    super(DeployCommand.definition)
  }

  async action(options = {}) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const cwd = options.cwd || process.cwd()
    const decoupled = isDecoupledProject(cwd)
    const branch = options.branch || detectGitBranch(cwd)
    const force = Boolean(options.force)

    const wantsAll = Boolean(options.all)
    const hasExplicitTarget = Boolean(options.githubPages || options.netlify || options.devcontainer || wantsAll)
    const doGithubPages = wantsAll || options.githubPages || !hasExplicitTarget
    const doNetlify = wantsAll || Boolean(options.netlify)
    const doDevcontainer = wantsAll || Boolean(options.devcontainer)

    const results = []

    if (doGithubPages) {
      const target = path.join(cwd, '.github', 'workflows', 'deploy.yml')
      results.push(
        writeScaffoldFile(target, buildGitHubActionsWorkflow({ branch, decoupled }), { force })
      )
    }

    if (doNetlify) {
      const target = path.join(cwd, 'netlify.toml')
      results.push(
        writeScaffoldFile(target, buildNetlifyConfig({ decoupled }), { force })
      )
    }

    if (doDevcontainer) {
      const devcontainerTarget = path.join(cwd, '.devcontainer', 'devcontainer.json')
      const vscodeTarget = path.join(cwd, '.vscode', 'settings.json')
      results.push(
        writeScaffoldFile(devcontainerTarget, buildDevcontainerConfig({ decoupled }), { force }),
        writeScaffoldFile(vscodeTarget, buildVscodeSettings(), { force })
      )
    }

    const written = results.filter((r) => r.status === 'written')
    const skipped = results.filter((r) => r.status === 'skipped')

    const lines = [chalk.green.bold('Quire Publishing & Sandbox Setup')]
    lines.push('')
    lines.push(`Engine layout detected: ${chalk.cyan(decoupled ? 'decoupled (.quire-engine/)' : 'ejected (project root)')}`)
    lines.push(`Deploy branch:          ${chalk.cyan(branch)}`)

    if (written.length) {
      lines.push('')
      lines.push(chalk.bold('Created:'))
      for (const item of written) {
        lines.push(`  ${chalk.green('✔')} ${path.relative(cwd, item.targetPath)}`)
      }
    }

    if (skipped.length) {
      lines.push('')
      lines.push(chalk.yellow('Skipped (already exists — pass --force to overwrite):'))
      for (const item of skipped) {
        lines.push(`  ${chalk.yellow('•')} ${path.relative(cwd, item.targetPath)}`)
      }
    }

    if (doGithubPages) {
      lines.push('')
      lines.push(chalk.bold('Next steps for GitHub Pages (zero-config subpath URLs, no git subtree):'))
      lines.push(`  1. Commit and push these files to GitHub on branch "${branch}".`)
      lines.push('  2. Open your repository -> Settings -> Pages -> Source: "GitHub Actions".')
      lines.push(`  3. Every push to "${branch}" builds with your pinned Quire engine and automatically sets the GitHub Pages URL.`)
      lines.push('  4. Optional: set "url:" in content/_data/publication.yaml only if you use a custom domain.')
    }

    if (doDevcontainer) {
      lines.push('')
      lines.push(chalk.bold('Next steps for Cloud Sandbox:'))
      lines.push(`  Push to GitHub and click Code -> Codespaces -> Create codespace on ${branch}.`)
    }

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
