import Ajv from 'ajv'
import addFormats from 'ajv-formats'
import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import { DEFAULT_PDF_CONFIG, loadProjectConfig } from '../src/lib/quire/project-info.js'
import { ENGINE_DIR_NAME } from '../src/lib/11ty/paths.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CLI_DIR = path.resolve(__dirname, '..')
const ELEVENTY_DIR = path.resolve(CLI_DIR, '..', '11ty')

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

test('E1 parity: 11ty DEFAULT_CONFIG validates cleanly against CLI config.schema.json with full key coverage', async (t) => {
  const { DEFAULT_CONFIG } = await import(path.join(ELEVENTY_DIR, '_plugins', 'globalData', 'defaults.js'))
  const cliConfigSchema = readJson(path.join(CLI_DIR, 'schemas', 'config.schema.json'))

  const ajv = new Ajv({ allErrors: true })
  addFormats(ajv)
  const validate = ajv.compile(cliConfigSchema)

  const valid = validate(DEFAULT_CONFIG)
  t.true(valid, `DEFAULT_CONFIG failed CLI config.schema.json: ${JSON.stringify(validate.errors)}`)

  for (const key of Object.keys(DEFAULT_CONFIG)) {
    t.truthy(
      cliConfigSchema.properties[key],
      `CLI config.schema.json is missing top-level property "${key}" from 11ty DEFAULT_CONFIG`
    )
  }
})

test('E1 parity: CLI DEFAULT_PDF_CONFIG strictly matches 11ty DEFAULT_CONFIG.pdf', async (t) => {
  const { DEFAULT_CONFIG } = await import(path.join(ELEVENTY_DIR, '_plugins', 'globalData', 'defaults.js'))
  t.deepEqual(DEFAULT_PDF_CONFIG, DEFAULT_CONFIG.pdf)
})

test('E1 parity: CLI config.schema.json pdf properties match 11ty _plugins/schemas/config.json', (t) => {
  const cliPdf = readJson(path.join(CLI_DIR, 'schemas', 'config.schema.json')).properties.pdf
  const eleventyPdf = readJson(path.join(ELEVENTY_DIR, '_plugins', 'schemas', 'config.json')).properties.pdf

  t.deepEqual(
    Object.keys(cliPdf.properties).sort(),
    Object.keys(eleventyPdf.properties).sort(),
    'Top-level pdf properties diverged between CLI and 11ty schemas'
  )
  t.deepEqual(
    Object.keys(cliPdf.properties.pagePDF.properties).sort(),
    Object.keys(eleventyPdf.properties.pagePDF.properties).sort(),
    'pagePDF properties diverged between CLI and 11ty schemas'
  )
  t.deepEqual(
    Object.keys(cliPdf.properties.publicationPDF.properties).sort(),
    Object.keys(eleventyPdf.properties.publicationPDF.properties).sort(),
    'publicationPDF properties diverged between CLI and 11ty schemas'
  )
  t.deepEqual(
    Object.keys(cliPdf.properties.pagePDF.properties.accessLinks.items.properties).sort(),
    Object.keys(eleventyPdf.properties.pagePDF.properties.accessLinks.items.properties).sort(),
    'pagePDF.accessLinks item properties diverged between CLI and 11ty schemas'
  )
})

test('E1 parity: config.schema.json bylineFormat enum matches every format handled by 11ty contributors shortcode', (t) => {
  const cliConfigSchema = readJson(path.join(CLI_DIR, 'schemas', 'config.schema.json'))
  const schemaEnum = cliConfigSchema.properties.bylineFormat.oneOf.find((item) => item.enum && item.type === 'string').enum

  const contributorsSrc = fs.readFileSync(
    path.join(ELEVENTY_DIR, '_plugins', 'shortcodes', 'contributors.js'),
    'utf8'
  )
  const switchCases = [...contributorsSrc.matchAll(/case '([a-z-]+)':/g)].map((m) => m[1])
  t.true(switchCases.length >= 6, 'Expected at least 6 contributor format cases in 11ty contributors.js')

  t.deepEqual([...schemaEnum].sort(), [...new Set(switchCases)].sort())
})

test('E1 parity: theme.schema.json sections and properties stay aligned with 11ty theme-styles.js', (t) => {
  const themeSchema = readJson(path.join(CLI_DIR, 'schemas', 'theme.schema.json'))
  const themeStylesSrc = fs.readFileSync(
    path.join(ELEVENTY_DIR, '_includes', 'components', 'theme-styles.js'),
    'utf8'
  )

  for (const section of ['colors', 'typography', 'layout', 'print']) {
    t.truthy(themeSchema.properties[section], `theme.schema.json missing section "${section}"`)
    t.true(themeStylesSrc.includes(section), `11ty theme-styles.js does not reference section "${section}"`)
  }
  t.truthy(themeSchema.properties.typography.properties.local_fonts)
  t.true(themeStylesSrc.includes('local_fonts'))
})

test('E1 parity: ENGINE_DIR_NAME matches between CLI paths.js and 11ty .eleventy.js', (t) => {
  const eleventyConfigSrc = fs.readFileSync(path.join(ELEVENTY_DIR, '.eleventy.js'), 'utf8')
  t.is(ENGINE_DIR_NAME, '.quire-engine')
  t.true(eleventyConfigSrc.includes(ENGINE_DIR_NAME))
})

test('E1 decoupling: commands/pdf.js does not dynamically import 11ty validator internals', (t) => {
  const pdfCmdSrc = fs.readFileSync(path.join(CLI_DIR, 'src', 'commands', 'pdf.js'), 'utf8')
  t.false(pdfCmdSrc.includes('_plugins'))
  t.false(pdfCmdSrc.includes('validator.js'))
  t.true(pdfCmdSrc.includes('loadProjectConfig'))
})

test('E1 loadProjectConfig: handles missing config, merges baseline PDF defaults, and rejects invalid config', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-e1-cfg-'))
  t.teardown(() => fs.removeSync(tmpDir))

  // Missing config.yaml returns undefined
  t.is(loadProjectConfig(tmpDir), undefined)

  // Minimal legacy config.yaml gets canonical PDF defaults merged without overwriting user values
  const dataDir = path.join(tmpDir, 'content', '_data')
  fs.ensureDirSync(dataDir)
  fs.writeFileSync(
    path.join(dataDir, 'config.yaml'),
    'menuType: brief\npdf:\n  filename: custom-catalogue\n  pagePDF:\n    output: true\n'
  )

  const loaded = loadProjectConfig(tmpDir)
  t.is(loaded.menuType, 'brief')
  t.is(loaded.pdf.filename, 'custom-catalogue')
  t.is(loaded.pdf.outputDir, '/_assets/downloads')
  t.is(loaded.pdf.pagePDF.output, true)
  t.is(loaded.pdf.pagePDF.coverPage, true)
  t.is(loaded.pdf.publicationPDF.output, true)

  // Invalid pdf field type throws clear validation error
  fs.writeFileSync(path.join(dataDir, 'config.yaml'), 'pdf:\n  filename: 12345\n')
  t.throws(() => loadProjectConfig(tmpDir), { message: /Invalid configuration/i })
})
