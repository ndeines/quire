import fs from 'fs-extra'
import path from 'node:path'
import { validateContentPages } from './utils.js'
import yamlValidation from './validate-yaml.js'

/**
 * Run full Quire project validation (all `content/_data/*.yaml` files +
 * all Markdown page frontmatter and cross-references) for `rootDir`.
 *
 * @param  {String} rootDir
 * @return {{ ok: Boolean, errors: Array<String>, parsedData: Object }}
 */
export function validateProject(rootDir) {
  const dataPath = path.join(rootDir, 'content', '_data')
  const files = fs.existsSync(dataPath)
    ? fs.readdirSync(dataPath)
      .filter((file) => file.endsWith('.yaml') || file.endsWith('.yml'))
      .map((file) => path.join(dataPath, file))
    : []

  const parsedData = {}
  const errors = []

  for (const file of files) {
    try {
      const doc = yamlValidation(file, rootDir)
      parsedData[path.basename(file, path.extname(file))] = doc
    } catch (error) {
      errors.push(error.reason || error.message)
    }
  }

  for (const err of validateContentPages(rootDir, parsedData)) {
    errors.push(err.reason || err.message)
  }

  return {
    errors,
    ok: errors.length === 0,
    parsedData
  }
}
