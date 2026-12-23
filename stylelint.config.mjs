// Stylelint: standard SCSS rules, relaxed where they fight the code's conventions.
// Prettier owns formatting. Editor files also get the local 4px-grid, text-color and
// raw-token rules (no hex or rgb()/hsl() colours, or px font sizes, outside _tokens.scss).
import local from './src/node/stylelint-editor-rules.mjs';
import { BLOCK_ALLOW } from './src/node/block-allow.mjs';

export default {
  extends: ['stylelint-config-standard-scss'],
  plugins: local,
  ignoreFiles: ['dist/**', '.generated/**', 'media/**', 'node_modules/**', 'public/**', 'src/editor/sandbox/mocks/**'],
  rules: {
    // blank lines and alpha notation are left to the author
    'rule-empty-line-before': null,
    'at-rule-empty-line-before': null,
    'comment-empty-line-before': null,
    'custom-property-empty-line-before': null,
    // an @include (styles/_mixins.scss) sits among a rule's declarations, no blank line after it
    'declaration-empty-line-before': null,
    'scss/double-slash-comment-empty-line-before': null,
    'alpha-value-notation': null,
    // keep SCSS nesting shallow
    'max-nesting-depth': 3,
    // Safari still needs -webkit-backdrop-filter and -webkit-user-select
    'property-no-vendor-prefix': null,
    // font names in SCSS variables (Menlo) look like keywords
    'value-keyword-case': ['lower', { ignoreKeywords: ['/^[A-Z]/'] }],
    // Svelte's :global()
    'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['global'] }],
    // BEM: block, block__elem, block--mod, block__elem--mod (lowercase, hyphenated)
    'selector-class-pattern': [
      '^[a-z][a-z0-9]*(-[a-z0-9]+)*(__[a-z0-9]+(-[a-z0-9]+)*)?(--[a-z0-9]+(-[a-z0-9]+)*)?$',
      { message: (s) => `Expected class "${s}" to be BEM (block__elem--mod)` },
    ],
  },
  overrides: [
    {
      files: ['**/*.svelte'],
      customSyntax: 'postcss-html',
    },
    {
      files: ['src/editor/**/*.{scss,svelte}'],
      ignoreFiles: ['src/editor/sandbox/**'],
      rules: {
        'local/grid-4px': true,
        'local/no-alpha-text-color': true,
        'local/no-raw-tokens': true,
        // a block is its component's file name; the leftovers are listed in src/node/block-allow.mjs
        'local/block-is-file-name': [true, { allow: BLOCK_ALLOW }],
      },
    },
  ],
};
