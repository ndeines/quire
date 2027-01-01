import { createStudioServer, saveUploadedImage } from '../src/lib/studio/server.js'
import { detectPdfBrowser, getSystemBrowserCandidates } from '../src/lib/pdf/browser-detect.js'
import { PLACEHOLDER_PNG_BASE64 } from '../src/lib/quire/archetypes.js'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import yaml from 'js-yaml'

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function makeRichProject(dir) {
  const dataDir = path.join(dir, 'content', '_data')
  fs.ensureDirSync(path.join(dir, '.quire-engine'))
  fs.ensureDirSync(path.join(dir, 'content', '_assets', 'images', 'figures'))
  fs.ensureDirSync(path.join(dir, 'content', 'catalogue'))
  fs.ensureDirSync(dataDir)

  fs.writeFileSync(path.join(dir, '.quire-engine', '.eleventy.js'), 'export default () => {}')
  fs.writeFileSync(path.join(dir, '.quire-engine', 'package.json'), JSON.stringify({ version: '1.0.1-rc.1' }))
  fs.writeFileSync(
    path.join(dir, 'content', '_assets', 'images', 'figures', 'sample.png'),
    Buffer.from(PLACEHOLDER_PNG_BASE64, 'base64')
  )
  fs.writeFileSync(
    path.join(dataDir, 'publication.yaml'),
    [
      '# Header comment to preserve',
      '# Second header line',
      '',
      'title: "Phase 5 Studio Book"',
      'subtitle: "Initial Subtitle"',
      'url: "http://localhost:8080"',
      'pub_date: 2027-01-01',
      'language: "en"',
      'pub_type: "book"',
      'description:',
      '  full: "Initial description."',
      'contributor:',
      '  - id: "erostova"',
      '    type: "primary"',
      '    first_name: "Elena"',
      '    last_name: "Rostova"',
      'publisher:',
      '  - name: "Old Press"',
      '    location: "New York"',
      'copyright: "© 2027 Old Press"',
      'identifier:',
      '  isbn: null',
      'license:',
      '  name: "Creative Commons Attribution 4.0"',
      '  abbreviation: "CC BY 4.0"',
      '  url: "https://creativecommons.org/licenses/by/4.0/"',
      '  scope: "some-exceptions"',
      'resource_link: []',
      'subject: []',
      'revision_history: []',
      'promo_image: ""'
    ].join('\n')
  )
  fs.writeFileSync(
    path.join(dataDir, 'figures.yaml'),
    'figure_list:\n  - id: "cat-1"\n    label: "Cat. 1"\n    src: "figures/sample.png"\n    caption: "Sample"\n    alt: "Sample"\n'
  )
  fs.writeFileSync(
    path.join(dataDir, 'objects.yaml'),
    [
      'object_filters: [artist, year]',
      'object_card: [thumbnail, title, artist, year]',
      'object_display_order: [artist, year, medium]',
      'object_list:',
      '  - id: "1"',
      '    title: "Untitled Study"',
      '    artist: "Sample Artist"',
      '    year: 2027',
      '    medium: "Print"',
      '    figure:',
      '      - id: "cat-1"'
    ].join('\n')
  )
  fs.writeFileSync(path.join(dataDir, 'references.yaml'), 'entries: []\n')
  fs.writeFileSync(path.join(dataDir, 'outline.yaml'), 'pages:\n  - index.md\n  - catalogue/1.md\n')
  fs.writeFileSync(path.join(dir, 'content', 'index.md'), '---\ntitle: "Cover"\nlayout: cover\norder: 1\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'catalogue', '1.md'), '---\ntitle: "Untitled Study"\nlayout: entry\norder: 101\nobject:\n  - id: "1"\n---\n')
}

async function startServer(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return `http://127.0.0.1:${port}`
}

test('detectPdfBrowser resolves PUPPETEER_EXECUTABLE_PATH, cache, and OS system browsers in priority order', (t) => {
  // 1. Explicit env var takes top priority
  const envDetected = detectPdfBrowser({
    env: { PUPPETEER_EXECUTABLE_PATH: '/custom/chrome' },
    exists: (p) => p === '/custom/chrome',
    platform: 'linux'
  })
  t.is(envDetected.source, 'env')
  t.is(envDetected.path, '/custom/chrome')

  // 2. macOS system Chrome detection
  const macCandidates = getSystemBrowserCandidates('darwin', {})
  t.true(macCandidates.some((c) => c.path.includes('Google Chrome.app')))
  const macDetected = detectPdfBrowser({
    env: {},
    exists: (p) => p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    platform: 'darwin',
    readdir: () => []
  })
  t.is(macDetected.source, 'system')
  t.true(macDetected.label.includes('Google Chrome'))

  // 3. Windows system Microsoft Edge detection
  const winEdge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  const winDetected = detectPdfBrowser({
    env: {},
    exists: (p) => p === winEdge,
    platform: 'win32',
    readdir: () => []
  })
  t.is(winDetected.source, 'system')
  t.is(winDetected.path, winEdge)

  // 4. Returns null cleanly when nothing is installed
  const none = detectPdfBrowser({
    env: {},
    exists: () => false,
    platform: 'linux',
    readdir: () => []
  })
  t.is(none, null)
})

test('saveUploadedImage validates extensions and writes PNGs cleanly under content/_assets/images/figures/', (t) => {
  const dir = makeTempDir('quire-upload-')
  t.teardown(() => fs.removeSync(dir))

  t.throws(() => saveUploadedImage(dir, { dataBase64: 'abc', filename: 'script.js' }), {
    message: /Unsupported image format/i
  })

  const uploaded = saveUploadedImage(dir, {
    dataBase64: `data:image/png;base64,${PLACEHOLDER_PNG_BASE64}`,
    filename: 'My Hero Photo!.PNG',
    folder: 'figures'
  })
  t.is(uploaded.src, 'figures/my-hero-photo.png')
  t.true(fs.existsSync(path.join(dir, 'content', '_assets', 'images', 'figures', 'my-hero-photo.png')))
})

test('Phase 5 Studio API supports uploads, Figures CRUD, Artwork Edit/Delete, References CRUD, expanded Book Info, and local_fonts', async (t) => {
  const dir = makeTempDir('quire-studio-p5-')
  makeRichProject(dir)

  const server = createStudioServer(dir)
  const baseUrl = await startServer(server)
  t.teardown(async () => {
    await new Promise((resolve) => server.close(resolve))
    fs.removeSync(dir)
  })

  // 1. Upload image + serve via /content-images/
  const upRes = await fetch(`${baseUrl}/api/uploads`, {
    body: JSON.stringify({
      dataBase64: `data:image/png;base64,${PLACEHOLDER_PNG_BASE64}`,
      filename: 'Dusk Over Mojave.png',
      folder: 'figures'
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })
  t.is(upRes.status, 201)
  const uploaded = await upRes.json()
  t.is(uploaded.src, 'figures/dusk-over-mojave.png')

  const imgServe = await fetch(`${baseUrl}${uploaded.previewUrl}`)
  t.is(imgServe.status, 200)
  t.is(imgServe.headers.get('content-type'), 'image/png')

  // 2. Figures CRUD (POST -> PUT -> DELETE)
  const figPost = await fetch(`${baseUrl}/api/figures`, {
    body: JSON.stringify({
      alt: 'Desert dusk',
      caption: 'Sora Takahashi, Dusk Over Mojave, 2024.',
      id: 'fig-mojave',
      label: 'Fig. 2',
      src: uploaded.src
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })
  t.is(figPost.status, 201)

  const figPut = await fetch(`${baseUrl}/api/figures`, {
    body: JSON.stringify({
      caption: 'Updated Mojave caption.',
      id: 'fig-mojave',
      originalId: 'fig-mojave',
      src: uploaded.src
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(figPut.status, 200)
  const figsAfterPut = await (await fetch(`${baseUrl}/api/figures`)).json()
  t.true(figsAfterPut.figure_list.some((f) => f.id === 'fig-mojave' && f.caption === 'Updated Mojave caption.'))

  const figDel = await fetch(`${baseUrl}/api/figures?id=fig-mojave`, { method: 'DELETE' })
  t.is(figDel.status, 200)

  // 3. Artwork PUT (edit metadata + swap image) & DELETE (removes entry + outline ref)
  const objPut = await fetch(`${baseUrl}/api/objects`, {
    body: JSON.stringify({
      artist: 'Sora Takahashi',
      id: '1',
      image_src: uploaded.src,
      title: 'Dusk Over Mojave',
      year: '2024'
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(objPut.status, 200)
  const objsAfterPut = await (await fetch(`${baseUrl}/api/objects`)).json()
  t.is(objsAfterPut.object_list[0].title, 'Dusk Over Mojave')
  t.is(objsAfterPut.object_list[0].year, 2024)
  t.is(objsAfterPut.object_list[0]._imageSrc, uploaded.src)

  const objDel = await fetch(`${baseUrl}/api/objects?id=1`, { method: 'DELETE' })
  t.is(objDel.status, 200)
  t.false(fs.existsSync(path.join(dir, 'content', 'catalogue', '1.md')))
  const outAfterDel = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'outline.yaml'), 'utf8'))
  t.deepEqual(outAfterDel.pages, ['index.md'])

  // 4. References CRUD (POST -> duplicate rejected -> PUT -> DELETE)
  const refPost = await fetch(`${baseUrl}/api/references`, {
    body: JSON.stringify({
      full: 'Evans, Walker. *American Photographs*. New York: MoMA, 1938.',
      id: 'Evans 1938'
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })
  t.is(refPost.status, 201)

  const refDup = await fetch(`${baseUrl}/api/references`, {
    body: JSON.stringify({ full: 'Duplicate', id: 'Evans 1938' }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })
  t.is(refDup.status, 400)

  const refPut = await fetch(`${baseUrl}/api/references`, {
    body: JSON.stringify({
      full: 'Evans, Walker. *American Photographs* (rev. ed.). MoMA, 1938.',
      id: 'Evans 1938',
      originalId: 'Evans 1938'
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(refPut.status, 200)

  const refDel = await fetch(`${baseUrl}/api/references?id=${encodeURIComponent('Evans 1938')}`, { method: 'DELETE' })
  t.is(refDel.status, 200)

  // 5. Expanded Book Info preserves header comments, writes Publisher/ISBN/Copyright/Co-Authors + unquoted pub_date
  const pubPut = await fetch(`${baseUrl}/api/publication`, {
    body: JSON.stringify({
      contributors: [
        { affiliation: 'Getty Museum', first_name: 'Elena', id: 'erostova', last_name: 'Rostova', type: 'primary' },
        { affiliation: 'University Press', first_name: 'Marcus', id: 'mchen', last_name: 'Chen', type: 'secondary' }
      ],
      copyright: '© 2027 University Press',
      isbn: '978-1-234567-89-0',
      license_abbreviation: 'CC BY-NC 4.0',
      license_name: 'Creative Commons Attribution-NonCommercial 4.0',
      publisher_location: 'Los Angeles',
      publisher_name: 'University Press',
      publisher_url: 'https://press.example.edu',
      title: 'Expanded Press Edition'
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(pubPut.status, 200)
  const rawPub = fs.readFileSync(path.join(dir, 'content', '_data', 'publication.yaml'), 'utf8')
  t.true(rawPub.startsWith('# Header comment to preserve'))
  t.regex(rawPub, /^pub_date:\s+2027-01-01$/m)
  const parsedPub = yaml.load(rawPub)
  t.is(parsedPub.publisher[0].name, 'University Press')
  t.is(parsedPub.identifier.isbn, '978-1-234567-89-0')
  t.is(parsedPub.contributor.length, 2)

  // 6. Theme local_fonts + print.base_font_size save & schema validate cleanly
  fs.ensureDirSync(path.join(dir, 'content', '_assets', 'fonts'))
  fs.writeFileSync(path.join(dir, 'content', '_assets', 'fonts', 'foundry-regular.woff2'), 'dummy-woff2')
  const themePut = await fetch(`${baseUrl}/api/theme`, {
    body: JSON.stringify({
      theme: {
        print: { base_font_size: '9.5pt', height: '9in', width: '6in' },
        typography: {
          body_font: '"Foundry Serif", serif',
          local_fonts: [{ family: 'Foundry Serif', src: 'fonts/foundry-regular.woff2', style: 'normal', weight: 400 }]
        }
      }
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(themePut.status, 200)
  const savedTheme = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'theme.yaml'), 'utf8'))
  t.is(savedTheme.typography.local_fonts[0].family, 'Foundry Serif')
  t.is(savedTheme.print.base_font_size, '9.5pt')
})
