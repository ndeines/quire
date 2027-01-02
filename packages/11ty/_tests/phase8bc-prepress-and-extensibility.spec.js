import test from 'ava'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import epubTransform from '../_plugins/transforms/outputs/epub/transform.js'
import pdfTransform from '../_plugins/transforms/outputs/pdf/transform.js'
import { buildThemeCss } from '../_includes/components/theme-styles.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

test('epub transform preserves SVG symbol sprites, strips body style/script, and replaces objects-catalog', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8b-epub-tx-'))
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

  const outputPath = path.join(tmpDir, 'catalogue', 'index.html')
  const collections = {
    epub: [
      {
        data: { title: 'Catalogue', layout: 'essay' },
        inputPath: './content/catalogue.md',
        outputPath,
        url: '/catalogue/'
      }
    ]
  }

  const html = `<!doctype html>
<html>
  <body>
    <svg style="display:none"><symbol id="cc"><path d="M0 0h10v10z"/></symbol></svg>
    <main data-output-path="/catalogue/index.html" data-page-id="page-catalogue">
      <style>.should-be-stripped { color: red; }</style>
      <script>console.log('strip me')</script>
      <objects-catalog class="grid"><div>Object 1</div></objects-catalog>
      <svg><use xlink:href="#cc"></use></svg>
    </main>
  </body>
</html>`

  const context = { inputPath: './content/catalogue.md', outputPath, url: '/catalogue/' }
  epubTransform.call(context, mockEleventyConfig, collections, html, false)

  const written = fs.readFileSync(path.join(tmpDir, 'page-0_catalogue.xhtml'), 'utf8')
  t.true(written.includes('<symbol id="cc"'), 'SVG symbol sprite must survive EPUB body transform')
  t.false(written.includes('<style'), '<style> inside EPUB body must be stripped')
  t.false(written.includes('<script'), '<script> inside EPUB body must be stripped')
  t.false(written.includes('<objects-catalog'), 'custom <objects-catalog> must be normalized for XHTML')
  t.true(written.includes('class="objects-catalog grid"'))
})

test('pdf transform preserves fragment/empty/mailto/tel links and avoids double-escaping ampersands in footer titles', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-8b-pdf-tx-'))
  t.teardown(() => fs.removeSync(tmpDir))

  const mockEleventyConfig = {
    directoryAssignments: {
      input: path.join(tmpDir, 'content'),
      output: path.join(tmpDir, '_site')
    },
    javascript: {
      shortcodes: {
        renderFile: async (_tpl, data) => (data.pages || []).map((p) => p.sectionElement || '').join('\n')
      }
    },
    getFilter: (name) => {
      if (name === 'pageTitle') return ({ title }) => title || ''
      if (name === 'removeHTML') return (s) => String(s)
      if (name === 'slugify') return (s) => String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()
      if (name === 'slugifyIds') return (dom) => dom
      if (name === 'citation') return () => ''
      if (name === 'citePage') return () => ''
      if (name === 'formatCitation') return () => ''
      return (v) => v
    },
    globalData: {
      config: { pdf: { outputDir: '_site', filename: 'publication', pagePDF: { output: false } } },
      publication: { title: 'Test Book', language: 'en', pathname: '/', pub_date: '2026' }
    }
  }

  const outputPath = path.join(tmpDir, '_site', 'essay', 'index.html')
  const collections = {
    pdf: [
      {
        data: {
          title: 'Arts &amp; Crafts',
          layout: 'essay',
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
  <head><title>Arts &amp; Crafts</title></head>
  <body>
    <main data-output-path="/essay/index.html" data-page-id="page-essay">
      <section class="quire-page" id="page-essay">
        <a id="empty-link" href="">Empty</a>
        <a id="frag-link" href="#section-1">Local Fragment</a>
        <a id="mail-link" href="mailto:curator@example.org">Email</a>
        <a id="tel-link" href="tel:+15551234">Call</a>
        <a id="ext-link" href="https://example.org/work">External</a>
        <a id="rel-link" href="/catalogue/">Catalogue</a>
      </section>
    </main>
  </body>
</html>`

  const context = { inputPath: './content/essay.md', outputPath, url: '/essay/' }
  await pdfTransform.call(context, mockEleventyConfig, collections, html)

  const pdfHtml = fs.readFileSync(path.join(tmpDir, '_site', 'pdf.html'), 'utf8')
  t.true(pdfHtml.includes('id="empty-link" href=""'))
  t.true(pdfHtml.includes('id="frag-link" href="#section-1"'))
  t.true(pdfHtml.includes('id="mail-link" href="mailto:curator@example.org"'))
  t.true(pdfHtml.includes('id="tel-link" href="tel:+15551234"'))
  t.true(pdfHtml.includes('id="ext-link" href="https://example.org/work"'))
  t.true(pdfHtml.includes('id="rel-link" href="#page-catalogue"'))
  t.false(pdfHtml.includes('&amp;amp;'), 'footer title must not double-escape ampersands')
  t.true(pdfHtml.includes('data-footer-page-title="Arts &amp; Crafts"'))
})

test('buildThemeCss emits --quire-print-base-font-size and object-card.webc uses CSS custom properties', (t) => {
  const css = buildThemeCss({
    print: { base_font_size: '9.5pt' }
  }, { forPrint: true })
  t.true(css.includes('--quire-print-base-font-size: 9.5pt;'))
  t.true(css.includes('html, body { font-size: 9.5pt; }'))

  const cardPath = path.resolve(__dirname, '../_includes/components/object-filters/object-card/object-card.webc')
  const cardSource = fs.readFileSync(cardPath, 'utf8')
  t.true(cardSource.includes('var(--quire-background-color'))
  t.true(cardSource.includes('var(--quire-accent-color'))
  t.true(cardSource.includes('var(--quire-text-color'))

  const pdfLayout = fs.readFileSync(path.resolve(__dirname, '../_layouts/pdf.liquid'), 'utf8')
  const pdfCoverLayout = fs.readFileSync(path.resolve(__dirname, '../_layouts/pdf-cover-page.liquid'), 'utf8')
  t.true(pdfLayout.includes('<meta charset="utf-8" />'))
  t.true(pdfCoverLayout.includes('<meta charset="utf-8" />'))
})
