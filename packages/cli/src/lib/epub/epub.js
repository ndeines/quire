import { packageEpubFromManifest } from './packager.js'

/**
 * Native EPUB 3.0 generator reading Quire's `_epub/manifest.json` build output
 * and packaging a standards-compliant `.epub` archive (replaces legacy `epubjs-cli`).
 *
 * @param  {String} input   Path to built `_epub` directory
 * @param  {String} output  Destination `.epub` file path
 * @param  {Object} [options]
 */
export default async (input, output, options = {}) => {
  if (options.debug) {
    console.info(`[CLI:lib/epub] Generating EPUB 3.0 from ${input}`)
  }

  await packageEpubFromManifest(input, output, options)
}
