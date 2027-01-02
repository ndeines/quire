import { createRequire } from 'node:module'
import { createStaticServer } from '#lib/http/static.js'
import { detectPdfBrowser } from './browser-detect.js'
import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'
import path from 'node:path'
import puppeteer from 'puppeteer-core'
import { splitPdf } from './split.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)

const PAGED_PLUGIN_PATH = path.join(__dirname, 'pagedPlugin.js')

/**
 * Resolve the installed `pagedjs` browser polyfill bundle path.
 *
 * @return {String}
 */
export function resolvePagedPolyfillPath() {
  const entry = require.resolve('pagedjs')
  const candidate = path.resolve(path.dirname(entry), '..', 'dist', 'paged.polyfill.js')
  if (fs.existsSync(candidate)) {
    return candidate
  }
  throw new Error(`Could not locate paged.polyfill.js relative to ${entry}`)
}

/**
 * Render an HTML file through Paged.js inside a headless Chrome/Chromium page
 * served via an ephemeral loopback HTTP server (avoiding `file://` CORS issues),
 * returning both the PDF `Buffer` and the extracted `window.pageMap`.
 *
 * @param  {import('puppeteer-core').Browser} browser
 * @param  {String} inputHtmlPath
 * @param  {Object} [options]
 * @return {Promise<{ pdfBuffer: Buffer, pageMap: Object, pageCount: Number }>}
 */
async function renderDocumentWithPagedJs(browser, inputHtmlPath, options = {}) {
  const { debug = false, timeout = 120000 } = options
  const resolvedInput = path.resolve(inputHtmlPath)
  const rootDir = path.dirname(resolvedInput)
  const fileName = path.basename(resolvedInput)
  const polyfillPath = resolvePagedPolyfillPath()

  const server = createStaticServer(rootDir)
  server.keepAliveTimeout = 0
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  const page = await browser.newPage()
  try {
    const { port } = server.address()
    const targetUrl = `http://127.0.0.1:${port}/${encodeURIComponent(fileName)}`

    if (debug) {
      page.on('console', (msg) => {
        console.debug(`[CLI:lib/pdf/pagedjs:browser:${msg.type()}] ${msg.text()}`)
      })
      page.on('pageerror', (err) => {
        console.debug(`[CLI:lib/pdf/pagedjs:pageerror] ${err.message}`)
      })
    }

    await page.setRequestInterception(false)
    await page.goto(targetUrl, { timeout, waitUntil: 'networkidle0' })

    // Disable Paged.js auto-run so we can register Quire's `pageTableMapper` handler first
    await page.evaluate(() => {
      window.PagedConfig = { auto: false } // eslint-disable-line no-undef
    })

    await page.addScriptTag({ path: polyfillPath })
    await page.addScriptTag({ path: PAGED_PLUGIN_PATH })

    console.info('[CLI:lib/pdf/pagedjs] loaded')

    const pageCount = await page.evaluate(async () => {
      const flow = await window.PagedPolyfill.preview() // eslint-disable-line no-undef
      return flow?.total || document.querySelectorAll('.pagedjs_page').length // eslint-disable-line no-undef
    })

    console.info(`[CLI:lib/pdf/pagedjs] rendered ${pageCount} page${pageCount === 1 ? '' : 's'}`)

    // Ensure all fonts and images inside laid-out Paged.js pages are settled before printing
    await page.evaluate(async () => {
      if (document.fonts?.ready) { // eslint-disable-line no-undef
        await document.fonts.ready // eslint-disable-line no-undef
      }
    })

    const pageMap = await page.evaluate(() => window.pageMap ?? {}) // eslint-disable-line no-undef
    const pdfUint8 = await page.pdf({
      outline: true,
      preferCSSPageSize: true,
      printBackground: true
    })

    return {
      pageCount,
      pageMap,
      pdfBuffer: Buffer.from(pdfUint8)
    }
  } finally {
    await page.close().catch(() => {})
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(() => resolve()))
  }
}

/**
 * Modern in-repo Paged.js PDF generator powered by `puppeteer-core` and `pagedjs`.
 * Uses system-installed Chrome / Edge / Chromium (or `PUPPETEER_EXECUTABLE_PATH` /
 * Puppeteer's cache) without requiring legacy `pagedjs-cli` or Puppeteer 20.
 *
 * @param  {String} publicationInput  Path to built `_site/pdf.html`
 * @param  {String} coversInput       Path to built `_site/pdf-covers.html`
 * @param  {String} output            Destination PDF file path
 * @param  {Object} [options]
 */
export default async (publicationInput, coversInput, output, options = {}) => {
  if (!fs.existsSync(publicationInput)) {
    throw new Error(`PDF input file not found at ${publicationInput}. Run "quire build" first.`)
  }

  const detectedBrowser = detectPdfBrowser()
  const executablePath = detectedBrowser?.path

  if (!executablePath) {
    throw new Error(
      'PDF generation requires Google Chrome, Chromium, or Microsoft Edge for Paged.js, which was not found.\n' +
      '  To fix this, install Google Chrome/Edge, set PUPPETEER_EXECUTABLE_PATH, or run:\n' +
      '    npx puppeteer browsers install chrome\n' +
      '  Or use PrinceXML if installed: quire pdf --lib prince'
    )
  }

  console.info(`[CLI:lib/pdf/pagedjs] using ${detectedBrowser.label} (${executablePath})`)

  const { pdfConfig } = options
  const browser = await puppeteer.launch({
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--font-render-hinting=none'
    ],
    executablePath,
    headless: true
  })

  try {
    console.info(`[CLI:lib/pdf/pagedjs] printing ${publicationInput}`)
    const { pageMap, pdfBuffer: file } = await renderDocumentWithPagedJs(browser, publicationInput, options)

    let coversFile
    if (pdfConfig?.pagePDF?.coverPage === true && fs.existsSync(coversInput)) {
      console.info(`[CLI:lib/pdf/pagedjs] printing ${coversInput}`)
      const coversResult = await renderDocumentWithPagedJs(browser, coversInput, options)
      coversFile = coversResult.pdfBuffer

      Object.values(coversResult.pageMap).forEach((cov) => {
        if (cov.id in pageMap) {
          pageMap[cov.id].coverPage = cov.startPage
        }
      })
    }

    if (file && output) {
      console.info('[CLI:lib/pdf/pagedjs] writing file(s)')

      const { dir } = path.parse(output)
      if (!fs.existsSync(dir)) {
        fs.mkdirsSync(dir)
      }

      await fs.promises.writeFile(output, file)

      const files = await splitPdf(file, coversFile, pageMap, options.pdfConfig)

      await Promise.all(
        Object.entries(files).map(([filePath, pagePdf]) =>
          fs.promises.writeFile(filePath, pagePdf)
        )
      )
    }
  } finally {
    await browser.close().catch(() => {})
  }
}
