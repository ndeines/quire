import {
  checkForDuplicateIds,
  formatYamlParseError,
  getSchemaForDocument,
  validateImagePaths
} from './utils.js'
import Ajv from 'ajv'
import YamlParseError from '../errors/validation/yaml-parse-error.js'
import YamlValidationError from '../errors/validation/yaml-validation-error.js'
import addFormats from 'ajv-formats'
import fs from 'node:fs'
import yaml from 'js-yaml'

export default function yamlValidation(file, rootDir) {
  const fileContent = fs.readFileSync(file, 'utf8')

  let doc
  try {
    doc = yaml.load(fileContent)
  } catch (error) {
    const message = formatYamlParseError(file, fileContent, error)
    throw new YamlParseError(file, message)
  }

  const schema = getSchemaForDocument(file)
  if (!schema) {
    return doc
  }

  const ajv = new Ajv({ allErrors: true, allowUnionTypes: true })
  addFormats(ajv)
  const validate = ajv.compile(schema)
  const valid = validate(doc)
  if (!valid) {
    const messages = validate.errors
      .map((err) => `${err.instancePath || '(root)'} ${err.message}`)
      .join('\n')

    const fullMessage = `Error in ${file}:\n${messages}`
    throw new YamlValidationError(file, fullMessage)
  }

  validateImagePaths(doc, file, rootDir)
  checkForDuplicateIds(doc, file)

  return doc
}
