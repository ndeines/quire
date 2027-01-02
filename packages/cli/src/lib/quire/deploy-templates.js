import fs from 'fs-extra'
import path from 'node:path'

/**
 * Detect the active local Git branch name from `.git/HEAD` (falling back to `'main'`).
 * Prevents GitHub Pages workflows from targeting `main` when a repo is initialized on `master`.
 *
 * @param  {String} cwd
 * @return {String}
 */
export function detectGitBranch(cwd) {
  try {
    const headPath = path.join(cwd, '.git', 'HEAD')
    if (!fs.existsSync(headPath)) return 'main'
    const raw = fs.readFileSync(headPath, 'utf8').trim()
    const match = raw.match(/^ref:\s+refs\/heads\/(.+)$/)
    return match ? match[1].trim() : 'main'
  } catch {
    return 'main'
  }
}

/**
 * Generate a GitHub Actions workflow (`.github/workflows/deploy.yml`) that validates,
 * builds, and publishes a Quire book to GitHub Pages automatically on push—replacing
 * manual `git subtree` steps and supporting both `.quire-engine/` and legacy root projects.
 *
 * @param  {Object} [options]
 * @param  {String} [options.branch='main']
 * @param  {Boolean} [options.decoupled=true]
 * @param  {String} [options.nodeVersion='22']
 * @return {String}
 */
export function buildGitHubActionsWorkflow({
  branch = 'main',
  decoupled = true,
  nodeVersion = '22'
} = {}) {
  const installStep = decoupled
    ? [
      '      - name: Install Quire engine dependencies',
      '        run: |',
      '          if [ -f .quire-engine/package-lock.json ]; then',
      '            npm ci --prefix .quire-engine',
      '          else',
      '            npm install --prefix .quire-engine',
      '          fi'
    ].join('\n')
    : [
      '      - name: Install project dependencies',
      '        run: |',
      '          if [ -f package-lock.json ]; then',
      '            npm ci',
      '          else',
      '            npm install',
      '          fi'
    ].join('\n')

  const buildCommand = decoupled
    ? 'node .quire-engine/node_modules/@11ty/eleventy/cmd.cjs --config=.quire-engine/.eleventy.js --input=content --output=_site'
    : 'node node_modules/@11ty/eleventy/cmd.cjs --config=.eleventy.js --input=content --output=_site'

  const buildEnv = decoupled
    ? [
      '          ELEVENTY_ENV: production',
      '          ELEVENTY_DATA: ../.quire-engine/content/_computed',
      '          ELEVENTY_INCLUDES: ../.quire-engine/_includes',
      '          ELEVENTY_LAYOUTS: ../.quire-engine/_layouts',
      '          QUIRE_PUBLICATION_URL: ${{ inputs.site_url || steps.pages.outputs.base_url }}',
    ].join('\n')
    : [
      '          ELEVENTY_ENV: production',
      '          QUIRE_PUBLICATION_URL: ${{ inputs.site_url || steps.pages.outputs.base_url }}',
    ].join('\n')

  return [
    'name: Publish Quire Site to GitHub Pages',
    '',
    'on:',
    '  push:',
    `    branches: ["${branch}"]`,
    '  workflow_dispatch:',
    '    inputs:',
    '      site_url:',
    '        description: "Optional override for publication base URL (defaults to GitHub Pages URL)"',
    '        required: false',
    '        type: string',
    '',
    'permissions:',
    '  contents: read',
    '  pages: write',
    '  id-token: write',
    '',
    'concurrency:',
    '  group: "pages"',
    '  cancel-in-progress: false',
    '',
    'jobs:',
    '  build:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - name: Checkout publication',
    '        uses: actions/checkout@v4',
    '',
    '      - name: Setup Node.js',
    '        uses: actions/setup-node@v4',
    '        with:',
    `          node-version: "${nodeVersion}"`,
    '',
    '      - name: Configure GitHub Pages',
    '        id: pages',
    '        uses: actions/configure-pages@v5',
    '',
    installStep,
    '',
    '      - name: Build Quire site with pinned engine',
    '        env:',
    buildEnv,
    '        run: |',
    `          ${buildCommand}`,
    '          touch _site/.nojekyll',
    '',
    '      - name: Upload built site artifact',
    '        uses: actions/upload-pages-artifact@v3',
    '        with:',
    '          path: ./_site',
    '',
    '  deploy:',
    '    environment:',
    '      name: github-pages',
    '      url: ${{ steps.deployment.outputs.page_url }}',
    '    runs-on: ubuntu-latest',
    '    needs: build',
    '    steps:',
    '      - name: Deploy to GitHub Pages',
    '        id: deployment',
    '        uses: actions/deploy-pages@v4',
    ''
  ].join('\n')
}

/**
 * Generate a `netlify.toml` configuration supporting both `.quire-engine/` and legacy root projects.
 * Builds directly with the project's pinned Eleventy engine so CI never depends on an upstream CLI release.
 *
 * @param  {Object} [options]
 * @param  {Boolean} [options.decoupled=true]
 * @param  {String} [options.nodeVersion='22']
 * @return {String}
 */
export function buildNetlifyConfig({ decoupled = true, nodeVersion = '22' } = {}) {
  const buildCommand = decoupled
    ? 'npm install --prefix .quire-engine && ELEVENTY_ENV=production ELEVENTY_DATA=../.quire-engine/content/_computed ELEVENTY_INCLUDES=../.quire-engine/_includes ELEVENTY_LAYOUTS=../.quire-engine/_layouts QUIRE_PUBLICATION_URL="${DEPLOY_PRIME_URL:-$URL}" node .quire-engine/node_modules/@11ty/eleventy/cmd.cjs --config=.quire-engine/.eleventy.js --input=content --output=_site'
    : 'npm install && ELEVENTY_ENV=production QUIRE_PUBLICATION_URL="${DEPLOY_PRIME_URL:-$URL}" node node_modules/@11ty/eleventy/cmd.cjs --config=.eleventy.js --input=content --output=_site'

  return [
    '# Netlify configuration for Quire publication',
    '[build]',
    `  command = '${buildCommand}'`,
    '  publish = "_site"',
    '',
    '[build.environment]',
    `  NODE_VERSION = "${nodeVersion}"`,
    ''
  ].join('\n')
}

/**
 * Generate a `.devcontainer/devcontainer.json` for one-click GitHub Codespaces / VS Code Dev Containers.
 *
 * @param  {Object} [options]
 * @param  {Boolean} [options.decoupled=true]
 * @return {String}
 */
const QUIRE_YAML_SCHEMAS = {
  'https://raw.githubusercontent.com/ndeines/quire/main/packages/cli/schemas/publication.schema.json': 'content/_data/publication.yaml',
  'https://raw.githubusercontent.com/ndeines/quire/main/packages/cli/schemas/config.schema.json': 'content/_data/config.yaml',
  'https://raw.githubusercontent.com/ndeines/quire/main/packages/cli/schemas/figures.schema.json': 'content/_data/figures.yaml',
  'https://raw.githubusercontent.com/ndeines/quire/main/packages/cli/schemas/objects.schema.json': 'content/_data/objects.yaml',
  'https://raw.githubusercontent.com/ndeines/quire/main/packages/cli/schemas/outline.schema.json': 'content/_data/outline.yaml',
  'https://raw.githubusercontent.com/ndeines/quire/main/packages/cli/schemas/references.schema.json': 'content/_data/references.yaml',
  'https://raw.githubusercontent.com/ndeines/quire/main/packages/cli/schemas/theme.schema.json': 'content/_data/theme.yaml'
}

export function buildDevcontainerConfig({ decoupled = true } = {}) {
  const postCreateCommand = decoupled
    ? 'npm install --prefix .quire-engine && npx --yes puppeteer browsers install chrome || true'
    : 'npm install && npx --yes puppeteer browsers install chrome || true'

  const config = {
    name: 'Quire Digital Publication Studio',
    image: 'mcr.microsoft.com/devcontainers/javascript-node:22-bookworm',
    postCreateCommand,
    forwardPorts: [4040, 8080],
    portsAttributes: {
      4040: {
        label: 'Quire Studio',
        onAutoForward: 'notify'
      },
      8080: {
        label: 'Quire Preview',
        onAutoForward: 'openBrowser'
      }
    },
    customizations: {
      vscode: {
        extensions: [
          'redhat.vscode-yaml',
          'yzhang.markdown-all-in-one'
        ],
        settings: {
          'files.autoSave': 'afterDelay',
          'yaml.validate': true,
          'yaml.format.enable': true,
          'yaml.schemas': QUIRE_YAML_SCHEMAS
        }
      }
    }
  }

  return `${JSON.stringify(config, null, 2)}\n`
}

/**
 * Generate `.vscode/settings.json` with author-friendly defaults for editing Markdown & YAML.
 *
 * @return {String}
 */
export function buildVscodeSettings() {
  const settings = {
    'editor.wordWrap': 'on',
    'files.autoSave': 'afterDelay',
    'yaml.validate': true,
    'yaml.schemas': QUIRE_YAML_SCHEMAS,
    'files.exclude': {
      '**/.11ty-vite': true,
      '**/node_modules': true
    }
  }

  return `${JSON.stringify(settings, null, 2)}\n`
}

/**
 * Write a generated scaffold file safely without silently overwriting user customizations
 * unless `force` is explicitly true.
 *
 * @param  {String} targetPath
 * @param  {String} content
 * @param  {Object} [options]
 * @param  {Boolean} [options.force=false]
 * @return {{ status: 'written'|'skipped', targetPath: String }}
 */
export function writeScaffoldFile(targetPath, content, { force = false } = {}) {
  if (fs.existsSync(targetPath) && !force) {
    return { status: 'skipped', targetPath }
  }
  fs.ensureDirSync(path.dirname(targetPath))
  fs.writeFileSync(targetPath, content, 'utf8')
  return { status: 'written', targetPath }
}
