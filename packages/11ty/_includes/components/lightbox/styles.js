import { html } from '#lib/common-tags/index.js'
import chalkFactory from '#lib/chalk/index.js'
import fs from 'fs'
import { getSassOptions } from '#lib/sass/index.js'
import path from 'node:path'
import * as sass from 'sass'

const logger = chalkFactory('lightbox:styles')

/**
 * Lightbox Styles Tag
 *
 * @param      {Object}  eleventyConfig
 * @return     {Function} 11ty component returning a slotted `style` tag
 */
export default function (eleventyConfig) {
  const plainLightboxPath = path.resolve('content/_assets/styles/components/q-lightbox.css')
  const lightboxStylesPath = path.resolve('content/_assets/styles/components/q-lightbox.scss')

  let lightboxCSS = { css: '' }

  if (fs.existsSync(plainLightboxPath)) {
    lightboxCSS = { css: fs.readFileSync(plainLightboxPath, 'utf8') }
  } else if (!fs.existsSync(lightboxStylesPath)) {
    logger.warn(`q-lightbox component styles were not found at ${lightboxStylesPath}, this may cause the lightbox to behave unexpectedly.`)
  } else {
    lightboxCSS = sass.compile(lightboxStylesPath, getSassOptions())
  }

  return function () {
    if (!lightboxCSS) return

    return html`
      <style slot="lightbox-styles">
        ${lightboxCSS.css}
      </style>
    `
  }
}
