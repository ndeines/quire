/**
 * Built-in baseline defaults for `content/_data/config.yaml`.
 *
 * Deep-merged with user-provided `config.yaml` in `globalData` so legacy books
 * whose `config.yaml` predates newer Quire engine sections (such as `epub`, `pdf`,
 * `accordion`, `figures`, or `searchEnabled`) continue building cleanly after
 * upgrading `.quire-engine/`.
 */
export const DEFAULT_CONFIG = {
  accessibilityMetadata: {
    accessibilitySummary: '',
    accessMode: ['textual', 'visual'],
    accessModeSufficient: ['textual,visual', 'textual'],
    accessibilityFeature: ['structuralNavigation'],
    accessibilityHazard: ['none']
  },
  accordion: {
    controls: 'arrow',
    copyButton: {
      ariaLabel: 'Copy page section link to clipboard',
      successText: 'Copied page section link to clipboard',
      symbol: '§'
    },
    globalControls: {
      collapseText: 'Collapse All',
      expandText: 'Expand All'
    }
  },
  analytics: {
    googleId: ''
  },
  bibliography: {
    displayOnPage: true,
    displayShort: true,
    heading: 'Bibliography'
  },
  bylineFormat: 'name-title',
  citations: {
    divider: ', ',
    popupStyle: 'text'
  },
  entryPage: {
    sideBySide: false,
    objectLinkText: 'View in Collection'
  },
  epub: {
    defaultCoverImage: 'static-cover.jpg',
    outputDir: '_epub'
  },
  figures: {
    assetDir: '/_assets/',
    defaultLabel: 'Figure',
    enableModal: true,
    imageDir: '/_assets/images'
  },
  licenseIcons: true,
  localization: {
    defaultLocale: 'en-us'
  },
  menuType: 'full',
  navigation: {
    nextButtonText: 'Next',
    prevButtonText: 'Back'
  },
  pageTitle: {
    labelDivider: '. '
  },
  pdf: {
    filename: 'publication',
    outputDir: '/_assets/downloads',
    pagePDF: {
      accessLinks: [
        { header: true, label: 'PDF' },
        { footer: true, label: 'Download this page' }
      ],
      coverPage: true,
      output: false
    },
    publicationPDF: {
      output: true
    }
  },
  ref: {
    sequenceTransition: 30
  },
  searchEnabled: true,
  tableOfContents: {
    contributorDivider: ' — '
  }
}

/**
 * Recursively merge `defaults` into `target` without overwriting explicitly
 * provided values (including `false`, `0`, `''`, or arrays).
 * Null or undefined values in `target` for plain-object sections fall back to defaults.
 *
 * @param  {Object} defaults
 * @param  {Object} target
 * @return {Object}
 */
export function mergeConfigDefaults (defaults, target) {
  if (!target || typeof target !== 'object' || Array.isArray(target)) {
    return structuredClone(defaults)
  }

  const merged = { ...target }

  for (const [key, defaultVal] of Object.entries(defaults)) {
    const userVal = merged[key]
    const defaultIsPlainObject =
      defaultVal !== null && typeof defaultVal === 'object' && !Array.isArray(defaultVal)

    if (userVal === undefined) {
      merged[key] = structuredClone(defaultVal)
    } else if (defaultIsPlainObject) {
      if (userVal === null) {
        merged[key] = structuredClone(defaultVal)
      } else if (typeof userVal === 'object' && !Array.isArray(userVal)) {
        merged[key] = mergeConfigDefaults(defaultVal, userVal)
      }
    }
  }

  return merged
}
