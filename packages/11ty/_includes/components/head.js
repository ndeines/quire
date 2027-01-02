import escape from 'html-escape'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Resolve the canvas-panel entrypoint script in the publication's assets directory,
 * preferring the version-free `canvas-panel-web-components.js` and falling back to
 * legacy versioned filenames (`canvas-panel-web-components-*.js`) for older books.
 *
 * @param  {String} inputDir
 * @return {String}
 */
function resolveCanvasPanelScript (inputDir) {
  const fallback = 'canvas-panel-web-components-1.0.68.js'
  if (!inputDir) return fallback
  const appJsDir = path.resolve(inputDir, '_assets', 'javascript', 'application')
  try {
    if (fs.existsSync(path.join(appJsDir, 'canvas-panel-web-components.js'))) {
      return 'canvas-panel-web-components.js'
    }
    if (fs.existsSync(appJsDir)) {
      const legacy = fs.readdirSync(appJsDir)
        .filter((f) => /^canvas-panel-web-components-.*\.js$/.test(f))
        .sort()
        .pop()
      if (legacy) return legacy
    }
  } catch {
    // fall back to legacy default filename
  }
  return fallback
}

/**
 * Head Tag
 *
 * @param      {Object}  eleventyConfig
 */
export default function (eleventyConfig) {
  const analytics = eleventyConfig.getFilter('analytics')
  const dublinCore = eleventyConfig.getFilter('dublinCore')
  const jsonld = eleventyConfig.getFilter('jsonld')
  const opengraph = eleventyConfig.getFilter('opengraph')
  const removeHTML = eleventyConfig.getFilter('removeHTML')
  const themeStyles = eleventyConfig.getFilter('themeStyles')
  const twitterCard = eleventyConfig.getFilter('twitterCard')
  const pagefind = eleventyConfig.getFilter('pagefind')

  const { application, directoryConfig, publication } = eleventyConfig.globalData
  const canvasPanelScript = resolveCanvasPanelScript(directoryConfig?.inputDir)

  /**
   * @param  {Object} params The Whole Dang Data Object, from base.11ty.js
   */
  return function (page) {
    const { abstract, canonicalURL, cover, layout, needsCanvasPanel, title } = page
    const pageTitle = removeHTML(
      title ? `${title} | ${publication.title}` : publication.title
    )

    const description = publication.description?.full || publication.description?.one_line || ''

    const publisherLinks = (publication.publisher || [])
      .filter(({ url }) => url)
      .map(({ url }) => `<link rel="publisher" href="${url}">`)
      .join('\n')

    const contributorLinks = (publication.contributor || [])
      .filter(({ url }) => url)
      .map(({ url }) => `<link rel="author" href="${url}">`)
      .join('\n')

    const keywords = (publication.subject || [])
      .filter(({ type }) => type === 'keyword')
      .map(({ name }) => name)
      .join(', ')

    const repositoryUrl = publication.repository_url || publication.repositoryUrl
    const versionHistoryLink = repositoryUrl
      ? `<link rel="version-history" href="${repositoryUrl}">`
      : ''

    const canvasPanelTag = needsCanvasPanel === false
      ? ''
      : `<script src="/_assets/javascript/application/${canvasPanelScript}" type="module"></script>`

    return `
      <head>
        <meta charset="utf-8" />
        <meta http-equiv="X-UA-Compatible" content="IE=edge,chrome=1"/>
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <meta name="robots" content="index, follow"/>

        <meta name="generator" content="${application.name} ${application.version}" />

        <title>${pageTitle}</title>

        <meta name="description" content="${escape(description)}">
        <meta name="keywords" content="${escape(keywords)}">

        <link rel="canonical" href="${canonicalURL}">
        ${versionHistoryLink}

        ${canvasPanelTag}

        ${publisherLinks}

        ${contributorLinks}

        ${dublinCore()}

        ${opengraph({ page })}

        ${twitterCard({ abstract, cover, layout })}

        ${pagefind({ page, layout })}

        <script type="application/ld+json">${jsonld({ canonicalURL, page })}</script>

        <link rel="icon" href="/_assets/images/icons/favicon.ico" />

        ${themeStyles ? themeStyles() : ''}

        ${analytics()}
      </head>
    `
  }
}
