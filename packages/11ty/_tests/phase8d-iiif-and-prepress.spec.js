import test from 'ava'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import { validateUserConfig } from '../_plugins/globalData/validator.js'
import epubTransform from '../_plugins/transforms/outputs/epub/transform.js'
import pdfTransform from '../_plugins/transforms/outputs/pdf/transform.js'
import Tiler from '../_plugins/figures/image/tiler.js'

test('validateUserConfig honors QUIRE_PUBLICATION_URL and QUIRE_PATH_PREFIX env overrides', (t) => {
  const prevUrl = process.env.QUIRE_PUBLICATION_URL
  const prevPrefix = process.env.QUIRE_PATH_PREFIX
  t.teardown(() => {
    if (prevUrl === undefined) delete process.env.QUIRE_PUBLICATION_URL
    else process.env.QUIRE_PUBLICATION_URL = prevUrl
    if (prevPrefix === undefined) delete process.env.QUIRE_PATH_PREFIX
    else process.env.QUIRE_PATH_PREFIX = prevPrefix
  })

  process.env.QUIRE_PUBLICATION_URL = 'https://ndeines.github.io/my-exhibition'
  delete process.env.QUIRE_PATH_PREFIX
  const pub = validateUserConfig('publication', { url: 'http://localhost:8080' })
  t.is(pub.url, 'https://ndeines.github.io/my-exhibition/')
  t.is(pub.pathname, '/my-exhibition/')

  process.env.QUIRE_PATH_PREFIX = '/gallery/book-2'
  const pub2 = validateUserConfig('publication', { url: 'http://localhost:8080' })
  t.is(pub2.pathname, '/gallery/book-2/')
  t.is(pub2.url, 'https://ndeines.github.io/gallery/book-2/')
})

test('epub transform omits dead SVG symbol sprites for web-only SVGs and flattens block divs inside TOC links', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8d-epub-'))
  t.teardown(() => fs.removeSync(tmpDir))

  const mockEleventyConfig = {
    getFilter: (name) => {
      if (name === 'pageTitle') return ({ title }) => title || ''
      if (name === 'removeHTML') return (s) => String(s).replace(/<[^>]+>/g, '')
      if (name === 'slugify') return (s) => String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()
      if (name === 'slugifyIds') return (dom) => dom
      return (v) => v
    },
    globalData: {
      config: { epub: { outputDir: tmpDir } },
      epub: { assets: [], readingOrder: [] },
      publication: { language: 'en', pathname: '/' }
    }
  }

  const outputPath = path.join(tmpDir, 'contents', 'index.html')
  const collections = {
    epub: [
      {
        data: { title: 'Contents', layout: 'table-of-contents' },
        inputPath: './content/contents.md',
        outputPath,
        url: '/contents/'
      }
    ]
  }

  const html = `<!doctype html>
<html>
  <body>
    <svg style="display:none"><symbol id="cc"><path d="M0 0h10v10z"/></symbol></svg>
    <main data-output-path="/contents/index.html" data-page-id="page-contents">
      <div data-outputs-exclude="epub"><svg><use xlink:href="#cc"></use></svg></div>
      <nav class="table-of-contents">
        <ol><li><a href="/essay/"><div class="card"><div class="card-content">Essay</div></div></a></li></ol>
      </nav>
    </main>
  </body>
</html>`

  const context = { inputPath: './content/contents.md', outputPath, url: '/contents/' }
  epubTransform.call(context, mockEleventyConfig, collections, html, false)

  const written = fs.readFileSync(path.join(tmpDir, 'page-0_contents.xhtml'), 'utf8')
  t.false(written.includes('<symbol id="cc"'), 'web-only excluded SVG must not pull dead symbol sprites into EPUB')
  t.false(written.includes('<div class="card"'), 'block <div> inside <nav epub:type="toc"> <a> must be normalized to phrasing <span>')
  t.true(written.includes('<span class="card"'))
})

test('pdf transform strips web scripts and replaces span-wrapped cite-current-date on split covers', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8d-pdf-'))
  t.teardown(() => fs.removeSync(tmpDir))

  let capturedCovers = null
  const mockEleventyConfig = {
    directoryAssignments: {
      input: path.join(tmpDir, 'content'),
      output: path.join(tmpDir, '_site')
    },
    javascript: {
      shortcodes: {
        renderFile: async (tpl, data) => {
          if (tpl.includes('pdf-cover-page')) {
            capturedCovers = data.covers
            return data.covers.map((c) => c.citations.mla).join('\n')
          }
          return (data.pages || []).map((p) => p.sectionElement || '').join('\n')
        }
      }
    },
    getFilter: (name) => {
      if (name === 'pageTitle') return ({ title }) => title || ''
      if (name === 'removeHTML') return (s) => String(s)
      if (name === 'slugify') return (s) => String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()
      if (name === 'slugifyIds') return (dom) => dom
      if (name === 'citation') return () => 'Chicago citation.'
      if (name === 'citePage') return () => ({ title: 'Essay' })
      if (name === 'formatCitation') return () => 'Author. "Essay." Accessed <span class="cite-current-date">DD Mon. YYYY</span>.'
      return (v) => v
    },
    globalData: {
      config: { pdf: { outputDir: '_site', filename: 'publication', pagePDF: { output: true, coverPage: true } } },
      publication: { title: 'Test Book', language: 'en', pathname: '/', url: 'https://example.org/', pub_date: '2026' }
    }
  }

  const outputPath = path.join(tmpDir, '_site', 'essay', 'index.html')
  const collections = {
    pdf: [
      {
        data: {
          title: 'Essay',
          layout: 'essay',
          page_pdf_output: true,
          pageData: { url: '/essay/' },
          page: { inputPath: './content/essay.md' }
        },
        inputPath: './content/essay.md',
        outputPath,
        url: '/essay/'
      }
    ]
  }

  const html = `<!doctype html>
<html>
  <body>
    <main data-output-path="/essay/index.html" data-page-id="page-essay">
      <section class="quire-page"><script>window.boom()</script><p>Body</p></section>
    </main>
  </body>
</html>`

  const context = { inputPath: './content/essay.md', outputPath, url: '/essay/' }
  await pdfTransform.call(context, mockEleventyConfig, collections, html)

  const pdfHtml = fs.readFileSync(path.join(tmpDir, '_site', 'pdf.html'), 'utf8')
  t.false(pdfHtml.includes('<script>'), 'web-only inline scripts must be stripped from pdf.html')
  t.truthy(capturedCovers)
  t.false(capturedCovers[0].citations.mla.includes('DD Mon. YYYY'), 'span-wrapped placeholder date must be replaced')
})

test('IIIF Tiler accepts uppercase .JPG extension case-insensitively', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8d-tiler-'))
  t.teardown(() => fs.removeSync(tmpDir))

  const tiler = new Tiler({
    baseURI: 'http://localhost:8080/',
    debugLog: false,
    dirs: { outputRoot: tmpDir },
    formats: [{ input: ['.jpg', '.jpeg'], output: '.jpg' }],
    tilesDirName: 'tiles',
    tileSize: 256
  })

  // Pre-create info.json so tile() short-circuits right after extension validation
  const infoDir = path.join(tmpDir, 'iiif', 'PLATE1', 'tiles')
  fs.ensureDirSync(infoDir)
  fs.writeFileSync(path.join(infoDir, 'info.json'), '{}')

  await t.notThrowsAsync(() => tiler.tile(path.join(tmpDir, 'PLATE1.JPG'), 'iiif', {}))
})
