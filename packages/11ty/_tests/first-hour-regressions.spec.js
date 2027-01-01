import test from 'ava'
import figureImageElement from '../_includes/components/figure/image/element.js'
import contributorsShortcode from '../_plugins/shortcodes/contributors.js'
import getContributor from '../_plugins/filters/getContributor.js'
import FigureMedia from '../_plugins/figures/figureMedia/index.js'

test('contributors shortcode gracefully skips unresolved contributor IDs without throwing', (t) => {
  const eleventyConfig = {
    globalData: {
      config: { bylineFormat: 'name-title' },
      publication: {
        contributor: [
          { id: 'evasquez', first_name: 'Elena', last_name: 'Vasquez', type: 'primary' }
        ]
      }
    },
    getFilter (name) {
      const filters = {
        contributorBio: () => '',
        fullname: (c) => `${c.first_name} ${c.last_name}`,
        getContributor: (item) => getContributor(eleventyConfig, item),
        initials: (c) => `${c.first_name[0]}${c.last_name[0]}`,
        markdownify: (s) => s,
        slugify: (s) => s,
        sortContributors: (list) => list
      }
      return filters[name]
    }
  }

  const renderContributors = contributorsShortcode(eleventyConfig)
  let output
  t.notThrows(() => {
    output = renderContributors({
      context: [{ id: 'jkeller' }, { id: 'evasquez' }],
      format: 'string'
    })
  })

  t.regex(output, /Elena Vasquez/)
})

test('figure image element renders graceful fallback when derivatives are missing', (t) => {
  const eleventyConfig = {
    getFilter () {
      return () => ''
    }
  }
  const renderImage = figureImageElement(eleventyConfig)

  let inlineOutput
  t.notThrows(() => {
    inlineOutput = renderImage(
      {
        id: 'cat-3',
        src: 'missing.jpg',
        derivatives: {},
        staticInlineFigureImage: true
      },
      { interactive: false, lightbox: false }
    )
  })
  t.regex(inlineOutput, /q-figure__missing-image/)
  t.regex(inlineOutput, /cat-3/)

  let defaultOutput
  t.notThrows(() => {
    defaultOutput = renderImage(
      {
        id: 'cat-4',
        src: 'missing2.jpg',
        derivatives: {}
      },
      { interactive: false, lightbox: true }
    )
  })
  t.regex(defaultOutput, /q-figure__missing-image/)
  t.regex(defaultOutput, /cat-4/)
})

test('FigureMedia.validateImageForTiling returns early when dimensions are missing', (t) => {
  const iiifConfig = {
    baseURI: 'http://localhost:8080',
    dirs: { imagesDir: '/_assets/images', inputRoot: 'content', outputPath: 'iiif' },
    formats: [{ input: ['.jpg'], output: '.jpg' }],
    manifestFileName: 'manifest.json',
    tileSize: 256
  }
  const media = new FigureMedia(iiifConfig, () => ({}), {
    id: 'missing-fig',
    src: 'missing.jpg',
    zoom: true
  })

  // width & height are undefined when sharp failed to read a missing file
  t.notThrows(() => media.validateImageForTiling())
  t.false(media.dimensionsValidForTiling)
})
