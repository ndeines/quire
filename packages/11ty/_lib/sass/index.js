import { fileURLToPath } from 'node:url'
import path from 'node:path'

const engineNodeModules = fileURLToPath(new URL('../../node_modules', import.meta.url))

/**
 * Return shared Dart Sass compiler options used across Vite, PDF, EPUB,
 * and Lightbox stylesheet compilation.
 *
 * @return {Object}
 */
export function getSassOptions () {
  return {
    api: 'modern-compiler',
    loadPaths: [
      path.resolve('node_modules'),
      engineNodeModules
    ],
    quietDeps: true,
    silenceDeprecations: [
      'color-functions',
      'global-builtin',
      'if-function',
      'import'
    ]
  }
}
