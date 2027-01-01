import EleventyVitePlugin from '@11ty/eleventy-plugin-vite'
import copy from 'rollup-plugin-copy'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Use Vite to bundle JavaScript
 * @see https://github.com/11ty/eleventy-plugin-vite
 *
 * Runs Vite as Middleware in the Eleventy Dev Server
 * Runs Vite build to postprocess the Eleventy build output
 *
 * @param {Object} eleventyConfig
 * @param {Object} globalData
 */
export default function (eleventyConfig, { directoryConfig, publication }) {
  const { pathname } = publication
  const { inputDir, outputDir, publicDir } = directoryConfig
  const engineDir = directoryConfig.engineDir || fileURLToPath(new URL('../../', import.meta.url))
  const enginePkgPath = path.join(engineDir, 'package.json')
  const engineNodeModules = path.join(engineDir, 'node_modules')
  const isDecoupledEngine = path.resolve(engineDir) !== path.resolve(process.cwd()) && fs.existsSync(engineNodeModules)

  const vitePlugins = []
  if (isDecoupledEngine) {
    vitePlugins.push({
      name: 'quire-engine-node-modules',
      async resolveId (source, importer, options) {
        if (
          !source ||
          source.startsWith('.') ||
          source.startsWith('/') ||
          source.startsWith('\0') ||
          /^https?:\/\//i.test(source)
        ) {
          return null
        }
        const defaultResolved = await this.resolve(source, importer, { ...options, skipSelf: true })
        if (defaultResolved) return defaultResolved
        return this.resolve(source, enginePkgPath, { ...options, skipSelf: true })
      }
    })
  }

  eleventyConfig.addPlugin(EleventyVitePlugin, {
    tempFolderName: '.11ty-vite',
    viteOptions: {
      publicDir: publicDir ? path.resolve(publicDir) : false,
      plugins: vitePlugins,
      /**
       * @see https://vitejs.dev/config/#build-options
       */
      root: outputDir,
      base: pathname,
      resolve: {
        alias: pathname === '/' ? {} : { [pathname]: '/' }
      },
      build: {
        assetsDir: '_assets',
        chunkSizeWarningLimit: 1500,
        emptyOutDir: process.env.ELEVENTY_ENV !== 'production',
        manifest: true,
        mode: 'production',
        outDir: outputDir,
        rollupOptions: {
          external: ['../../../_search/pagefind.js'],
          output: {
            assetFileNames: ({ name, originalFileName }) => {
              const fullFilePathSegments = (originalFileName ?? name).split('/').slice(0, -1)
              let filePath = '_assets/';
              ['_assets', 'node_modules'].forEach((assetDir) => {
                if (fullFilePathSegments.includes(assetDir)) {
                  filePath +=
                    fullFilePathSegments
                      .slice(fullFilePathSegments.indexOf(assetDir) + 1)
                      .join('/') + '/'
                }
              })
              return `${filePath}[name][extname]`
            }
          },
          plugins: [
            copy({
              hook: 'writeBundle',
              targets: [
                {
                  src: 'public/*',
                  dest: outputDir
                },
                {
                  src: path.posix.join(inputDir, '_assets', 'images', '*'),
                  dest: path.posix.join(outputDir, '_assets', 'images')
                },
                {
                  src: path.posix.join(inputDir, '_assets', 'downloads', '*'),
                  dest: path.posix.join(outputDir, '_assets', 'downloads')
                },
                {
                  src: path.posix.join(inputDir, '_assets', 'fonts', '*'),
                  dest: path.posix.join(outputDir, '_assets', 'fonts')
                }
              ]
            })
          ]
        },
        sourcemap: true
      },
      /**
       * Configure style pre-procssing
       * @see https://vite.dev/config/shared-options#css-preprocessoroptions
       * @see https://sass-lang.com/documentation/js-api/interfaces/options/
       */
      css: {
        preprocessorOptions: {
          scss: {
            api: 'modern-compiler',
            loadPaths: [path.resolve('node_modules'), engineNodeModules],
            quietDeps: true,
            silenceDeprecations: [
              'color-functions',
              'global-builtin',
              'if-function',
              'import'
            ]
          }
        }
      },
      /**
       * Set to false to prevent Vite from clearing the terminal screen
       * and have Vite logging messages rendered alongside Eleventy output.
       */
      clearScreen: false,
      /**
       * @see https://vitejs.dev/config/#server-host
       */
      server: {
        fs: {
          allow: [process.cwd(), engineDir]
        },
        hmr: {
          overlay: false
        },
        middlewareMode: true,
        mode: 'development'
      }
    }
  })
}
