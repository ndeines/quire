import { getEleventyRoot, isDecoupledProject } from '../src/lib/11ty/paths.js'
import UpdateCommand from '../src/commands/update.js'
import esmock from 'esmock'
import fs from 'fs-extra'
import isQuire from '../src/helpers/is-quire.js'
import os from 'node:os'
import path from 'node:path'
import sinon from 'sinon'
import test from 'ava'
import yamlValidation from '../src/validators/validate-yaml.js'

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

test('getEleventyRoot and isDecoupledProject detect .quire-engine and fall back to legacy root', (t) => {
  const decoupledDir = makeTempDir('quire-decoupled-')
  const legacyDir = makeTempDir('quire-legacy-')
  t.teardown(() => {
    fs.removeSync(decoupledDir)
    fs.removeSync(legacyDir)
  })

  fs.ensureDirSync(path.join(decoupledDir, '.quire-engine'))
  fs.writeFileSync(path.join(decoupledDir, '.quire-engine', '.eleventy.js'), 'export default () => {}')

  fs.writeFileSync(path.join(legacyDir, '.eleventy.js'), 'export default () => {}')

  t.true(isDecoupledProject(decoupledDir))
  t.is(getEleventyRoot(decoupledDir), path.join(decoupledDir, '.quire-engine'))
  t.truthy(isQuire(decoupledDir))

  t.false(isDecoupledProject(legacyDir))
  t.is(getEleventyRoot(legacyDir), legacyDir)
  t.truthy(isQuire(legacyDir))
})

test('theme.yaml schema accepts valid overrides and starter commented file, rejects unknown keys', (t) => {
  const dir = makeTempDir('quire-theme-schema-')
  t.teardown(() => fs.removeSync(dir))

  const dataDir = path.join(dir, 'content', '_data')
  fs.ensureDirSync(dataDir)

  const themeFile = path.join(dataDir, 'theme.yaml')

  // Starter file with empty/null sections
  fs.writeFileSync(themeFile, 'colors:\ntypography:\nlayout:\nprint:\n')
  t.notThrows(() => yamlValidation(themeFile, dir))

  // Valid configured theme.yaml
  fs.writeFileSync(
    themeFile,
    [
      'colors:',
      '  accent: "#8c2d19"',
      '  navbar: "#111111"',
      'typography:',
      '  body_font: "Georgia, serif"',
      '  line_height: 1.65',
      'layout:',
      '  content_max_width: "760px"',
      'print:',
      '  width: "6in"',
      '  height: "9in"',
      '  crop_marks: "crop"'
    ].join('\n')
  )
  t.notThrows(() => yamlValidation(themeFile, dir))

  // Unknown key fails schema validation
  fs.writeFileSync(themeFile, 'colors:\n  bogus_color: "#000"\n')
  const themeErr = t.throws(() => yamlValidation(themeFile, dir))
  t.regex(themeErr.reason, /additional properties/i)
})

test('outline.yaml schema and validator pass valid pages and catch missing or duplicate paths', (t) => {
  const dir = makeTempDir('quire-outline-schema-')
  t.teardown(() => fs.removeSync(dir))

  const dataDir = path.join(dir, 'content', '_data')
  fs.ensureDirSync(path.join(dir, 'content', 'catalogue'))
  fs.ensureDirSync(dataDir)
  fs.writeFileSync(path.join(dir, 'content', 'index.md'), '---\ntitle: Home\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'essay.md'), '---\ntitle: Essay\n---\n')
  fs.writeFileSync(path.join(dir, 'content', 'catalogue', 'index.md'), '---\ntitle: Cat\n---\n')

  const outlineFile = path.join(dataDir, 'outline.yaml')

  // Valid outline with string, object, and folder alias
  fs.writeFileSync(
    outlineFile,
    [
      'pages:',
      '  - index.md',
      '  - path: essay.md',
      '    toc: false',
      '  - catalogue'
    ].join('\n')
  )
  t.notThrows(() => yamlValidation(outlineFile, dir))

  // Missing page path fails validation
  fs.writeFileSync(outlineFile, 'pages:\n  - index.md\n  - nonexistent.md\n')
  const missingErr = t.throws(() => yamlValidation(outlineFile, dir))
  t.regex(missingErr.reason, /nonexistent\.md.*not found/i)

  // Duplicate page entry fails validation
  fs.writeFileSync(outlineFile, 'pages:\n  - index.md\n  - index.md\n')
  const dupErr = t.throws(() => yamlValidation(outlineFile, dir))
  t.regex(dupErr.reason, /Duplicate page entry/i)
})

test('quire update --check reports status without modifying files and refuses unmigrated legacy projects', async (t) => {
  const projectDir = makeTempDir('quire-upd-legacy-')
  const fakeEngine = makeTempDir('quire-fake-engine-')
  t.teardown(() => {
    fs.removeSync(projectDir)
    fs.removeSync(fakeEngine)
    process.exitCode = 0
  })

  // Create legacy root-ejected project
  fs.writeFileSync(path.join(projectDir, '.eleventy.js'), 'export default () => {}')
  fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ version: '1.0.0' }))
  fs.writeFileSync(path.join(projectDir, '.quire'), JSON.stringify({ 'quire-11ty': '1.0.0', cli: '1.0.0' }))

  // Create fake local engine source
  fs.writeFileSync(path.join(fakeEngine, '.eleventy.js'), 'export default () => {}')
  fs.writeFileSync(path.join(fakeEngine, 'package.json'), JSON.stringify({ version: '1.0.2' }))

  const cmd = new UpdateCommand()
  cmd.config = { get: () => '.quire' }

  // --check should succeed cleanly and not create .quire-engine
  await cmd.action({ check: true, cwd: projectDir, quirePath: fakeEngine })
  t.false(fs.existsSync(path.join(projectDir, '.quire-engine')))

  // Without --migrate on legacy project, update refuses and sets exitCode = 1
  await cmd.action({ cwd: projectDir, quirePath: fakeEngine })
  t.is(process.exitCode, 1)
  process.exitCode = 0
  t.false(fs.existsSync(path.join(projectDir, '.quire-engine')))
})

test('quire update --migrate converts legacy project into .quire-engine while preserving content and custom.js', async (t) => {
  const projectDir = makeTempDir('quire-migrate-')
  const fakeEngine = makeTempDir('quire-migrate-engine-')
  const sandbox = sinon.createSandbox()
  t.teardown(() => {
    sandbox.restore()
    fs.removeSync(projectDir)
    fs.removeSync(fakeEngine)
    process.exitCode = 0
  })

  // Setup legacy project with author content + custom.js + legacy root engine files
  fs.ensureDirSync(path.join(projectDir, '_includes'))
  fs.ensureDirSync(path.join(projectDir, '_layouts'))
  fs.ensureDirSync(path.join(projectDir, 'content', '_computed'))
  fs.ensureDirSync(path.join(projectDir, 'content', '_data'))
  fs.ensureDirSync(path.join(projectDir, 'content', '_assets', 'javascript'))
  fs.writeFileSync(path.join(projectDir, '.eleventy.js'), '// old')
  fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ version: '1.0.0' }))
  fs.writeFileSync(path.join(projectDir, '.quire'), JSON.stringify({ 'quire-11ty': '1.0.0', cli: '1.0.0', starter: 'demo@1.0.0' }))
  fs.writeFileSync(path.join(projectDir, 'content', 'essay.md'), '# My Essay')
  fs.writeFileSync(path.join(projectDir, 'content', '_data', 'theme.yaml'), 'colors:\n  accent: "#112233"\n')
  fs.writeFileSync(path.join(projectDir, 'content', '_assets', 'javascript', 'custom.js'), '// author custom js')

  // Setup fake new engine source
  fs.ensureDirSync(path.join(fakeEngine, '_includes'))
  fs.ensureDirSync(path.join(fakeEngine, 'content', '_assets', 'javascript', 'application'))
  fs.writeFileSync(path.join(fakeEngine, '.eleventy.js'), '// new engine')
  fs.writeFileSync(path.join(fakeEngine, 'package.json'), JSON.stringify({ version: '1.0.2' }))
  fs.writeFileSync(path.join(fakeEngine, 'content', '_assets', 'javascript', 'custom.js'), '// default custom js')
  fs.writeFileSync(path.join(fakeEngine, 'content', '_assets', 'javascript', 'application', 'index.js'), '// updated app js')

  const MockedUpdateCommand = await esmock('../src/commands/update.js', {
    execa: {
      execaCommand: sandbox.stub().resolves({ stdout: '' })
    }
  })

  const cmd = new MockedUpdateCommand()
  cmd.config = { get: () => '.quire' }

  await cmd.action({ cwd: projectDir, migrate: true, quirePath: fakeEngine })

  // Engine migrated into .quire-engine/
  t.true(fs.existsSync(path.join(projectDir, '.quire-engine', '.eleventy.js')))
  t.is(fs.readFileSync(path.join(projectDir, '.quire-engine', '.eleventy.js'), 'utf8'), '// new engine')

  // Legacy root engine files and content/_computed removed
  t.false(fs.existsSync(path.join(projectDir, '.eleventy.js')))
  t.false(fs.existsSync(path.join(projectDir, '_includes')))
  t.false(fs.existsSync(path.join(projectDir, 'package.json')))
  t.false(fs.existsSync(path.join(projectDir, 'content', '_computed')))

  // Author content, theme.yaml, and custom.js preserved; app JS updated
  t.is(fs.readFileSync(path.join(projectDir, 'content', 'essay.md'), 'utf8'), '# My Essay')
  t.is(fs.readFileSync(path.join(projectDir, 'content', '_data', 'theme.yaml'), 'utf8'), 'colors:\n  accent: "#112233"\n')
  t.is(fs.readFileSync(path.join(projectDir, 'content', '_assets', 'javascript', 'custom.js'), 'utf8'), '// author custom js')
  t.is(fs.readFileSync(path.join(projectDir, 'content', '_assets', 'javascript', 'application', 'index.js'), 'utf8'), '// updated app js')

  // .quire metadata updated
  const meta = JSON.parse(fs.readFileSync(path.join(projectDir, '.quire'), 'utf8'))
  t.is(meta['quire-11ty'], '1.0.2')
  t.is(meta.starter, 'demo@1.0.0')
})
