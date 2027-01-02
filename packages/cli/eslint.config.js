import globals from 'globals'
import js from '@eslint/js'

/**
 * ESLint flat configuration for @thegetty/quire-cli
 * @see https://eslint.org/docs/latest/use/configure/configuration-files
 */
export default [
  {
    ignores: [
      '**/quire/versions/**'
    ]
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.es2021,
        ...globals.nodeBuiltin
      }
    },
    rules: {
      'linebreak-style': ['error', 'unix'],
      'no-console': 'off',
      'no-unused-vars': [
        'warn',
        {
          args: 'none',
          ignoreRestSiblings: true
        }
      ],
      quotes: ['error', 'single', { allowTemplateLiterals: true }],
      semi: ['error', 'never'],
      'sort-imports': [
        'warn',
        {
          allowSeparatedGroups: false,
          ignoreCase: false,
          ignoreDeclarationSort: false,
          ignoreMemberSort: false,
          memberSyntaxSortOrder: ['none', 'all', 'multiple', 'single']
        }
      ]
    }
  }
]
