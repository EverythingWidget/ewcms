import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';

const root = fileURLToPath(new URL('../..', import.meta.url));
const self = fileURLToPath(import.meta.url);
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const DELETED = [
  '$z-preview',
  '$z-viewtoggle',
  '--ts-title-min',
  '--ts-heading-min',
  '--ts-paragraph-min',
  '--ts-label-min',
  '--ts-subheading-min',
  '--ts-statement-min',
  '--ts-small-min',
  '--gray-22',
  '--gray-31',
  '--gray-34',
  '--gray-6f',
  '--sand-200',
  '--white-a05',
  '--white-a06',
  '--white-a14',
  '--white-a18',
  '--white-a50',
  '--black-a18',
  '--red-300-a08',
  '--red-300-a25',
  '--sand-200-a35',
  '--shadow-pop',
  '--c-panel-bar',
  '--radius-xl',
  '--shade-45',
  '--shade-78',
  '--shade-80',
  '--shade-90',
  'pane__line',
  'is-ease-inactive',
  'entrance-curtain__ease',
  'is-individual',
  'field__pair',
  'grp',
];

const LIVE = {
  'src/client/styles/_tokens.scss': [
    '--ts-title',
    '--ts-title-lh',
    '--ts-title-tr',
    '--ts-heading',
    '--ts-small-lh',
    '--type-title-min',
    '$z-mmenu',
  ],
  'src/client/styles/_layout.scss': ['--ts-#{$style}', '--ts-#{$style}-lh', '--ts-#{$style}-tr'],
  'src/editor/styles/_tokens.scss': ['--shadow-pop-widget', '--shadow-pop-section', '--radius-2xl'],
  'src/editor/styles/editor.scss': ['.grp__title'],
  'default-site/theme/tokens.scss': ['--shade-15', '--shade-35', '--shade-40', '--shade-65'],
};

const EXT = /\.(scss|css|js|mjs|svelte|json|html|md)$/;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (EXT.test(e.name)) out.push(p);
  }
  return out;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const symbolRe = (name) => new RegExp(`(?<![\\w-])${escape(name)}(?![\\w-])`);

test('live layout, shadow, shade and group-title tokens stay defined', () => {
  for (const [file, names] of Object.entries(LIVE)) {
    const text = read(file);
    for (const name of names) assert.match(text, symbolRe(name), `${file} ${name}`);
  }
});

test('deleted tokens and editor classes are gone from src, default-site and test', () => {
  const files = ['src', 'default-site', 'test'].flatMap((dir) => walk(path.join(root, dir)));
  const hits = [];
  for (const file of files) {
    if (file === self) continue;
    const text = fs.readFileSync(file, 'utf8');
    const rel = path.relative(root, file);
    for (const name of DELETED) if (symbolRe(name).test(text)) hits.push(`${rel}: ${name}`);
  }
  assert.deepEqual(hits, []);
});

test('client, editor and default-site token files still compile', () => {
  const client = sass.compile(path.join(root, 'src/client/styles/_tokens.scss')).css;
  assert.match(client, /--ts-title:/);
  assert.doesNotMatch(client, /--ts-title-min:/);
  const editor = sass.compile(path.join(root, 'src/editor/styles/_tokens.scss')).css;
  assert.match(editor, /--shadow-pop-widget:/);
  assert.doesNotMatch(editor, /--shadow-pop:/);
  const site = sass.compileString("@use 'tokens';", {
    loadPaths: [path.join(root, 'default-site/theme')],
    importers: [
      {
        findFileUrl: (u) =>
          u.startsWith('site-core/')
            ? new URL(`../../src/client/styles/_${u.slice(10)}.scss`, import.meta.url)
            : null,
      },
    ],
  }).css;
  assert.match(site, /--shade-15:/);
  assert.doesNotMatch(site, /--shade-45:/);
});
