import { ManifestToEpub } from 'epubjs-cli'
import fs from 'fs-extra'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * A façade module for the EPUB.js library
 * @see https://github.com/futurepress/epubjs-cli
 */
export default async (input, output, options = {}) => {
  const manifestPath = path.join(input, 'manifest.json')
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`EPUB manifest not found at ${manifestPath}. Run "quire build" first.`)
  }

  if (options.debug) {
    console.info(`[CLI:lib/epub/epubjs] Generating ePub from ${input}`)
  }

  const url = pathToFileURL(manifestPath).toString()
  const epub = await new ManifestToEpub(url)
  const file = await epub.save()

  if (file && output) {
    fs.ensureDirSync(path.dirname(output))
    await fs.promises.writeFile(output, file)
  }
}
