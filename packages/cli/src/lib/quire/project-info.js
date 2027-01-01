import fs from 'fs-extra'
import path from 'node:path'
import { getEleventyRoot } from '#lib/11ty/paths.js'

/**
 * Read the installed `@thegetty/quire-11ty` version from the active engine's
 * `package.json` or fall back to `.quire` (supporting both JSON and legacy plain-text).
 *
 * @param  {String} rootDir
 * @param  {String} [versionFileName='.quire']
 * @return {String}
 */
export function readEngineVersion(rootDir, versionFileName = '.quire') {
  const engineRoot = getEleventyRoot(rootDir)
  const pkgPath = path.join(engineRoot, 'package.json')
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
      if (pkg.version) return pkg.version
    } catch {
      // fall back to version file
    }
  }

  const versionFilePath = path.join(rootDir, versionFileName)
  if (fs.existsSync(versionFilePath)) {
    try {
      const raw = fs.readFileSync(versionFilePath, 'utf8').trim()
      if (raw.startsWith('{')) {
        const info = JSON.parse(raw)
        if (info['quire-11ty']) return info['quire-11ty']
      } else if (raw) {
        return raw
      }
    } catch {
      // ignore
    }
  }

  return 'unknown'
}
