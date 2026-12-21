/**
 * ESLint (bun run lint): JS recommended + Svelte recommended (Svelte 5 runes, a11y), with
 * browser or Node globals per folder. No style rules: Prettier formats (eslint-config-prettier).
 */
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  { ignores: ['**/dist/', '**/.generated/', 'media/', 'node_modules/', 'sandbox/mocks/'] },
  js.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    rules: {
      // _unused arguments are fine (callbacks with a fixed signature)
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
  // The site, its templates, the editor and its mock sandbox run in the browser.
  {
    files: [
      'src/**/*.{js,svelte}',
      'src/**/*.svelte.js',
      'sandbox/**/*.{js,svelte}',
      '**/widgets/*/client.js',
    ],
    languageOptions: { globals: { ...globals.browser, __SITE_CONTENT_ROOT__: 'readonly' } },
    rules: { 'no-console': ['warn', { allow: ['warn', 'error'] }] },
  },
  // Cloudflare Pages Functions: a worker (fetch, Request, Response, console).
  {
    files: ['src/functions/contact.js', 'default-site/functions/**/*.js', 'worker/**/*.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  // The CLI, build scripts, the Vite plugin and preset, and the tests run in Node.
  {
    files: [
      'scripts/**/*.{js,mjs}',
      '.cursor/skills/*/scripts/**/*.mjs',
      'src/editor/server/**/*.mjs',
      'src/functions/**/*.mjs',
      'src/cli/**/*.mjs',
      'test/**/*.{js,mjs}',
      'bin/**/*.mjs',
      'default-site/**/*.mjs',
      '*.config.js',
      '*.config.mjs',
      'eslint.config.js',
      'vite.js',
      'index.js',
    ],
    languageOptions: { globals: globals.node },
  },
];
