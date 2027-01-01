import checkFormat from '#plugins/collections/filters/output.js'

/**
 * Check if a page-level PDF download link of `type` ('header' or 'footer')
 * should be rendered for the current page.
 *
 * @param  {Object} config             `config.pdf` object from Quire globalData
 * @param  {Array<String>|String} outputs  Page frontmatter `outputs` setting
 * @param  {Boolean} frontmatterSetting    Page frontmatter `page_pdf_output` setting
 * @param  {String} [type='header']    Access link location ('header' | 'footer')
 * @return {Boolean}
 */
export function checkPagePDF (config, outputs, frontmatterSetting, type = 'header') {
  if (!checkFormat('pdf', { data: { outputs } })) {
    return false
  }

  const accessLinks = config?.pagePDF?.accessLinks
  if (!Array.isArray(accessLinks) || accessLinks.find((al) => al?.[type] === true) === undefined) {
    return false
  }

  return (config?.pagePDF?.output === true && frontmatterSetting !== false) || frontmatterSetting === true
}
