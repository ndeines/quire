import { DEFAULT_CONFIG, mergeConfigDefaults } from './defaults.js'
import Ajv from 'ajv'
import fs from 'fs-extra'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const configSchema = fs.readJSONSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../schemas/config.json'))
/**
 *
 * @function validateUserConfig - throws error if user config data is not structured as expected
 * @throws {Error}
 *
 * @param {string} type - User configuration type to validate
 * @param {Object} data - Deserialized config data from `config.yaml`, `publication.yaml`, etc
 * @param {Object} schemas - Object of schemas to use for validation `config`, `publication`, etc. Schemas should be deserialized JSONSchema objects.
 *
 * NB: This is also imported by CLI commands
 *
 */
export const validateUserConfig = (type, data, schemas = { config: configSchema }) => {
  const { config: activeConfigSchema } = schemas

  switch (type) {
    case 'publication': {
      if (!data || typeof data !== 'object') {
        throw new Error('publication.yaml is empty or invalid.')
      }
      try {
        const { url } = data
        if (typeof url !== 'string' || !url.trim()) {
          throw new Error('Missing publication url')
        }
        data.url = url.endsWith('/') ? url : url + '/'
        data.pathname = new URL(data.url).pathname
      } catch (error) {
        const message = `publication.yaml url property must be a valid url. Current url value: "${data.url}"`
        console.error(message)
        throw new Error(message, { cause: error })
      }
      break
    }
    case 'config': {
      const userHadPdf = Boolean(data && typeof data === 'object' && 'pdf' in data && data.pdf && typeof data.pdf === 'object')

      if (userHadPdf) {
        // NB: `ajv` silently uses jsonschema defaults so manually check these keys so we can warn
        const pdfFallbacks = {
          outputDir: './',
          filename: 'pagedjs'
        }

        for (const [prop, defaultValue] of Object.entries(pdfFallbacks)) {
          if (!(prop in data.pdf)) {
            console.warn(`config.yaml should have a value for pdf.${prop}, using default of ${defaultValue}`)
            data.pdf[prop] = defaultValue
          }
        }
      }

      const merged = mergeConfigDefaults(DEFAULT_CONFIG, data)

      const ajv = new Ajv()
      const validate = ajv.compile(activeConfigSchema)

      const valid = validate(merged)

      if (!valid) {
        const formatted = validate.errors.map(e => `${e.instancePath ?? ''}: ${e.message}`).join(', ')

        throw new Error(`config.yaml does not match the expected format: ${formatted}`)
      }

      return merged
    }
    default:
      break
  }

  return data
}
