import fs from 'fs-extra'
import path from 'node:path'

/**
 * Eleventy configuration paths
 * @see https://www.11ty.dev/docs/config/#configuration-options
 */
const eleventyConfig = '.eleventy.js'

export const projectRoot = process.cwd()

/**
 * Absolute path to the current version of `quire-11ty`
 * Nota bene: to get a relative path to the `eleventyRoot`,
 * for example when the version is specified is 'latest',
 * it must be set to the real path to the symlink target.
 *
 * @todo refactor how and *when* the eleventyRoot is determined:
 *  - we only need eleventyRoot for cli commands that run 11ty
 *  - paths module is a concern of the `quire` module
 *  - global quire-cli installation
 *  - local quire-cli installation
 *
 *  For an excellent developer experience, the quire-11ty code should be
 *  installed into an `11ty` or `quire-11ty` directory in the `projectRoot`
 *  this will allow us to more easily manage symlinks for local development
 *  using unpublished `quire-11ty` code.
 *  @example
 *  ```sh
 *  blargh/
 *    .git/
 *    .gitignore
 *    .node-version
 *    .quire-version
 *    11ty@ --> /Users/mph/Code/Getty/quire/packages/11ty
 *    content/
 *    CHANGELOG.md
 *    LICENSE
 *    README.md
 *    package.json
 *    package-lock.json
 *  ```
 *  Installing to a directory will allow more cleanly `eject` and `uneject`
 *  using a symlink or single directory `rm -rf`.
 *  Should the `11ty` directory be a dot directory to hide the complexity from
 *  users or should it be visible to be more explicit when project is ejected?
 */
export const ENGINE_DIR_NAME = '.quire-engine'

/**
 * Resolve the Eleventy engine root for a Quire project.
 * Prefers the decoupled `.quire-engine/` directory when present, and falls back
 * to the project root for legacy or `--eject`ed Quire projects.
 *
 * @param  {String} [root=projectRoot]
 * @return {String}
 */
export const getEleventyRoot = (root = projectRoot) => {
  const decoupledDir = path.join(root, ENGINE_DIR_NAME)
  if (fs.existsSync(path.join(decoupledDir, eleventyConfig))) {
    return decoupledDir
  }
  return root
}

/**
 * Check whether a Quire project uses the decoupled `.quire-engine/` architecture
 *
 * @param  {String} [root=projectRoot]
 * @return {Boolean}
 */
export const isDecoupledProject = (root = process.cwd()) => {
  return fs.existsSync(path.join(root, ENGINE_DIR_NAME, eleventyConfig))
}

/**
 * Resolve all Eleventy and project paths dynamically for a given `rootDir`
 * (defaults to `process.cwd()` at call time, never frozen at module import time).
 *
 * @param  {String} [rootDir=process.cwd()]
 * @return {Object}
 */
export function resolveProjectPaths(rootDir = process.cwd()) {
  const resolvedRoot = path.resolve(rootDir)
  const resolvedEleventyRoot = getEleventyRoot(resolvedRoot)
  const inputDir = path.join(resolvedRoot, 'content')
  const hasLocalComputedData = fs.existsSync(path.join(inputDir, '_computed'))

  return {
    projectRoot: resolvedRoot,
    eleventyRoot: resolvedEleventyRoot,
    isDecoupled: isDecoupledProject(resolvedRoot),
    config: path.join(resolvedEleventyRoot, '.eleventy.js'),
    input: 'content',
    output: '_site',
    epub: '_epub',
    data: hasLocalComputedData
      ? '_computed'
      : path.relative(inputDir, path.join(resolvedEleventyRoot, 'content', '_computed')),
    includes: path.relative(inputDir, path.join(resolvedEleventyRoot, '_includes')),
    layouts: path.relative(inputDir, path.join(resolvedEleventyRoot, '_layouts')),
    public: './public',
  }
}

export const eleventyRoot = getEleventyRoot(projectRoot)

export default {
  get config() { return resolveProjectPaths().config },
  input: 'content',
  output: '_site',
  epub: '_epub',
  get data() { return resolveProjectPaths().data },
  get includes() { return resolveProjectPaths().includes },
  get layouts() { return resolveProjectPaths().layouts },
  public: './public',
}
