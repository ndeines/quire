import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import test from 'ava'
import { MODERN_CSS, applyModernCssTheme } from '../src/lib/quire/modern-theme.js'

test('E2 Option C: applyModernCssTheme replaces Bulma/SCSS entry files with CSS-variables stylesheets', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quire-e2-modern-'))
  t.teardown(() => fs.removeSync(tmpDir))

  const stylesDir = path.join(tmpDir, 'content', '_assets', 'styles')
  const componentsDir = path.join(stylesDir, 'components')
  const fontsDir = path.join(tmpDir, 'content', '_assets', 'fonts')
  const jsDir = path.join(tmpDir, 'content', '_assets', 'javascript', 'application')

  fs.ensureDirSync(componentsDir)
  fs.ensureDirSync(fontsDir)
  fs.ensureDirSync(jsDir)

  // Seed legacy Bulma/SCSS files
  fs.writeFileSync(path.join(stylesDir, 'application.scss'), '@import "bulma/bulma";\n')
  fs.writeFileSync(path.join(stylesDir, 'screen.scss'), 'body { margin: 0; }\n')
  fs.writeFileSync(path.join(stylesDir, 'epub.scss'), '@import "variables";\n')
  fs.writeFileSync(path.join(componentsDir, 'q-lightbox.scss'), '.q-lightbox {}\n')
  fs.writeFileSync(path.join(fontsDir, 'index.scss'), '@font-face {}\n')
  fs.writeFileSync(
    path.join(jsDir, 'index.js'),
    [
      "import '../../fonts/index.scss'",
      "import '../../styles/application.scss'",
      "import '../../styles/screen.scss'",
      "import '../../styles/custom.css'",
      "console.log('ready')"
    ].join('\n')
  )

  applyModernCssTheme(tmpDir)

  // Plain CSS files exist and contain no Bulma or Sass @import
  const modernCss = fs.readFileSync(path.join(stylesDir, 'modern.css'), 'utf8')
  t.true(modernCss.includes('--quire-accent-color'))
  t.true(modernCss.includes('--quire-content-max-width'))
  t.true(modernCss.includes('@media print'))
  t.false(modernCss.includes('bulma'))
  t.false(modernCss.includes('@import'))
  t.true(fs.existsSync(path.join(stylesDir, 'epub.css')))
  t.true(fs.existsSync(path.join(componentsDir, 'q-lightbox.css')))
  t.true(fs.existsSync(path.join(stylesDir, 'custom.css')))

  // Legacy SCSS entry points are removed
  t.false(fs.existsSync(path.join(stylesDir, 'application.scss')))
  t.false(fs.existsSync(path.join(stylesDir, 'screen.scss')))
  t.false(fs.existsSync(path.join(stylesDir, 'epub.scss')))
  t.false(fs.existsSync(path.join(componentsDir, 'q-lightbox.scss')))
  t.false(fs.existsSync(path.join(fontsDir, 'index.scss')))

  // JS entry imports modern.css and preserves non-style code
  const updatedJs = fs.readFileSync(path.join(jsDir, 'index.js'), 'utf8')
  t.true(updatedJs.includes("import '../../styles/modern.css'"))
  t.true(updatedJs.includes("import '../../styles/custom.css'"))
  t.false(updatedJs.includes('.scss'))
  t.true(updatedJs.includes("console.log('ready')"))
  t.true(MODERN_CSS.length > 1000)
})
