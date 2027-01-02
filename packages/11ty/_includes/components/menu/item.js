/**
 * Renders a menu item
 *
 * @param      {Object}  eleventyConfig
 * @param      {Object}  params
 * @property      {Object}  data Page data
 * @property      {String}  title Page title
 * @property      {String}  url Page url
 */
export default function (eleventyConfig) {
  const pageTitle = eleventyConfig.getFilter('pageTitle')

  return function (params) {
    const { currentURL, page } = params
    const { data, url } = page
    const { label, layout, title } = data

    const titleText = pageTitle({ label, title })
    /**
     * Check if item is a reference to a built page or just a heading
     * @type {Boolean}
     */
    const isPage = !!layout
    const isCurrent = currentURL === url
    return isPage
      ? `<a href="${url}" class="${isCurrent ? 'active' : ''}"${isCurrent ? ' aria-current="page"' : ''}>${titleText}</a>`
      : titleText
  }
}
