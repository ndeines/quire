import chalkFactory from '#lib/chalk/index.js'
import escape from 'html-escape'

const logger = chalkFactory('figure:image:element')

/**
 * Renders an image
 *
 * @param      {Object}  eleventyConfig  eleventy configuration
 * @param      {Object}  figure          The figure object
 *
 * @return     {String}  An HTML <img> element, `<canvas-panel>` or `<image-service>` web components
 */
export default function (eleventyConfig) {
  const canvasPanel = eleventyConfig.getFilter('canvasPanel')
  const imageService = eleventyConfig.getFilter('imageService')
  const imageSequence = eleventyConfig.getFilter('figureImageSequence')
  const imageTag = eleventyConfig.getFilter('imageTag')

  const missingImageFallback = (figure) => {
    const detail = figure.src ? ` ("${figure.src}")` : ''
    logger.error(
      `Unable to render figure "${figure.id}"${detail}: source image was not processed or could not be found in "content/_assets/images/".`
    )
    return `<div class="q-figure__missing-image" role="note">Missing image for figure "${escape(String(figure.id ?? ''))}"${figure.src ? `: ${escape(String(figure.src))}` : ''}</div>`
  }

  return function (figure, options) {
    const {
      alt,
      derivatives,
      isCanvas,
      isImageService,
      isSequence,
      staticInlineFigureImage,
      lazyLoading
    } = figure

    const { interactive, preset, lightbox } = options

    if (preset) {
      figure.preset = preset
    }

    switch (true) {
      case isSequence && interactive:
        return imageSequence(figure, options)

      case isCanvas && interactive:
        return canvasPanel(figure)

      case isImageService && interactive:
        return imageService(figure)

      case isSequence && !interactive && staticInlineFigureImage:
      case isCanvas && !interactive && staticInlineFigureImage:
      case isImageService && !interactive && staticInlineFigureImage:
      case !lightbox && Boolean(staticInlineFigureImage): {
        if (!derivatives?.staticInlineFigureImage?.paths) {
          return missingImageFallback(figure)
        }
        const { paths, dimensions } = derivatives.staticInlineFigureImage
        const { height, width } = dimensions ?? {}

        // Choose media path based on whether path will be loaded as-is or processed by 11ty
        const src = lightbox ? paths.absolute : paths.internal

        return imageTag({
          alt,
          height,
          isStatic: lightbox ? !interactive : true,
          lazyLoading,
          lightbox,
          src,
          width
        })
      }

      default: {
        const full = derivatives?.full
        if (!full?.paths) {
          return missingImageFallback(figure)
        }
        const { paths } = full

        return imageTag({ ...figure, lightbox, src: paths.absolute })
      }
    }
  }
}
