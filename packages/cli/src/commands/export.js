import { cli, paths, projectRoot } from '#lib/11ty/index.js'
import Command from '#src/Command.js'
import boxen from 'boxen'
import chalk from 'chalk'
import { clean } from '#helpers/clean.js'
import fs from 'fs-extra'
import libEpub from '#lib/epub/index.js'
import libPdf from '#lib/pdf/index.js'
import path from 'node:path'
import testcwd from '#helpers/test-cwd.js'
import { validateContentPages } from '#src/validators/utils.js'
import yaml from 'js-yaml'
import yamlValidation from '#src/validators/validate-yaml.js'

const VALID_FORMATS = ['web', 'epub', 'pdf']

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

/**
 * Quire CLI `export` Command
 *
 * One-command multi-format publication export:
 *   validate -> build (web) -> epub -> pdf
 * Keeps generated PDF and EPUB inside `_site/_assets/downloads/` without circular rebuilds.
 *
 * @class      ExportCommand
 * @extends    {Command}
 */
export default class ExportCommand extends Command {
  static definition = {
    name: 'export',
    description: 'Validate and export your publication to Web, EPUB, and PDF in one step',
    summary: 'export all publication formats',
    version: '1.0.0',
    args: [],
    options: [
      [ '-f', '--formats <list>', 'comma-separated formats to generate (web,epub,pdf)', 'web,epub,pdf' ],
      [ '--pdf-lib <module>', 'PDF renderer to use (pagedjs or prince)', 'pagedjs' ],
      [ '--epub-lib <module>', 'EPUB generator to use (epubjs or pandoc)', 'epubjs' ],
      [ '--skip-validate', 'skip pre-flight YAML & frontmatter validation', false ],
      [ '--debug', 'run export with debug output' ],
    ],
  }

  constructor() {
    super(ExportCommand.definition)
  }

  async action(options) {
    if (options.debug) {
      console.debug('[CLI] Command \'%s\' called with options %o', this.name(), options)
    }

    const requestedFormats = String(options.formats || 'web,epub,pdf')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)

    const invalid = requestedFormats.filter((fmt) => !VALID_FORMATS.includes(fmt))
    if (invalid.length) {
      console.error(
        chalk.red(`Unknown format(s): ${invalid.join(', ')}. Valid formats are: ${VALID_FORMATS.join(', ')}.`)
      )
      process.exitCode = 1
      return
    }

    // Step 1: Pre-flight validation
    if (!options.skipValidate) {
      console.info(chalk.bold('Step 1: Validating YAML files and page frontmatter...'))
      const dataPath = path.join(projectRoot, 'content', '_data')
      const files = fs.existsSync(dataPath)
        ? fs.readdirSync(dataPath)
          .filter((file) => file.endsWith('.yaml') || file.endsWith('.yml'))
          .map((file) => path.join(dataPath, file))
        : []

      const parsedData = {}
      const errors = []
      for (const file of files) {
        try {
          const doc = yamlValidation(file, projectRoot)
          parsedData[path.basename(file, path.extname(file))] = doc
        } catch (error) {
          errors.push(error.reason || error.message)
        }
      }
      for (const err of validateContentPages(projectRoot, parsedData)) {
        errors.push(err.reason || err.message)
      }

      if (errors.length > 0) {
        errors.forEach((msg) => console.error(chalk.red(msg)))
        console.error(chalk.red(`\nExport stopped: fix ${errors.length} validation error${errors.length === 1 ? '' : 's'} above (or pass --skip-validate).`))
        process.exitCode = 1
        return
      }
      console.info(chalk.green('✔ Validation passed\n'))
    }

    // Step 2: Build static web site (+ PDF/EPUB inputs)
    console.info(chalk.bold('Step 2: Building publication site...'))
    clean(projectRoot, paths, options)
    await cli.build(options)

    const results = [
      {
        detail: `${paths.output}/`,
        label: 'Web site',
        ok: fs.existsSync(path.join(projectRoot, paths.output))
      }
    ]

    let hasFailure = !results[0].ok

    // Step 3: EPUB
    if (requestedFormats.includes('epub')) {
      console.info(chalk.bold('\nStep 3: Generating EPUB...'))
      const epubInput = path.join(projectRoot, paths.epub)
      const siteEpub = path.join(projectRoot, paths.output, '_assets', 'downloads', 'publication.epub')
      const legacyEpub = path.join(projectRoot, `${options.epubLib || 'epubjs'}.epub`)
      try {
        const epubGenerator = await libEpub(options.epubLib || 'epubjs', { debug: options.debug })
        await epubGenerator(epubInput, siteEpub)
        if (!fs.existsSync(siteEpub)) {
          throw new Error(`Expected EPUB file was not created at ${siteEpub}.`)
        }
        fs.copyFileSync(siteEpub, legacyEpub)
        const size = formatSize(fs.statSync(siteEpub).size)
        results.push({
          detail: `${path.relative(projectRoot, siteEpub)} (${size})`,
          label: 'EPUB',
          ok: true
        })
      } catch (error) {
        hasFailure = true
        results.push({
          detail: error.message || String(error),
          label: 'EPUB',
          ok: false
        })
      }
    }

    // Step 4: PDF
    if (requestedFormats.includes('pdf')) {
      console.info(chalk.bold('\nStep 4: Generating PDF...'))
      const publicationInput = path.join(projectRoot, paths.output, 'pdf.html')
      const coversInput = path.join(projectRoot, paths.output, 'pdf-covers.html')
      const configPath = path.join(projectRoot, 'content', '_data', 'config.yaml')
      const quireConfig = fs.existsSync(configPath)
        ? yaml.load(fs.readFileSync(configPath, 'utf8'))
        : {}
      const pdfOutput = quireConfig?.pdf !== undefined
        ? path.join(projectRoot, paths.output, quireConfig.pdf.outputDir, `${quireConfig.pdf.filename}.pdf`)
        : path.join(projectRoot, `${options.pdfLib || 'pagedjs'}.pdf`)

      try {
        const pdfGenerator = await libPdf(options.pdfLib || 'pagedjs', {
          debug: options.debug,
          pdfConfig: quireConfig?.pdf
        })
        await pdfGenerator(publicationInput, coversInput, pdfOutput)
        if (!fs.existsSync(pdfOutput)) {
          throw new Error(`Expected PDF file was not created at ${pdfOutput}.`)
        }
        const size = formatSize(fs.statSync(pdfOutput).size)
        results.push({
          detail: `${path.relative(projectRoot, pdfOutput)} (${size})`,
          label: 'PDF',
          ok: true
        })
      } catch (error) {
        hasFailure = true
        results.push({
          detail: error.message || String(error),
          label: 'PDF',
          ok: false
        })
      }
    }

    // Print clear export summary card
    const summaryLines = [
      hasFailure
        ? chalk.yellow.bold('Export finished with errors')
        : chalk.green.bold('Publication export complete!'),
      ''
    ]

    for (const item of results) {
      const icon = item.ok ? chalk.green('✔') : chalk.red('✖')
      summaryLines.push(`${icon} ${chalk.bold(item.label)}: ${item.detail}`)
    }

    if (!requestedFormats.includes('pdf')) {
      const pdfFile = path.join(projectRoot, paths.output, '_assets', 'downloads', 'publication.pdf')
      if (!fs.existsSync(pdfFile)) {
        summaryLines.push('')
        summaryLines.push(
          chalk.dim('Note: PDF was skipped. Run "quire pdf" later (or remove the PDF link in publication.yaml) to avoid a dead PDF download link.')
        )
      }
    }

    console.info(boxen(summaryLines.join('\n'), {
      borderColor: hasFailure ? 'yellow' : 'green',
      borderStyle: 'round',
      margin: 1,
      padding: 1
    }))

    if (hasFailure) {
      process.exitCode = 1
    }
  }

  preAction(command) {
    testcwd(command)
  }
}
