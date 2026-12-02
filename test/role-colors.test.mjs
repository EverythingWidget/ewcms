// Role colors: the old "color theme" name is gone, except CHANGELOG history and the
// check problems that name the new keys for a leftover colorThemes / colorTheme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContent } from '../src/render/validate.js';
import { leftoverRoleColorsProblems } from '../src/render/colors.js';
import { sectionClass } from '../src/render/layout/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.cache', 'mocks']);
const SKIP_FILES = new Set(['CHANGELOG.md', 'package-lock.json']);
const EXTS = new Set(['.js', '.mjs', '.svelte', '.scss', '.css', '.md', '.json', '.html']);

const PHRASE = /color themes?/i;
const IDENT = /(?<![A-Za-z])colorTheme(?:s)?(?![A-Za-z])/;
const CLASS = /(?<![A-Za-z0-9_])ct-(?:lightest|light|accent|darkest|dark|\$\{|<name>)/;
const ID = /#color-themes|id=["']color-themes["']|color-themes\.js|ColorThemePicker/;

const GONE_THEMES = leftoverRoleColorsProblems({ colorThemes: {} })[0];
const GONE_NAME = leftoverRoleColorsProblems({ colorTheme: 'darkest' })[0];

function allowed(line) {
  return (
    line.includes('"colorThemes" is gone: it is "roleColors" now') ||
    line.includes('"colorTheme" is gone: it is "roleColorsName" now') ||
    line.includes('d.colorThemes') ||
    line.includes('d.colorTheme') ||
    line.includes('s.colorThemes') ||
    line.includes('s.colorTheme') ||
    line.includes("k === 'colorThemes'") ||
    line.includes("k === 'colorTheme'")
  );
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (name.isDirectory()) {
      if (SKIP_DIRS.has(name.name)) continue;
      if (name.name === 'mocks' && dir.endsWith('sandbox')) continue;
      walk(join(dir, name.name), out);
      continue;
    }
    if (SKIP_FILES.has(name.name)) continue;
    const ext = name.name.includes('.') ? name.name.slice(name.name.lastIndexOf('.')) : '';
    if (!EXTS.has(ext) && name.name !== 'README.md') continue;
    out.push(join(dir, name.name));
  }
  return out;
}

test('no leftover "color theme" / colorTheme / ct- outside CHANGELOG and the check error messages', () => {
  const hits = [];
  for (const file of walk(ROOT)) {
    const rel = relative(ROOT, file);
    if (rel === 'CHANGELOG.md' || rel === 'test/role-colors.test.mjs') continue;
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const [i, line] of text.split(/\n/).entries()) {
      if (allowed(line)) continue;
      if (PHRASE.test(line) || IDENT.test(line) || CLASS.test(line) || ID.test(line))
        hits.push(`${rel}:${i + 1}: ${line.trim()}`);
    }
  }
  assert.deepEqual(hits, []);
});

test('ewcms check errors on leftover colorThemes / colorTheme and names the new keys', () => {
  assert.match(GONE_THEMES, /"colorThemes" is gone: it is "roleColors" now/);
  assert.match(GONE_NAME, /"colorTheme" is gone: it is "roleColorsName" now/);
  assert.deepEqual(
    checkContent('theme.json', { version: 1, colorThemes: { dark: { text: 5 } } }),
    [GONE_THEMES],
  );
  assert.deepEqual(checkContent('theme.json', { version: 1, colorTheme: 'darkest' }), [GONE_NAME]);
  // theme.json "color" (brand / theme-color / scheme) is not this rename
  assert.deepEqual(
    checkContent('theme.json', { version: 1, color: { themeColor: '#050505', scheme: 'dark' } }),
    [],
  );
  const page = (section) => ({
    version: 1,
    kind: 'page',
    id: 'pg-rcl1',
    sections: [{ id: 's-rcl1', widgets: [], ...section }],
  });
  assert.deepEqual(checkContent('pages/x/index.json', page({ colorTheme: 'light' })), [
    `section 1: ${GONE_NAME}`,
  ]);
  assert.deepEqual(
    checkContent('header.json', { version: 1, header: [], colorTheme: 'dark' }),
    [GONE_NAME],
  );
});

test('a leftover colorTheme is not read: the class comes only from roleColorsName', () => {
  assert.equal(sectionClass({ colorTheme: 'light' }), 'sec');
  assert.equal(sectionClass({ roleColorsName: 'light' }), 'sec rc-light');
});

const COLOUR = /\bcolours?\b/i;
const COLOUR_SCAN = new Set([
  'docs/COLORS.md',
  'docs/building-blocks.md',
]);

test('no leftover "colour" in src comments and the color docs, and no "color theme" outside leftover-key errors', () => {
  const hits = [];
  for (const file of walk(ROOT)) {
    const rel = relative(ROOT, file);
    if (rel === 'CHANGELOG.md' || rel === 'test/role-colors.test.mjs') continue;
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const scanColour = rel.startsWith('src/') || COLOUR_SCAN.has(rel);
    for (const [i, line] of text.split(/\n/).entries()) {
      if (allowed(line)) continue;
      if (scanColour && COLOUR.test(line)) hits.push(`${rel}:${i + 1}: ${line.trim()}`);
    }
  }
  assert.deepEqual(hits, []);
});
