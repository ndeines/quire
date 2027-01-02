import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import { unzipSync, strFromU8 } from 'fflate'
import {
  buildContainerXml,
  buildPackageOpf,
  packageEpubFromManifest,
  resolveMediaType
} from '../src/lib/epub/packager.js'
import { resolvePagedPolyfillPath } from '../src/lib/pdf/paged.js'
import { detectPdfBrowser, findPuppeteerCachedChromeExecutable } from '../src/lib/pdf/browser-detect.js'

function makeTempDir(prefix = 'quire-e3-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

test('resolvePagedPolyfillPath locates the installed pagedjs browser polyfill bundle', (t) => {
  const polyfillPath = resolvePagedPolyfillPath()
  t.true(fs.existsSync(polyfillPath))
  t.true(polyfillPath.endsWith(path.join('dist', 'paged.polyfill.js')))
})

test('findPuppeteerCachedChromeExecutable resolves cached binaries per OS and detectPdfBrowser falls through on empty cache', (t) => {
  const cacheDir = '/mock/puppeteer-cache'
  const expectedLinux = path.join(cacheDir, 'chrome', 'linux-131.0.0', 'chrome-linux64', 'chrome')
  const linuxBin = findPuppeteerCachedChromeExecutable({
    env: { PUPPETEER_CACHE_DIR: cacheDir },
    exists: (p) => p === path.join(cacheDir, 'chrome') || p === expectedLinux,
    platform: 'linux',
    readdir: () => ['linux-130.0.0', 'linux-131.0.0']
  })
  t.is(linuxBin, expectedLinux)

  const expectedMac = path.join(
    cacheDir,
    'chrome',
    'mac_arm-131.0.0',
    'chrome-mac-arm64',
    'Google Chrome for Testing.app',
    'Contents',
    'MacOS',
    'Google Chrome for Testing'
  )
  const macBin = findPuppeteerCachedChromeExecutable({
    env: { PUPPETEER_CACHE_DIR: cacheDir },
    exists: (p) => p === path.join(cacheDir, 'chrome') || p === expectedMac,
    platform: 'darwin',
    readdir: () => ['mac_arm-131.0.0']
  })
  t.is(macBin, expectedMac)

  // If the cache directory exists with an entry but no valid binary, fall through to system Chrome
  const fallback = detectPdfBrowser({
    env: { PUPPETEER_CACHE_DIR: cacheDir },
    exists: (p) => p === path.join(cacheDir, 'chrome') || p === '/usr/bin/google-chrome',
    platform: 'linux',
    readdir: () => ['broken-version-dir']
  })
  t.is(fallback.source, 'system')
  t.is(fallback.path, '/usr/bin/google-chrome')
})

test('resolveMediaType respects explicit encodingFormat and infers common EPUB media types', (t) => {
  t.is(resolveMediaType('page.xhtml', 'application/xhtml+xml'), 'application/xhtml+xml')
  t.is(resolveMediaType('styles/epub.css'), 'text/css')
  t.is(resolveMediaType('fonts/inter.woff2'), 'font/woff2')
  t.is(resolveMediaType('images/cover.jpg'), 'image/jpeg')
  t.is(resolveMediaType('images/icon.svg'), 'image/svg+xml')
  t.is(resolveMediaType('unknown.bin'), 'application/octet-stream')
})

test('buildContainerXml outputs valid EPUB3 OCF container pointing to ops/package.opf', (t) => {
  const xml = buildContainerXml()
  t.true(xml.includes('xmlns="urn:oasis:names:tc:opendocument:xmlns:container"'))
  t.true(xml.includes('full-path="ops/package.opf"'))
  t.true(xml.includes('media-type="application/oebps-package+xml"'))
})

test('buildPackageOpf produces EPUB 3.0 OPF XML with escaped metadata, roles, accessibility tags, nav, and cover-image', (t) => {
  const manifest = {
    id: 'urn:isbn:978-0-00-000000-0',
    title: 'Arts & Crafts: <Modern> "Design"',
    languages: ['en-US'],
    dateModified: '2027-01-01T12:00:00Z',
    rights: '© 2027 Museum Press',
    description: 'An illustrated catalogue & essay.',
    publisher: ['Museum Press'],
    creators: [
      { name: 'Jane O\'Connor', role: 'aut', 'file-as': 'O\'Connor, Jane' }
    ],
    contributors: [
      { name: 'Alex Rivera', role: 'edt' }
    ],
    accessMode: ['textual', 'visual'],
    accessibilityFeature: ['structuralNavigation'],
    accessibilityHazard: 'none',
    readingOrder: [
      { url: 'cover.xhtml', encodingFormat: 'application/xhtml+xml' },
      { url: 'contents.xhtml', encodingFormat: 'application/xhtml+xml', rel: 'contents' },
      { url: 'essay/index.xhtml', encodingFormat: 'application/xhtml+xml', properties: ['svg'] }
    ],
    resources: [
      { url: '_assets/epub.css', encodingFormat: 'text/css' },
      { url: '_assets/images/cover.jpg', encodingFormat: 'image/jpeg', rel: 'cover-image' },
      { url: 'https://example.com/external.png', encodingFormat: 'image/png' }
    ]
  }

  const { opfXml, includedFiles } = buildPackageOpf(manifest, {
    extraFiles: ['_assets/fonts/serif.woff2']
  })

  // External HTTP URLs are excluded from packaged files; local fonts are included
  t.false(includedFiles.includes('https://example.com/external.png'))
  t.true(includedFiles.includes('_assets/fonts/serif.woff2'))

  // Proper XML escaping & EPUB 3 metadata
  t.true(opfXml.includes('<dc:title>Arts &amp; Crafts: &lt;Modern&gt; &quot;Design&quot;</dc:title>'))
  t.true(opfXml.includes('<dc:creator id="creator-1">Jane O&#39;Connor</dc:creator>'))
  t.true(opfXml.includes('property="role" scheme="marc:relators">aut</meta>'))
  t.true(opfXml.includes('property="file-as">O&#39;Connor, Jane</meta>'))
  t.true(opfXml.includes('<dc:contributor id="contributor-1">Alex Rivera</dc:contributor>'))
  t.true(opfXml.includes('<meta property="dcterms:modified">2027-01-01T12:00:00Z</meta>'))
  t.true(opfXml.includes('<meta property="schema:accessMode">textual</meta>'))
  t.true(opfXml.includes('<meta property="schema:accessibilityHazard">none</meta>'))

  // Nav, cover-image, and svg properties
  t.true(opfXml.includes('href="contents.xhtml" media-type="application/xhtml+xml" properties="nav"'))
  t.true(opfXml.includes('href="_assets/images/cover.jpg" media-type="image/jpeg" properties="cover-image"'))
  t.true(opfXml.includes('href="essay/index.xhtml" media-type="application/xhtml+xml" properties="svg"'))
  t.true(opfXml.includes('href="_assets/fonts/serif.woff2" media-type="font/woff2"'))

  // Spine contains readingOrder items only
  const spineBlock = opfXml.split('<spine>')[1].split('</spine>')[0]
  t.is((spineBlock.match(/<itemref /g) || []).length, 3)
})

test('packageEpubFromManifest creates a valid EPUB 3.0 ZIP with uncompressed first-entry mimetype', async (t) => {
  const tmpDir = makeTempDir('quire-epub-pkg-')
  t.teardown(() => fs.removeSync(tmpDir))

  const inputDir = path.join(tmpDir, '_epub')
  const outputFile = path.join(tmpDir, 'out', 'book.epub')

  fs.ensureDirSync(path.join(inputDir, '_assets', 'fonts'))
  fs.writeFileSync(
    path.join(inputDir, 'manifest.json'),
    JSON.stringify({
      id: 'urn:uuid:11111111-2222-3333-4444-555555555555',
      title: 'Test EPUB',
      languages: ['en'],
      readingOrder: [
        { url: 'nav.xhtml', encodingFormat: 'application/xhtml+xml', rel: 'contents' }
      ],
      resources: [
        { url: '_assets/epub.css', encodingFormat: 'text/css' }
      ]
    })
  )
  fs.writeFileSync(path.join(inputDir, 'nav.xhtml'), '<html xmlns="http://www.w3.org/1999/xhtml"><body/></html>')
  fs.writeFileSync(path.join(inputDir, '_assets', 'epub.css'), 'body { font-family: serif; }')
  fs.writeFileSync(path.join(inputDir, '_assets', 'fonts', 'book.woff2'), Buffer.from('wOF2mock'))

  const buffer = await packageEpubFromManifest(inputDir, outputFile)
  t.true(fs.existsSync(outputFile))
  t.true(buffer.length > 0)

  // Verify ZIP local file header #0: signature PK\x03\x04, compression method = 0 (STORED), filename = "mimetype"
  t.is(buffer.readUInt32LE(0), 0x04034b50)
  t.is(buffer.readUInt16LE(8), 0, 'mimetype must be stored uncompressed (method 0)')
  const firstNameLen = buffer.readUInt16LE(26)
  const firstName = buffer.subarray(30, 30 + firstNameLen).toString('ascii')
  t.is(firstName, 'mimetype')

  // Verify archive contents unpack cleanly
  const files = unzipSync(new Uint8Array(buffer))
  t.is(strFromU8(files.mimetype), 'application/epub+zip')
  t.true(strFromU8(files['META-INF/container.xml']).includes('ops/package.opf'))
  t.true(strFromU8(files['ops/package.opf']).includes('Test EPUB'))
  t.true(strFromU8(files['ops/package.opf']).includes('_assets/fonts/book.woff2'))
  t.truthy(files['ops/nav.xhtml'])
  t.truthy(files['ops/_assets/epub.css'])
  t.truthy(files['ops/_assets/fonts/book.woff2'])
})
