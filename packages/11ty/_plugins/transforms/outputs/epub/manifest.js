/* eslint-disable camelcase */

import chalkFactory from '#lib/chalk/index.js'
import path from 'node:path'

const logger = chalkFactory('_plugins:epub:manifest')

/**
 * Returns publication.yaml data as JSON for the EPUB generation library
 *
 * @param  {Object} publication
 * @return {Object}
 */
export default (eleventyConfig) => {
  const getFigureMedia = eleventyConfig.getFilter('getFigureMedia')
  const removeHTML = eleventyConfig.getFilter('removeHTML')
  const sortByKeys = eleventyConfig.getFilter('sortByKeys')

  const { assets, readingOrder } = eleventyConfig.globalData.epub

  const {
    contributor,
    copyright,
    description,
    identifier,
    isbn,
    language,
    pub_date: pubDate,
    publisher,
    publishers,
    reading_line: readingLineSnake,
    readingLine: readingLineCamel,
    subtitle,
    title = ''
  } = eleventyConfig.globalData.publication || {}
  const resolvedIsbn = identifier?.isbn || isbn
  const resolvedPublishers = publisher || publishers
  const readingLine = readingLineSnake || readingLineCamel
  const { accessibilityMetadata } = eleventyConfig.globalData.config || {}

  /**
   * Contributor name, filtered by type
   */
  const contributors = (type) => {
    if (!contributor) return
    const contributors = contributor.filter((item) => item.type === type)

    return contributors.map(({ first_name, full_name, last_name, role }) => {
      const name = full_name || `${first_name} ${last_name}`
      const item = {
        name,
        role: `${role || 'aut'}`
      }

      if (last_name && first_name) {
        item['file-as'] = `${last_name}, ${first_name}`
      }

      return item
    })
  }

  const cover = () => {
    const promoFigure = getFigureMedia('promo-image')
    const epubDefaultImage = getFigureMedia('epub-default')

    // Use the internal path to align disk file paths correctly
    const coverPath =
      promoFigure?.derivatives?.full?.paths?.internal ||
      epubDefaultImage?.derivatives?.full?.paths?.internal
    if (!coverPath) {
      logger.error('Epub requires a cover image defined in publication.promo_image or config.epub.defaultCoverImage.')
      return
    }

    // Remove leading absolute pathing so it works correctly in epub package
    const relative = path.posix.relative('/', coverPath)
    return relative
  }

  /**
   * Comma-separated list of publisher names and locations
   * @return {String}
   */
  const publisherNameAndLocations = () => {
    if (!resolvedPublishers) return
    return resolvedPublishers.map(({ location, name }) => {
      return location ? `${name}, ${location}` : `${name}`
    })
  }

  /**
   * Paths to stylesheets
   * @todo determine path to stylesheet
   * @returns {Array} Paths to stylesheets
   */
  const stylesheets = () => {
    return [path.posix.join('_assets', 'epub.css')]
  }

  /**
   * Publication title, subtitle, and reading line
   */
  const pubTitle = () => {
    const safeTitle = String(title || '')
    const separator = safeTitle.match(/[.,:!?]$/) ? '' : ':'
    switch (true) {
      case !!subtitle && !!readingLine:
        return `${safeTitle}${separator} ${subtitle} ${readingLine}`
      case !!readingLine:
        return `${safeTitle} (${readingLine})`
      case !!subtitle:
        return `${safeTitle}${separator} ${subtitle}`
      default:
        return safeTitle
    }
  }

  /**
   * Collect resources for the publication
   */
  const resources = []
  for (const url of stylesheets()) {
    resources.push({
      url,
      encodingFormat: 'text/css'
    })
  }

  const coverUrl = cover()
  if (coverUrl) {
    resources.push({
      url: coverUrl,
      rel: 'cover-image'
    })
  }
  for (const asset of assets) {
    const item = { url: asset }
    resources.push(item)
  }

  const { full, one_line: oneLine } = description || {}
  const publicationDescription = full
    ? removeHTML(full).replace(/\r?\n|\r/g, ' ')
    : oneLine

  /**
   * Strip milliseconds from ISO date string (`.sss`)
   */
  const parsedPubDate = pubDate instanceof Date ? pubDate : new Date(pubDate)
  const pubDateWithoutMs = Number.isNaN(parsedPubDate.getTime())
    ? String(pubDate || '')
    : parsedPubDate.toISOString().replace(/\.\d{3}/, '')

  /**
   * Accessibility metadata with defaults per EPUB accessibility standards
   */
  const {
    accessibilitySummary = 'This publication meets baseline accessibility standards.',
    accessMode = ['textual', 'visual'],
    accessModeSufficient = ['textual,visual', 'textual'],
    accessibilityFeature = ['structuralNavigation'],
    accessibilityHazard = ['none']
  } = accessibilityMetadata || {}

  return {
    '@context': [
      'https://schema.org',
      'https://www.w3.org/ns/pub-context'
    ],
    accessibilitySummary,
    accessMode,
    accessModeSufficient,
    accessibilityFeature,
    accessibilityHazard,
    conformsTo: 'https://www.w3.org/TR/pub-manifest/',
    contributors: contributors('secondary'),
    creators: contributors('primary'),
    dateModified: pubDateWithoutMs,
    description: publicationDescription,
    id: resolvedIsbn,
    languages: language,
    publisher: publisherNameAndLocations(),
    readingOrder: readingOrder.sort(sortByKeys(['url'])),
    resources,
    rights: copyright,
    title: pubTitle(),
    type: 'Book'
  }
}
