import { simpleGit } from 'simple-git'

/**
 * SimpleGit configuration
 * @see https://github.com/steveukx/git-js#configuration
 */
/**
 * Create an isolated SimpleGit instance scoped to `baseDir` so callers never
 * mutate a shared process-wide working directory or output handler.
 *
 * @param  {String} [baseDir=process.cwd()]
 * @return {SimpleGit}
 */
export function createGit(baseDir = process.cwd()) {
  return simpleGit({
    baseDir,
    binary: 'git',
    maxConcurrentProcesses: 6,
    trimmed: false,
  })
}

/**
 * Configured SimpleGit instance (default fallback)
 * @see https://github.com/steveukx/git-js#api
 *
 * @type  {SimpleGit}
 */
const git = createGit()

export default git
