import { Command as CommanderCommand } from 'commander'
import { applyModernCssTheme, MODERN_CSS } from '#lib/quire/modern-theme.js'
import { buildDevcontainerConfig, buildVscodeSettings } from '#lib/quire/deploy-templates.js'
import { ejectProject } from '#src/commands/eject.js'
import { packageEpubFromManifest } from '#lib/epub/packager.js'
import { registerOption } from '#src/main.js'
import { resolveProjectPaths } from '#lib/11ty/paths.js'
import Command from '#src/Command.js'
import { strFromU8, unzipSync } from 'fflate'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'

test('packageEpub excludes .eot/.scss fonts, omits missing manifest files, synthesizes fallback nav.xhtml, and skips unknown a11y', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8b-epub-'))
  t.teardown(() => fs.removeSync(tmpDir))

  const epubDir = path.join(tmpDir, '_epub')
  fs.ensureDirSync(path.join(epubDir, '_assets', 'fonts'))
  fs.ensureDirSync(path.join(epubDir, '_assets', 'styles'))

  // Valid core font + disallowed legacy .eot & .scss
  fs.writeFileSync(path.join(epubDir, '_assets', 'fonts', 'serif.woff2'), Buffer.from('wOF2mock'))
  fs.writeFileSync(path.join(epubDir, '_assets', 'fonts', 'legacy.eot'), Buffer.from('eot-bloat'))
  fs.writeFileSync(path.join(epubDir, '_assets', 'fonts', 'index.scss'), '$font: serif;')
  fs.writeFileSync(path.join(epubDir, '_assets', 'styles', 'epub.css'), 'body { font-family: serif; }')

  // Single chapter without rel: "contents" -> triggers synthesized fallback nav.xhtml
  fs.writeFileSync(
    path.join(epubDir, 'page-0_intro.xhtml'),
    '<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Intro</title></head><body><h1>Intro</h1></body></html>'
  )

  fs.writeJsonSync(path.join(epubDir, 'manifest.json'), {
    name: 'Minimal Book',
    inLanguage: 'en',
    accessibilityFeature: ['structuralNavigation', 'unknown'],
    accessibilityHazard: ['none', 'unknown'],
    readingOrder: [
      { url: 'page-0_intro.xhtml', name: 'Introduction', encodingFormat: 'application/xhtml+xml' },
      { url: 'missing-chapter.xhtml', name: 'Missing', encodingFormat: 'application/xhtml+xml' },
    ],
    resources: [
      { url: '_assets/styles/epub.css', encodingFormat: 'text/css' },
      { url: '_assets/images/does-not-exist.jpg', encodingFormat: 'image/jpeg' },
    ],
  })

  const outFile = path.join(tmpDir, 'out.epub')
  await packageEpubFromManifest(epubDir, outFile)

  const entries = unzipSync(new Uint8Array(fs.readFileSync(outFile)))
  const names = Object.keys(entries)

  t.true(names.includes('ops/_assets/fonts/serif.woff2'))
  t.false(names.some((n) => n.endsWith('.eot')))
  t.false(names.some((n) => n.endsWith('.scss')))
  t.true(names.includes('ops/nav.xhtml'))

  const opf = strFromU8(entries['ops/package.opf'])
  t.true(opf.includes('properties="nav"'))
  t.false(opf.includes('missing-chapter.xhtml'))
  t.false(opf.includes('does-not-exist.jpg'))
  t.false(opf.includes('>unknown<'))
  t.true(opf.includes('structuralNavigation'))
})

test('applyModernCssTheme wraps styles in @layer quire-base and deletes nested legacy .scss partials', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8b-modern-'))
  t.teardown(() => fs.removeSync(tmpDir))

  const assetsDir = path.join(tmpDir, 'content', '_assets')
  fs.ensureDirSync(path.join(assetsDir, 'styles', 'components'))
  fs.ensureDirSync(path.join(assetsDir, 'fonts'))
  fs.ensureDirSync(path.join(assetsDir, 'javascript', 'application'))

  fs.writeFileSync(path.join(assetsDir, 'styles', 'application.scss'), '@import "components/hero";')
  fs.writeFileSync(path.join(assetsDir, 'styles', 'components', '_hero.scss'), '.hero {}')
  fs.writeFileSync(path.join(assetsDir, 'styles', 'legacy.sass'), '.old\n  color: red')
  fs.writeFileSync(path.join(assetsDir, 'fonts', 'index.scss'), '@font-face {}')
  fs.writeFileSync(
    path.join(assetsDir, 'javascript', 'application', 'index.js'),
    "import '../../fonts/index.scss'\nimport '../../styles/application.scss'\nimport '../../styles/screen.scss'\nimport '../../styles/custom.css'\nimport '../custom.js'\n"
  )

  applyModernCssTheme(tmpDir)

  t.true(MODERN_CSS.includes('@layer quire-base'))
  t.true(MODERN_CSS.includes('--quire-print-base-font-size'))
  t.true(MODERN_CSS.includes('.quire-contents-list.grid'))
  t.true(MODERN_CSS.includes('.side-by-side'))
  t.true(MODERN_CSS.includes('@page frontmatter'))

  t.false(fs.existsSync(path.join(assetsDir, 'styles', 'application.scss')))
  t.false(fs.existsSync(path.join(assetsDir, 'styles', 'components', '_hero.scss')))
  t.false(fs.existsSync(path.join(assetsDir, 'styles', 'legacy.sass')))
  t.false(fs.existsSync(path.join(assetsDir, 'fonts', 'index.scss')))
  t.true(fs.existsSync(path.join(assetsDir, 'styles', 'modern.css')))

  const appJs = fs.readFileSync(path.join(assetsDir, 'javascript', 'application', 'index.js'), 'utf8')
  t.true(appJs.includes("import '../../styles/modern.css'"))
  t.true(appJs.includes("import '../custom.js'"))
  t.false(appJs.includes('.scss'))
})

test('devcontainer and VS Code settings wire yaml.schemas for Quire data files', (t) => {
  const devcontainer = JSON.parse(buildDevcontainerConfig('Test Book'))
  const vscodeSettings = JSON.parse(buildVscodeSettings())

  const devSchemas = devcontainer.customizations.vscode.settings['yaml.schemas']
  const vsSchemas = vscodeSettings['yaml.schemas']

  t.truthy(devSchemas)
  t.truthy(vsSchemas)
  const devTargets = Object.values(devSchemas).flat()
  const vsTargets = Object.values(vsSchemas).flat()

  for (const expected of ['content/_data/theme.yaml', 'content/_data/outline.yaml', 'content/_data/publication.yaml', 'content/_data/figures.yaml']) {
    t.true(devTargets.includes(expected), `devcontainer missing ${expected}`)
    t.true(vsTargets.includes(expected), `vscode settings missing ${expected}`)
  }
})

test('resolveProjectPaths keeps ELEVENTY_DATA pointed at .quire-engine/content/_computed even when local content/_computed exists', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8c-paths-'))
  t.teardown(() => fs.removeSync(tmpDir))

  fs.ensureDirSync(path.join(tmpDir, '.quire-engine', 'content', '_computed'))
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', '.eleventy.js'), 'export default () => {}')
  fs.ensureDirSync(path.join(tmpDir, 'content', '_computed'))
  fs.writeFileSync(path.join(tmpDir, 'content', '_computed', 'extra.js'), 'export default { hello: "world" }')

  const resolved = resolveProjectPaths(tmpDir)
  t.true(resolved.isDecoupled)
  t.is(resolved.data, path.join('..', '.quire-engine', 'content', '_computed'))
})

test('ejectProject supports --dry-run, preserves project-root overrides by default, and promotes engine files cleanly', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8c-eject-'))
  t.teardown(() => fs.removeSync(tmpDir))

  // Build decoupled project fixture with a project-root layout override
  fs.ensureDirSync(path.join(tmpDir, '.quire-engine', '_layouts'))
  fs.ensureDirSync(path.join(tmpDir, '.quire-engine', '_plugins'))
  fs.ensureDirSync(path.join(tmpDir, '.quire-engine', 'content', '_computed'))
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', '.eleventy.js'), 'export default () => {}')
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', '_layouts', 'essay.liquid'), 'ENGINE ESSAY')
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', '_layouts', 'cover.liquid'), 'ENGINE COVER')
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', '_plugins', 'index.js'), 'export default () => {}')
  fs.writeFileSync(path.join(tmpDir, '.quire-engine', 'content', '_computed', 'eleventyComputed.js'), 'export default {}')
  fs.writeJsonSync(path.join(tmpDir, '.quire'), { 'quire-11ty': '1.0.1-rc.1', cli: '1.0.0-rc.34' })

  fs.ensureDirSync(path.join(tmpDir, '_layouts'))
  fs.writeFileSync(path.join(tmpDir, '_layouts', 'essay.liquid'), 'CUSTOM ESSAY OVERRIDE')
  fs.ensureDirSync(path.join(tmpDir, 'content'))
  fs.writeFileSync(path.join(tmpDir, 'content', 'index.md'), '# Home')

  // Dry-run must not modify disk
  const dry = ejectProject(tmpDir, { dryRun: true })
  t.false(dry.alreadyEjected)
  t.true(dry.preservedOverrides.includes('_layouts/essay.liquid'))
  t.true(fs.existsSync(path.join(tmpDir, '.quire-engine', '.eleventy.js')))
  t.false(fs.existsSync(path.join(tmpDir, '.eleventy.js')))

  // Live eject promotes engine, preserves custom override, removes .quire-engine/
  const live = ejectProject(tmpDir)
  t.false(live.alreadyEjected)
  t.false(fs.existsSync(path.join(tmpDir, '.quire-engine')))
  t.true(fs.existsSync(path.join(tmpDir, '.eleventy.js')))
  t.true(fs.existsSync(path.join(tmpDir, '_layouts', 'cover.liquid')))
  t.true(fs.existsSync(path.join(tmpDir, 'content', '_computed', 'eleventyComputed.js')))
  t.is(fs.readFileSync(path.join(tmpDir, '_layouts', 'essay.liquid'), 'utf8'), 'CUSTOM ESSAY OVERRIDE')
  t.is(fs.readFileSync(path.join(tmpDir, 'content', 'index.md'), 'utf8'), '# Home')

  const meta = fs.readJsonSync(path.join(tmpDir, '.quire'))
  t.true(meta.ejected)
  t.true(fs.readFileSync(path.join(tmpDir, '.gitignore'), 'utf8').includes('node_modules/'))

  // Second eject is a clean no-op
  const second = ejectProject(tmpDir)
  t.true(second.alreadyEjected)
})

test('Command abstract guard, alias property, and main.js registerOption choices validation work', (t) => {
  t.throws(() => new Command({ name: 'bad' }), { message: /abstract/i })

  class SampleCommand extends Command {
    static definition = { name: 'sample', alias: 'smp', description: 'Sample' }
    constructor() {
      super(SampleCommand.definition)
    }
  }
  const sample = new SampleCommand()
  t.is(sample.alias, 'smp')
  t.deepEqual(sample.definition(), SampleCommand.definition)

  const originalTuple = ['--lib <module>', 'pdf module', 'pagedjs', { choices: ['pagedjs', 'prince'], default: 'pagedjs' }]
  const cmd = new CommanderCommand('pdf').exitOverride().configureOutput({ writeErr: () => {} })
  registerOption(cmd, originalTuple)

  // Original tuple must not be mutated
  t.is(originalTuple[0], '--lib <module>')

  cmd.parse(['node', 'pdf', '--lib', 'prince'])
  t.is(cmd.opts().lib, 'prince')

  const cmdBad = new CommanderCommand('pdf').exitOverride().configureOutput({ writeErr: () => {} })
  registerOption(cmdBad, originalTuple)
  t.throws(() => cmdBad.parse(['node', 'pdf', '--lib', 'invalid']), { message: /Allowed choices are pagedjs, prince/i })
})
