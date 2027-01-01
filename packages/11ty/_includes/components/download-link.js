import { checkPagePDF } from '#lib/pdf/checkPagePdf.js'
import { oneLine } from '#lib/common-tags/index.js'
import chalkFactory from '#lib/chalk/index.js'
import path from 'node:path'

// eslint-disable-next-line no-unused-vars
const logger = chalkFactory('shortcode:footer-dl')

/**
 * Handles logic about whether a footer d/l link appears at all and renders a link
 *
 * @param  {String} key 11ty page.key data
 * @param  {String} outputs
 * @property  {String} link_relation The value of the anchor tag 'rel' property
 * @property  {String} media_type The value of the anchor tag 'type' property
 * @property  {String} name The link text
 * @property  {String} url
 * @param  {Array<String>} classes
 *
 * @return {String}  anchor tag
 */
export default function (eleventyConfig) {
  const slugify = eleventyConfig.getFilter('slugify')
  const pdfConfig = eleventyConfig.globalData.config.pdf

  return function (params) {
    const { key, outputs, page_pdf_output: pagePDFOutput, type } = params

    if (!checkPagePDF(pdfConfig, outputs, pagePDFOutput, type)) {
      return ''
    }

    const text = pdfConfig.pagePDF.accessLinks.find((al) => al[type] === true).label
    const href = path.join(pdfConfig.outputDir, `${pdfConfig.filename}-${slugify(key)}.pdf`)

    return oneLine`
      <div class="quire-download ${type === 'footer' ? 'quire-download-footer-link' : ''}" data-outputs-exclude="epub,pdf">
        <a class="quire-download__link" href="${href}" download><span>${text}</span><svg class="quire-download__link__icon"><use xlink:href="#download-icon"></use></svg></a>
      </div>
    `
  }
}
