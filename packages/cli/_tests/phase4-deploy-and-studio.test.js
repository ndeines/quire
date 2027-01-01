import {
  buildDevcontainerConfig,
  buildGitHubActionsWorkflow,
  buildNetlifyConfig
} from '../src/lib/quire/deploy-templates.js'
import {
  createStudioServer,
  resolveContentMarkdownPath,
  scanProjectPages
} from '../src/lib/studio/server.js'
import DeployCommand from '../src/commands/deploy.js'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import yaml from 'js-yaml'

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function makeMinimalProject(dir, { decoupled = true } = {}) {
  const dataDir = path.join(dir, 'content', '_data')
  fs.ensureDirSync(path.join(dir, 'content', '_assets', 'images', 'figures'))
  fs.ensureDirSync(dataDir)

  if (decoupled) {
    fs.ensureDirSync(path.join(dir, '.quire-engine'))
    fs.writeFileSync(path.join(dir, '.quire-engine', '.eleventy.js'), 'export default () => {}')
    fs.writeFileSync(path.join(dir, '.quire-engine', 'package.json'), JSON.stringify({ version: '1.0.1-rc.1' }))
  } else {
    fs.writeFileSync(path.join(dir, '.eleventy.js'), 'export default () => {}')
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version: '1.0.1-rc.1' }))
  }

  fs.writeFileSync(
    path.join(dataDir, 'publication.yaml'),
    [
      'title: "Original Studio Title"',
      'subtitle: "Original Subtitle"',
      'url: "http://localhost:8080"',
      'pub_date: 2027-01-01',
      'language: "en"',
      'pub_type: "book"',
      'description:',
      '  full: "Original description."',
      'contributor:',
      '  - id: "erostova"',
      '    type: "primary"',
      '    first_name: "Elena"',
      '    last_name: "Rostova"',
      'publisher:',
      '  - name: "Museum Press"',
      '    location: "Los Angeles"',
      'copyright: "© 2027 Museum Press"',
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
    path.join(dataDir, 'objects.yaml'),
    'object_filters: []\nobject_card: []\nobject_display_order: []\nobject_list: []\n'
  )
  fs.writeFileSync(path.join(dataDir, 'figures.yaml'), 'figure_list: []\n')
  fs.writeFileSync(path.join(dir, 'content', 'index.md'), '---\ntitle: "Cover"\nlayout: cover\norder: 1\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'intro.md'), '---\ntitle: "Introduction"\nlayout: essay\norder: 10\n---\n\nHello intro.\n')
  fs.writeFileSync(path.join(dir, 'content', 'about.md'), '---\ntitle: "About"\nlayout: page\norder: 20\n---\n\nAbout book.\n')
}

async function startServer(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return `http://127.0.0.1:${port}`
}

test('deploy templates tailor install steps for decoupled vs legacy ejected projects', (t) => {
  const decoupledWf = buildGitHubActionsWorkflow({ branch: 'main', decoupled: true })
  t.true(decoupledWf.includes('npm ci --prefix .quire-engine'))
  t.true(decoupledWf.includes('actions/deploy-pages@v4'))

  const ejectedWf = buildGitHubActionsWorkflow({ branch: 'docs', decoupled: false })
  t.false(ejectedWf.includes('--prefix .quire-engine'))
  t.true(ejectedWf.includes('branches: ["docs"]'))

  const netlifyDecoupled = buildNetlifyConfig({ decoupled: true })
  t.true(netlifyDecoupled.includes('--prefix .quire-engine'))

  const devcontainer = JSON.parse(buildDevcontainerConfig({ decoupled: true }))
  t.deepEqual(devcontainer.forwardPorts, [4040, 8080])
  t.true(devcontainer.postCreateCommand.includes('--prefix .quire-engine'))
})

test('quire deploy creates workflow, netlify, and devcontainer files without overwriting unless --force', async (t) => {
  const dir = makeTempDir('quire-deploy-cmd-')
  t.teardown(() => fs.removeSync(dir))
  makeMinimalProject(dir, { decoupled: true })

  const cmd = new DeployCommand()
  await cmd.action({ all: true, cwd: dir })

  const wfPath = path.join(dir, '.github', 'workflows', 'deploy.yml')
  const netlifyPath = path.join(dir, 'netlify.toml')
  const devcPath = path.join(dir, '.devcontainer', 'devcontainer.json')
  const vscodePath = path.join(dir, '.vscode', 'settings.json')

  t.true(fs.existsSync(wfPath))
  t.true(fs.existsSync(netlifyPath))
  t.true(fs.existsSync(devcPath))
  t.true(fs.existsSync(vscodePath))

  // Custom edit should NOT be overwritten when --force is omitted
  fs.writeFileSync(wfPath, '# custom workflow\n')
  await cmd.action({ cwd: dir, githubPages: true })
  t.is(fs.readFileSync(wfPath, 'utf8'), '# custom workflow\n')

  // --force overwrites cleanly
  await cmd.action({ cwd: dir, force: true, githubPages: true })
  t.true(fs.readFileSync(wfPath, 'utf8').includes('Publish Quire Site to GitHub Pages'))
})

test('resolveContentMarkdownPath prevents directory traversal and non-Markdown edits', (t) => {
  const root = '/tmp/fake-quire-book'
  t.is(resolveContentMarkdownPath(root, '../.quire-engine/.eleventy.js'), null)
  t.is(resolveContentMarkdownPath(root, '_data/publication.yaml'), null)
  t.is(resolveContentMarkdownPath(root, 'intro.txt'), null)
  t.is(resolveContentMarkdownPath(root, 'intro.md'), path.join(root, 'content', 'intro.md'))
  t.is(resolveContentMarkdownPath(root, 'catalogue/1.md'), path.join(root, 'content', 'catalogue', '1.md'))
})

test('Quire Studio server supports full plain-text CRUD, validation, preview, deploy, and security checks', async (t) => {
  const dir = makeTempDir('quire-studio-test-')
  makeMinimalProject(dir, { decoupled: true })

  const mockCliCalls = []
  const server = createStudioServer(dir, {
    runCliCommand: async (args) => {
      mockCliCalls.push(args)
      fs.ensureDirSync(path.join(dir, '_site', '_assets', 'downloads'))
      fs.writeFileSync(path.join(dir, '_site', 'index.html'), '<html><body>Built Preview OK</body></html>')
      fs.writeFileSync(path.join(dir, '_site', '_assets', 'downloads', 'publication.epub'), 'FAKE_EPUB')
      return { durationMs: 42, exitCode: 0, ok: true, output: `Mock ran: ${args.join(' ')}` }
    }
  })

  const baseUrl = await startServer(server)
  t.teardown(async () => {
    await new Promise((resolve) => server.close(resolve))
    fs.removeSync(dir)
  })

  // 1. Serves Studio UI HTML
  const homeRes = await fetch(`${baseUrl}/`)
  t.is(homeRes.status, 200)
  const homeHtml = await homeRes.text()
  t.true(homeHtml.includes('Quire Studio'))

  // 2. Blocks cross-origin write requests (CSRF guard)
  const csrfRes = await fetch(`${baseUrl}/api/theme`, {
    body: JSON.stringify({ theme: {} }),
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    method: 'PUT'
  })
  t.is(csrfRes.status, 403)

  // 3. Status endpoint reports decoupled engine and page count
  const status = await (await fetch(`${baseUrl}/api/status`)).json()
  t.is(status.pageCount, 3)
  t.true(status.engineLayout.includes('.quire-engine'))
  t.deepEqual(status.validation.errors, [])
  t.true(status.validation.ok)

  // 4. Publication PUT updates title while preserving untouched copyright/publisher fields
  const pubPut = await fetch(`${baseUrl}/api/publication`, {
    body: JSON.stringify({
      primary_author_first: 'Clara',
      subtitle: 'Updated: Subtitle With Colon',
      title: 'Updated: Studio Monograph'
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(pubPut.status, 200)
  const rawSavedPub = fs.readFileSync(path.join(dir, 'content', '_data', 'publication.yaml'), 'utf8')
  t.regex(rawSavedPub, /^pub_date:\s+2027-01-01$/m)
  const savedPub = yaml.load(rawSavedPub)
  t.is(savedPub.title, 'Updated: Studio Monograph')
  t.is(savedPub.contributor[0].first_name, 'Clara')
  t.is(savedPub.copyright, '© 2027 Museum Press')

  // 5. Theme PUT saves valid theme.yaml and rejects invalid nested or top-level keys with 400
  const themeBad = await fetch(`${baseUrl}/api/theme`, {
    body: JSON.stringify({ theme: { colors: { bogus_key: '#000' } } }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(themeBad.status, 400)
  const themeBadBody = await themeBad.json()
  t.false(themeBadBody.error.includes('.temp-studio-validate'))

  const themeBadTop = await fetch(`${baseUrl}/api/theme`, {
    body: JSON.stringify({ theme: { unknown_section: { foo: 'bar' } } }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(themeBadTop.status, 400)

  const themeGood = await fetch(`${baseUrl}/api/theme`, {
    body: JSON.stringify({
      theme: {
        colors: { accent: '#8c2d19', menu: '#23211e', menu_text: '#f2ede4', navbar: '' },
        layout: { content_max_width: '760px' },
        print: { height: '9in', width: '6in' }
      }
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(themeGood.status, 200)

  // Saving a partial theme update must preserve omitted existing keys (like menu & menu_text)
  const themePartial = await fetch(`${baseUrl}/api/theme`, {
    body: JSON.stringify({
      theme: {
        colors: { accent: '#7b2cbf' }
      }
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(themePartial.status, 200)
  const savedTheme = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'theme.yaml'), 'utf8'))
  t.is(savedTheme.colors.accent, '#7b2cbf')
  t.is(savedTheme.colors.menu, '#23211e')
  t.is(savedTheme.colors.menu_text, '#f2ede4')
  t.is(savedTheme.colors.navbar, undefined)
  t.is(savedTheme.print.width, '6in')

  // 6. Outline PUT reorders pages and writes compact outline.yaml
  const outlinePut = await fetch(`${baseUrl}/api/outline`, {
    body: JSON.stringify({
      pages: [
        { menu: true, path: 'index.md', toc: true },
        { menu: true, path: 'about.md', toc: false },
        { menu: true, path: 'intro.md', toc: true }
      ]
    }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(outlinePut.status, 200)
  const savedOutline = yaml.load(fs.readFileSync(path.join(dir, 'content', '_data', 'outline.yaml'), 'utf8'))
  t.deepEqual(savedOutline.pages, ['index.md', { path: 'about.md', toc: false }, 'intro.md'])

  // 7. Create page + edit page + path traversal rejection
  const pageCreate = await fetch(`${baseUrl}/api/pages`, {
    body: JSON.stringify({ layout: 'essay', title: 'Chapter: New Voices' }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })
  t.is(pageCreate.status, 201)
  t.true(scanProjectPages(dir).some((p) => p.path === 'chapter-new-voices.md'))

  const pageEdit = await fetch(`${baseUrl}/api/page`, {
    body: JSON.stringify({ path: 'intro.md', raw: '---\ntitle: "Edited Intro"\nlayout: essay\norder: 10\n---\n\nUpdated body.\n' }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(pageEdit.status, 200)
  t.true(fs.readFileSync(path.join(dir, 'content', 'intro.md'), 'utf8').includes('Updated body.'))

  const traversalRes = await fetch(`${baseUrl}/api/page`, {
    body: JSON.stringify({ path: '../.quire-engine/hack.md', raw: 'bad' }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT'
  })
  t.is(traversalRes.status, 400)

  // 8. Add artwork via Studio API
  const artRes = await fetch(`${baseUrl}/api/objects`, {
    body: JSON.stringify({ artist: 'A. Rodin', medium: 'Bronze', title: 'The Thinker', year: '1904' }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })
  t.is(artRes.status, 201)
  const objectsAfter = await (await fetch(`${baseUrl}/api/objects`)).json()
  t.is(objectsAfter.object_list.length, 1)
  t.is(objectsAfter.object_list[0].title, 'The Thinker')

  // 9. Build + Export + Live Preview serving + Deploy scaffolding
  const buildRes = await (await fetch(`${baseUrl}/api/build`, { method: 'POST' })).json()
  t.true(buildRes.ok)
  const previewHtml = await (await fetch(`${baseUrl}/preview/`)).text()
  t.true(previewHtml.includes('Built Preview OK'))

  const exportRes = await (await fetch(`${baseUrl}/api/export`, {
    body: JSON.stringify({ formats: 'web,epub' }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })).json()
  t.true(exportRes.ok)
  t.is(exportRes.artifacts.length, 1)
  t.is(exportRes.artifacts[0].name, 'publication.epub')
  t.deepEqual(mockCliCalls, [['build'], ['export', '--formats', 'web,epub']])

  const deployRes = await (await fetch(`${baseUrl}/api/deploy`, {
    body: JSON.stringify({ devcontainer: true, githubPages: true }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST'
  })).json()
  t.true(deployRes.ok)
  t.true(fs.existsSync(path.join(dir, '.github', 'workflows', 'deploy.yml')))
  t.true(fs.existsSync(path.join(dir, '.devcontainer', 'devcontainer.json')))
})
