import { JSDOM } from 'jsdom'
import chalkFactory from '#lib/chalk/index.js'
import filterOutputs from '../filter.js'
import truncate from '#lib/truncate/index.js'
import writer from './write.js'

const logger = chalkFactory('pdf:transform')

/**
 * A function to transform and write Eleventy content for pdf
 *
 * @param      {Object}  collections  Eleventy collections object
 * @param      {String}  content      Output content
 * @return     {Array}   The transformed content string
 */
export default async function (eleventyConfig, collections, content) {
  const pageTitle = eleventyConfig.getFilter('pageTitle')
  const slugify = eleventyConfig.getFilter('slugify')
  const citation = eleventyConfig.getFilter('citation')
  const citePage = eleventyConfig.getFilter('citePage')
  const formatCitation = eleventyConfig.getFilter('formatCitation')
  const { pdf: pdfConfig = {} } = eleventyConfig.globalData.config || {}
  const slugifyIds = eleventyConfig.getFilter('slugifyIds')

  const writeOutput = writer(eleventyConfig)

  const removeHTML = eleventyConfig.getFilter('removeHTML')

  /**
   * Truncated page or section title for footer (decoded plain text so JSDOM doesn't double-escape `&amp;amp;`)
   * @param  {Object} page
   * @return {String} Formatted page or section title
   */
  const formatTitle = ({ label, short_title: shortTitle, title }) => {
    const truncatedTitle = shortTitle || truncate(title, 35)
    const raw = removeHTML(pageTitle({ label, title: truncatedTitle }) || '')
    return raw
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, '\'')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
  }

  /**
   * Sets data attribute used for PDF footer
   * @see `_assets/styles/print.css`
   *
   * @param  {Object}       page     The page being transformed
   * @param  {HTMLElement}  element  HTML element on which to set data attributes
   * @param  {boolean}      generatePagedPDF Whether to generate a PDF for this webpage
   *
   *
   */
  const setDataAttributes = (page, element, generatePagedPDF) => {
    const { dataset } = element
    const { parentPage, layout } = page.data

    dataset.footerPageTitle = formatTitle(page.data)

    if (parentPage) {
      dataset.footerSectionTitle = formatTitle(parentPage.data)
    }

    if (!generatePagedPDF) {
      return
    }

    if (layout === 'cover') {
      logger.warn(`${page.data.page.inputPath} uses a \`cover\` layout, this will only appear in the full publication PDF`)
      return
    }

    dataset.pagePdf = true
  }

  /**
   * Transform relative internal page links into PDF section `#page-...` anchors
   * without corrupting empty hrefs, in-page `#fragment` links, or external/mailto/tel URLs.
   *
   * @param      {HTMLElement}  element
   */
  const transformRelativeLinks = (element) => {
    const nodes = element.querySelectorAll('a:not(.footnote-backref, .footnote-ref-anchor)')
    nodes.forEach((a) => {
      const url = a.getAttribute('href')
      if (!url || !url.trim()) return
      const trimmed = url.trim()
      if (trimmed.startsWith('#') || /^(https?|mailto|tel):/i.test(trimmed)) {
        return
      }

      const [pagePath, hashFragment] = trimmed.split('#')
      const normalizedPath = pagePath.replace(/^\/+|\/+$/g, '')
      if (!normalizedPath) {
        if (hashFragment) {
          a.setAttribute('href', `#${hashFragment}`)
        }
        return
      }
      const href = hashFragment
        ? `#${hashFragment}`
        : slugify(`page-${normalizedPath}`).replace(/^([^#])/, '#$1')

      a.setAttribute('href', href)
    })
    return element
  }

  /**
   * Prefix footnote hrefs and ids to guarantee unique references in PDF output
   *
   * @param {HTMLElement} element
   * @param {String} prefix
   */
  const prefixFootnotes = (element, prefix) => {
    const footnoteItems = element.querySelectorAll('.footnote-item')
    footnoteItems.forEach((item) => {
      const id = item.getAttribute('id')
      if (id) item.setAttribute('id', `${prefix}-${id}`)
    })
    const footnoteBackrefs = element.querySelectorAll('.footnote-backref')
    footnoteBackrefs.forEach((item) => {
      const href = item.getAttribute('href')
      if (href) item.setAttribute('href', `#${prefix}-${href.replace(/^#/, '')}`)
    })
    const footnoteRefAnchors = element.querySelectorAll('.footnote-ref-anchor')
    footnoteRefAnchors.forEach((item) => {
      const href = item.getAttribute('href')
      const id = item.getAttribute('id')
      if (href) item.setAttribute('href', `#${prefix}-${href.replace(/^#/, '')}`)
      if (id) item.setAttribute('id', `${prefix}-${id}`)
    })
  }

  /**
   * @function trimLeadingSeparator
   *
   * Trims the publication URL path from @src attribs and style background-image URLs

   * @param {Object} document JSDom `document` object of a section element
   */
  const trimLeadingSeparator = (document) => {
    const urlPath = eleventyConfig.globalData.publication?.pathname || '/'

    /**
     * This function removes either the deploy path or just the leading slash
     *
     * @example /foo/_assets/image.jpg -> _assets/image.jpg
     * @example /_assets/image.jpg -> _assets/image.jpg
     * @example Pass any other @src attributes (incl. `http(s)://..`)
     *
     * @todo Why does background-image carry the root asset path but no pathPrefix?
     */
    const trimDeployPathComponentOrSlash = (srcAttr) => {
      switch (true) {
        case srcAttr.startsWith(urlPath):
          return srcAttr.substr(urlPath.length)
        case srcAttr.startsWith('/'):
          return srcAttr.substr(1)
        default:
          return srcAttr
      }
    }

    document.querySelectorAll('[src]').forEach((asset) => {
      const src = asset.getAttribute('src')
      if (src) asset.setAttribute('src', trimDeployPathComponentOrSlash(src))
    })

    document.querySelectorAll('[style*="background-image"]').forEach((element) => {
      const match = element.style.backgroundImage.match(/[(](.*)[)]/)
      if (!match) return
      const backgroundImageUrl = match[1] || ''
      element.style.backgroundImage = `url('${trimDeployPathComponentOrSlash(backgroundImageUrl)}')`
    })
  }

  /**
   * @function normalizeCoverPageData
   *
   * @param {Object} pageData - page data object
   * @param {Object} pdfConfig - configuration for the pdf
   *
   * @return {Object} data formatted for the layout at _layouts/pdf-cover-pages.liquid
   */
  function normalizeCoverPageData (page, pdfConfig) {
    // NB: `id` must match the @id slug scheme in `base.11ty.js` so the cover pages have the same keys
    const accessURL = page.data.canonicalURL
    const contributors = page.data.pageContributors ?? []
    const copyright = page.data.publication?.copyright
    const id = `page-${slugify(page.data.pageData.url)}`

    // @todo Need license *text* per example

    const license = page.data.publication?.license?.name || ''

    // @todo replace date in mla citation
    /**
     * The function to do this in the app client code:
       function mlaDate(date) {
          const options = {
            month: 'long'
          }
          const monthNum = date.getMonth()
          let month
          if ([4, 5, 6].includes(monthNum)) {
            let dateString = date.toLocaleDateString('en-US', options)
            month = dateString.replace(/[^A-Za-z]+/, '')
          } else {
            month = (month === 8) ? 'Sept' : date.toLocaleDateString('en-US', options).slice(0, 3)
            month += '.'
          }
          const day = date.getDate()
          const year = date.getFullYear()
          return [day, month, year].join(' ')
        }
     *
     **/

    const formatMlaDate = (date = new Date()) => {
      const monthNames = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.']
      return `${date.getDate()} ${monthNames[date.getMonth()]} ${date.getFullYear()}`
    }

    const pageCiteData = citePage({ page, context: 'page', type: 'mla' })
    const accessedDate = formatMlaDate(new Date())
    const rawMla = formatCitation(
      { ...pageCiteData, accessed: accessedDate },
      { page, context: 'page', type: 'mla' }
    )
    const mla = String(rawMla || '')
      .replace(/<span[^>]*class="cite-current-date"[^>]*>[^<]*<\/span>/gi, accessedDate)
      .replace(/Accessed\s+DD\s+Mon\.\s+YYYY\.?/i, `Accessed ${accessedDate}.`)
    const pageCitations = {
      chicago: citation({ context: 'page', page, type: 'chicago' }),
      mla
    }
    const title = pageTitle({ ...page.data, label: '' })

    return {
      accessURL,
      citations: pageCitations,
      contributors,
      copyright,
      id,
      license,
      title
    }
  }

  /**
   * @function replaceAccordions
   *
   * @param {Element} element
   *
   * Replaces accordions in `Document` with section elements.
   *
   * Primarily this is a workaround for an issue where accordions that span PDF pages
   * trigger browser-internal summary default text to appear in PDFs.
   **/
  function replaceAccordions (element) {
    element.querySelectorAll('details.accordion-section').forEach((accordionSection) => {
      // Transfer accordion section's heading, content to a new `section` element
      const summary = accordionSection.querySelector('summary')
      const headingContent = summary ? summary.innerHTML : ''
      if (summary) summary.remove()

      const section = element.ownerDocument.createElement('section')
      section.classList.add('accordion-section')
      section.innerHTML = headingContent + accordionSection.innerHTML

      accordionSection.replaceWith(section)
    })
  }

  const pdfPages = collections.pdf.map(({ outputPath }) => outputPath)

  // Returning content allows subsequent transforms to process it unmodified
  if (!pdfPages.includes(this.outputPath)) return content

  const { document } = new JSDOM(content).window
  const mainElement = document.querySelector('main[data-output-path]')
  const pageIndex = pdfPages.findIndex((path) => path === this.outputPath)

  // Returning content allows subsequent transforms to process it unmodified
  if (!mainElement || pageIndex === -1) return content

  const currentPage = collections.pdf[pageIndex]
  const sectionElement = document.createElement('section')
  const pageId = mainElement.dataset.pageId

  const hasPagePDF = (currentPage.data.page_pdf_output === true) || (pdfConfig?.pagePDF?.output === true && currentPage.data.page_pdf_output !== false)
  const hasCoverPage = (currentPage.data.page_pdf_cover === true) || (pdfConfig?.pagePDF?.coverPage !== false && currentPage.data.page_pdf_cover !== false)

  sectionElement.innerHTML = mainElement.innerHTML

  for (const className of mainElement.classList) {
    sectionElement.classList.add(className)
  }

  setDataAttributes(currentPage, sectionElement, hasPagePDF)

  // set an id for anchor links to each section
  sectionElement.setAttribute('id', pageId)

  // transform relative links to anchor links
  transformRelativeLinks(sectionElement)

  // prefix footnote attributes to prevent duplicates
  prefixFootnotes(sectionElement, pageId)

  // Final cleanups: remove non-pdf content, web-only scripts, image leading slashes, slugify it all
  filterOutputs(sectionElement, 'pdf')
  sectionElement.querySelectorAll('script').forEach((el) => el.remove())
  trimLeadingSeparator(sectionElement)
  slugifyIds(sectionElement)
  replaceAccordions(sectionElement)

  collections.pdf[pageIndex].sectionElement = sectionElement.outerHTML

  const coverSlug = slugify(currentPage.data.pageData?.url || '')
  if (hasPagePDF && hasCoverPage && currentPage.data.layout !== 'cover' && coverSlug) {
    collections.pdf[pageIndex].coverPageData = normalizeCoverPageData(currentPage, pdfConfig)
  }

  /**
   * Once this transform has been called for each PDF page
   * every item in the collection will have `sectionContent`
   */
  if (collections.pdf.every(({ sectionElement }) => !!sectionElement)) {
    await writeOutput(collections.pdf)
  }

  // Return unmodified `content`
  return content
}
