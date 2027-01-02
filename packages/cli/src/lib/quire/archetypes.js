import fs from 'fs-extra'
import path from 'node:path'
import yaml from 'js-yaml'

export const ARCHETYPES = ['blank', 'monograph', 'catalogue', 'demo']

/**
 * Sharp-verified valid 16x16 neutral slate PNG (base64) used as a clean, zero-branding
 * cover and sample figure placeholder so EPUB, OpenGraph, and validate work out of the box.
 */
export const PLACEHOLDER_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGN49OIDSYhhVMOohuGrAQADs7off3cyqwAAAABJRU5ErkJggg=='

/**
 * Convert a human-readable string into a safe lowercase hyphenated slug
 *
 * @param  {String} value
 * @param  {String} fallback
 * @return {String}
 */
export function slugifyName(value, fallback = 'my-publication') {
  const slug = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || fallback
}

/**
 * Split a full name string into { id, first_name, last_name }
 *
 * @param  {String} authorName
 * @return {Object}
 */
export function parseAuthorName(authorName) {
  const trimmed = String(authorName || '').trim()
  if (!trimmed) {
    return {
      first_name: 'Author',
      id: 'author',
      last_name: 'Name'
    }
  }
  const parts = trimmed.split(/\s+/)
  const firstName = parts[0]
  const lastName = parts.length > 1 ? parts.slice(1).join(' ') : ''
  const rawId = parts.length > 1
    ? `${firstName[0]}${lastName}`
    : firstName
  return {
    first_name: firstName,
    id: slugifyName(rawId, 'author').replace(/-/g, ''),
    last_name: lastName || firstName
  }
}

/**
 * Safely quote a string value for YAML output
 *
 * @param  {String} value
 * @return {String}
 */
function yamlString(value) {
  return JSON.stringify(String(value ?? ''))
}

/**
 * Build a clean, properly quoted publication.yaml string with Essentials first
 */
function buildPublicationYaml({ author, subtitle, title }) {
  const contributor = parseAuthorName(author)
  const today = new Date().toISOString().slice(0, 10)
  const year = today.slice(0, 4)
  const authorDisplay = contributor.last_name && contributor.last_name !== contributor.first_name
    ? `${contributor.first_name} ${contributor.last_name}`
    : contributor.first_name

  return [
    '# ==============================================================================',
    '# Publication Metadata (publication.yaml)',
    '# ==============================================================================',
    '',
    '# --- Essentials ---------------------------------------------------------------',
    `title: ${yamlString(title || 'My Quire Publication')}`,
    `subtitle: ${yamlString(subtitle || '')}`,
    'url: "http://localhost:8080"',
    `pub_date: ${today}`,
    'language: "en"',
    'pub_type: "book" # book | journal-periodical | other',
    '',
    'description:',
    '  one_line:',
    `  full: ${yamlString(subtitle || `${title || 'My Quire Publication'} — a digital publication built with Quire.`)}`,
    '',
    'contributor:',
    `  - id: ${yamlString(contributor.id)}`,
    '    type: "primary"',
    `    first_name: ${yamlString(contributor.first_name)}`,
    `    last_name: ${yamlString(contributor.last_name)}`,
    '    title:',
    '    affiliation:',
    '    bio:',
    '    url:',
    '    image:',
    '',
    '# --- Publisher, Copyright & License -------------------------------------------',
    'publisher:',
    `  - name: ${yamlString(authorDisplay)}`,
    '    location: ""',
    '    url:',
    '    logo:',
    '',
    `copyright: ${yamlString(`© ${year} ${authorDisplay}`)}`,
    '',
    'license:',
    '  name: "Creative Commons Attribution 4.0 International License"',
    '  abbreviation: "CC BY"',
    '  url: "https://creativecommons.org/licenses/by/4.0/"',
    '  scope: "full" # full | text-only | some-exceptions',
    '',
    '# --- Optional Metadata, Formats & Links ---------------------------------------',
    'reading_line:',
    'short_title:',
    'contributor_as_it_appears:',
    '',
    'identifier:',
    '  isbn:',
    '',
    'resource_link:',
    '  - type: "other-format"',
    '    name: "PDF"',
    '    media_type: "application/pdf"',
    '    link_relation: "alternate"',
    '    url: "/_assets/downloads/publication.pdf"',
    '  - type: "other-format"',
    '    name: "EPUB"',
    '    media_type: "application/epub+zip"',
    '    link_relation: "alternate"',
    '    url: "/_assets/downloads/publication.epub"',
    '  - type: "footer-link"',
    '    name: "About"',
    '    link_relation: "about"',
    '    url: "/about/"',
    '',
    'subject:',
    '  - type: "keyword"',
    '    name: "digital publication"',
    '',
    'revision_history:',
    '  - date:',
    '    summary:',
    '',
    'repository_url:',
    'promo_image: "cover-placeholder.png"',
    ''
  ].join('\n')
}

/**
 * Strip Getty/New Deal demo prose and demo images while keeping all structural
 * Quire files (pdf-epub-*.md, contents.md, bibliography.md, contributors.md,
 * config.yaml, layout.yaml, favicon.ico, fonts, javascript, styles).
 */
function stripDemoContent(projectPath) {
  const contentDir = path.join(projectPath, 'content')
  const removals = [
    path.join(contentDir, 'intro.md'),
    path.join(contentDir, 'essay.md'),
    path.join(contentDir, 'catalogue'),
    path.join(contentDir, '_data', 'mapdata.geojson'),
    path.join(contentDir, '_assets', 'tables'),
    path.join(contentDir, '_assets', 'images', 'figures'),
    path.join(contentDir, '_assets', 'images', 'contributors'),
    path.join(contentDir, '_assets', 'images', 'cover-background.jpg'),
    path.join(contentDir, '_assets', 'images', 'static-cover.jpg'),
    path.join(contentDir, '_assets', 'images', 'logo-getty.png')
  ]

  for (const target of removals) {
    if (fs.existsSync(target)) {
      fs.removeSync(target)
    }
  }

  fs.ensureDirSync(path.join(contentDir, '_assets', 'images', 'figures'))
  fs.writeFileSync(
    path.join(contentDir, '_assets', 'images', 'cover-placeholder.png'),
    Buffer.from(PLACEHOLDER_PNG_BASE64, 'base64')
  )

  // Point epub.defaultCoverImage in config.yaml to the neutral cover placeholder
  const configPath = path.join(contentDir, '_data', 'config.yaml')
  if (fs.existsSync(configPath)) {
    const rawConfig = fs.readFileSync(configPath, 'utf8')
    const updatedConfig = rawConfig.replace(
      /defaultCoverImage:\s*['"]?static-cover\.jpg['"]?/,
      'defaultCoverImage: \'cover-placeholder.png\''
    )
    fs.writeFileSync(configPath, updatedConfig)
  }
}

/**
 * Apply an opinionated publication archetype (`blank`, `monograph`, `catalogue`, `demo`)
 * to a newly scaffolded Quire project.
 *
 * @param  {String} projectPath
 * @param  {Object} options
 * @param  {String} [options.template='demo']
 * @param  {String} [options.title]
 * @param  {String} [options.subtitle]
 * @param  {String} [options.author]
 */
export function applyArchetype(projectPath, options = {}) {
  const template = (options.template || 'demo').toLowerCase()
  if (!ARCHETYPES.includes(template)) {
    throw new Error(
      `Unknown template "${options.template}". Valid templates are: ${ARCHETYPES.join(', ')}.`
    )
  }

  const contentDir = path.join(projectPath, 'content')
  const dataDir = path.join(contentDir, '_data')

  if (template === 'demo') {
    // Optionally update title/subtitle/author in demo publication.yaml if flags were provided
    if (options.title || options.subtitle || options.author) {
      const pubPath = path.join(dataDir, 'publication.yaml')
      if (fs.existsSync(pubPath)) {
        const doc = yaml.load(fs.readFileSync(pubPath, 'utf8')) || {}
        if (options.title) doc.title = options.title
        if (options.subtitle) doc.subtitle = options.subtitle
        if (options.author) {
          const parsed = parseAuthorName(options.author)
          if (Array.isArray(doc.contributor) && doc.contributor.length > 0) {
            doc.contributor[0] = {
              ...doc.contributor[0],
              first_name: parsed.first_name,
              last_name: parsed.last_name,
            }
            if (doc.contributor[0].full_name) {
              doc.contributor[0].full_name = options.author.trim()
            }
          } else {
            doc.contributor = [
              {
                id: parsed.id,
                type: 'primary',
                first_name: parsed.first_name,
                last_name: parsed.last_name,
              }
            ]
          }
        }
        fs.writeFileSync(pubPath, yaml.dump(doc, { lineWidth: -1 }))
      }
    }
    return
  }

  const title = options.title || 'My Quire Publication'
  const subtitle = options.subtitle || ''
  const author = options.author || 'Author Name'
  const contributor = parseAuthorName(author)

  stripDemoContent(projectPath)

  // Write clean publication.yaml
  fs.writeFileSync(
    path.join(dataDir, 'publication.yaml'),
    buildPublicationYaml({ author, subtitle, title })
  )

  // Write clean cover page (index.md)
  fs.writeFileSync(
    path.join(contentDir, 'index.md'),
    [
      '---',
      'title: "Cover"',
      'layout: cover',
      'order: 1',
      'menu: false',
      'toc: false',
      'image: ""',
      'outputs:',
      '  - html',
      '  - pdf',
      '---',
      '',
      subtitle || `Welcome to *${title}*. Edit \`content/index.md\` to customize this introduction.`,
      ''
    ].join('\n')
  )

  // Write clean about.md
  fs.writeFileSync(
    path.join(contentDir, 'about.md'),
    [
      '---',
      'title: "About"',
      'layout: page',
      'order: 503',
      'outputs:',
      '  - html',
      '---',
      '',
      `*${title}* is a digital publication built with [Quire](https://quire.getty.edu/).`,
      '',
      'Edit `content/about.md` to add acknowledgments, colophon details, or publisher information.',
      ''
    ].join('\n')
  )

  // Default empty data files (overridden by monograph/catalogue below)
  let figuresData = 'figure_list: []\n'
  let objectsData = [
    'object_filters: []',
    'object_card: []',
    'object_display_order: []',
    'object_list: []',
    ''
  ].join('\n')
  let referencesData = 'entries: []\n'

  if (template === 'blank') {
    fs.writeFileSync(
      path.join(contentDir, 'chapter-1.md'),
      [
        '---',
        'title: "Chapter 1"',
        'layout: page',
        'order: 10',
        '---',
        '',
        'Start writing your publication here. Run `quire add page` to add more pages.',
        ''
      ].join('\n')
    )
  }

  if (template === 'monograph') {
    referencesData = [
      'entries:',
      '  - id: "Sample 2024"',
      '    full: "Doe, Jane. *Foundations of Digital Publishing*. Los Angeles: Sample University Press, 2024."',
      ''
    ].join('\n')

    fs.writeFileSync(
      path.join(contentDir, 'essay-1.md'),
      [
        '---',
        'title: "Introduction"',
        'layout: essay',
        'order: 10',
        'contributor:',
        `  - id: ${yamlString(contributor.id)}`,
        '---',
        '',
        'Write your opening essay here. You can include inline scholarly citations ({% cite \'Sample 2024\' \'12\' %}) and footnotes.[^1]',
        '',
        '{% backmatter %}',
        '',
        '## Notes',
        '',
        '[^1]: Footnotes added here automatically link from the text above and appear in web, PDF, and EPUB outputs.',
        '',
        '{% endbackmatter %}',
        ''
      ].join('\n')
    )
  }

  if (template === 'catalogue') {
    const currentYear = new Date().getFullYear()
    fs.writeFileSync(
      path.join(contentDir, '_assets', 'images', 'figures', 'sample-work.png'),
      Buffer.from(PLACEHOLDER_PNG_BASE64, 'base64')
    )

    figuresData = [
      'figure_list:',
      '  - id: "cat-1"',
      '    label: "Cat. 1"',
      '    src: "figures/sample-work.png"',
      '    caption: "Sample Artwork, placeholder image."',
      '    credit: "Replace with your collection credit line"',
      '    alt: "Placeholder artwork image"',
      '    zoom: false',
      ''
    ].join('\n')

    objectsData = [
      'object_filters:',
      '  - artist',
      '  - year',
      'object_card:',
      '  - thumbnail',
      '  - title',
      '  - artist',
      '  - year',
      'object_display_order:',
      '  - artist',
      '  - year',
      '  - medium',
      '  - dimensions',
      '  - location',
      'object_list:',
      '  - id: "1"',
      '    title: "Untitled Study"',
      '    artist: "Sample Artist"',
      `    year: ${currentYear}`,
      '    medium: "Archival pigment print"',
      '    dimensions: "40 × 50 cm"',
      '    location: "Collection Name"',
      '    figure:',
      '      - id: "cat-1"',
      ''
    ].join('\n')

    fs.writeFileSync(
      path.join(contentDir, 'intro.md'),
      [
        '---',
        'title: "Curatorial Introduction"',
        'layout: essay',
        'order: 10',
        'contributor:',
        `  - id: ${yamlString(contributor.id)}`,
        '---',
        '',
        `Introduce the exhibition or collection in *${title}*. Run \`quire add artwork\` to add more catalogue entries.`,
        ''
      ].join('\n')
    )

    fs.ensureDirSync(path.join(contentDir, 'catalogue'))
    fs.writeFileSync(
      path.join(contentDir, 'catalogue', 'index.md'),
      [
        '---',
        'title: "Catalogue"',
        'layout: objects-page',
        'order: 100',
        'search: false',
        '---',
        ''
      ].join('\n')
    )
    fs.writeFileSync(
      path.join(contentDir, 'catalogue', '1.md'),
      [
        '---',
        'label: "Cat. 1"',
        'title: "Untitled Study"',
        'layout: entry',
        'order: 101',
        'presentation: side-by-side',
        'object:',
        '  - id: "1"',
        '---',
        '',
        'Add curatorial commentary for this catalogue entry here.',
        ''
      ].join('\n')
    )
  }

  const starterThemeYaml = [
    '# ==============================================================================',
    '# Design & Print Theme (theme.yaml) — Optional, Upgrade-Safe Styling',
    '# ==============================================================================',
    '# Uncomment any option below to customize colors, fonts, reading width, or print',
    '# margins without touching SCSS files. Values here survive "quire update".',
    '',
    'colors:',
    '  # accent: "#8c2d19"',
    '  # background: "#ffffff"',
    '  # secondary_background: "#f7f5f2"',
    '  # text: "#222222"',
    '  # navbar: "#ffffff"',
    '  # navbar_text: "#222222"',
    '  # menu: "#1f1f1f"',
    '  # menu_text: "#ffffff"',
    '  # cover_start: "#203647"',
    '  # cover_end: "#4d6d82"',
    '',
    'typography:',
    '  # google_fonts_url: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;700&family=Source+Sans+3:wght@400;600&display=swap"',
    '  # local_fonts: # Drop .woff2 files into content/_assets/fonts/ and declare them here:',
    '  #   - family: "My Foundry Serif"',
    '  #     src: "fonts/my-foundry-regular.woff2"',
    '  #     weight: 400',
    '  #     style: "normal"',
    '  # body_font: "\'Source Sans 3\', sans-serif"',
    '  # heading_font: "\'Cormorant Garamond\', serif"',
    '  # base_font_size: "17px"',
    '  # line_height: 1.65',
    '',
    'layout:',
    '  # content_max_width: "760px"',
    '',
    'print:',
    '  # width: "8.5in"',
    '  # height: "11in"',
    '  # bleed: "0.125in"',
    '  # crop_marks: "none" # none | crop | cross | crop cross',
    '  # top_margin: "0.75in"',
    '  # bottom_margin: "0.875in"',
    '  # inner_margin: "1in"',
    '  # outer_margin: "0.75in"',
    '  # base_font_size: "9pt"',
    ''
  ].join('\n')

  fs.writeFileSync(path.join(dataDir, 'figures.yaml'), figuresData)
  fs.writeFileSync(path.join(dataDir, 'objects.yaml'), objectsData)
  fs.writeFileSync(path.join(dataDir, 'references.yaml'), referencesData)
  fs.writeFileSync(path.join(dataDir, 'theme.yaml'), starterThemeYaml)
}
