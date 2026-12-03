// F36: a new Text widget stores no text; "Some text." is the editor's placeholder, drawn while the
// line is empty. Typing into it gives only what was typed, and the site never shows it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { parseHTML } from 'linkedom';
import { loadContent } from '../src/cli/content.mjs';
import { setEditable } from '../src/render/helpers.js';
import { checkContent } from '../src/render/validate.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { PLACEHOLDER, isBlankBody, isStoredPlaceholder } from '../src/render/text.js';
import { readBody, renderEditing } from '../src/editor/rich.js';
import { SITE_A } from './fixtures/index.mjs';

// preview-edit.js reaches the editor's .svelte.js state: compiled as in preview-keys.test.mjs
register(
  'data:text/javascript,' +
    encodeURIComponent(`
    import { readFile } from 'node:fs/promises';
    import { fileURLToPath } from 'node:url';
    import { compileModule } from '${import.meta.resolve('svelte/compiler')}';
    export async function load(url, context, next) {
      if (!url.endsWith('.svelte.js')) return next(url, context);
      const file = fileURLToPath(url);
      const { js } = compileModule(await readFile(file, 'utf8'), { filename: file, generate: 'client' });
      return { format: 'module', source: js.code, shortCircuit: true };
    }`),
  import.meta.url,
);
globalThis.Element ??= class {};
globalThis.document ??= {};
const { createEdit } = await import('../src/editor/preview-edit.js');

const content = loadContent(SITE_A);
const ids = new Set();
const added = () => newWidget('text', ids);
const page = (widget) =>
  renderSections(content, { id: 'x' }, 'pages/x/index.json', [newSection(ids, [widget])]);

test('a new Text widget stores no text, and is a valid page', () => {
  const w = added();
  assert.ok(isBlankBody(w.body));
  assert.doesNotMatch(JSON.stringify(w), /Some text/);
  const doc = { version: 1, kind: 'page', id: 'pag-t036', sections: [newSection(ids, [w])] };
  assert.deepEqual(checkContent('pages/x/index.json', doc), []);
});

test('the editor draws the placeholder; the site never has it', () => {
  const w = added();
  setEditable(true);
  try {
    assert.match(page(w), new RegExp(`data-placeholder="${PLACEHOLDER}"`));
    // drawn by CSS from the attribute, never as text the user could keep
    assert.doesNotMatch(page(w).replace(/data-placeholder="[^"]*"/g, ''), /Some text/);
  } finally {
    setEditable(false);
  }
  const site = page(w);
  assert.doesNotMatch(site, /Some text|data-placeholder/);
  // a Text with words never has one, in either mode
  const typed = { ...w, body: [{ style: 'paragraph', text: [{ t: 'PAKKETTEN' }] }] };
  setEditable(true);
  try {
    assert.doesNotMatch(page(typed), /data-placeholder/);
  } finally {
    setEditable(false);
  }
});

test('typing into the empty line gives only what was typed (the placeholder is not text)', () => {
  const { document } = parseHTML('<!doctype html><html><body><div id="r"></div></body></html>');
  const root = document.getElementById('r');
  renderEditing(root, added().body);
  const line = root.querySelector('[data-line]');
  assert.equal(line.getAttribute('data-placeholder'), PLACEHOLDER);
  assert.equal(line.textContent, '', 'no text in the line: the caret has nothing to land behind');
  // the browser's typing: the line's <br> is replaced by the letters
  line.textContent = 'PAKKETTEN';
  assert.deepEqual(readBody(root), [{ style: 'paragraph', text: [{ t: 'PAKKETTEN' }] }]);
  // deleted again: the placeholder comes back with the next render
  renderEditing(root, readBody(root).slice(0, 0));
  assert.equal(root.querySelector('[data-line]').getAttribute('data-placeholder'), PLACEHOLDER);
});

test('a widget made before (the default stored as text): editing it selects it all', () => {
  const old = [{ style: 'paragraph', text: [{ t: 'Some text.' }] }];
  assert.ok(isStoredPlaceholder(old));
  // typed words, a second line, a bold run or a link are not the default
  for (const body of [
    [{ style: 'paragraph', text: [{ t: 'Some text. More' }] }],
    [{ style: 'title', text: [{ t: 'Some text.' }] }],
    [{ style: 'paragraph', text: [{ t: 'Some text.', marks: ['b'] }] }],
    [...old, { style: 'paragraph', text: [] }],
    [],
  ])
    assert.ok(!isStoredPlaceholder(body), JSON.stringify(body));

  // pick it and type (the preview's key path: editWidget): its text ends up selected
  const { document } = parseHTML(
    '<!doctype html><html><body><div data-widget="wdg-1"><div id="r" data-edit="p#/sections/0/widgets/0/body" data-edit-inline data-edit-type="rich"></div></div></body></html>',
  );
  globalThis.CSS ??= { escape: (s) => String(s) };
  const root = document.getElementById('r');
  const picked = [];
  const sel = { setBaseAndExtent: (...a) => picked.push(a) };
  const edit = createEdit({
    store: { get: () => old },
    emit: () => {},
    clicks: () => 'arrange',
    reveal: () => {},
    markApplied: () => {},
  });
  edit.connect({ querySelector: (q) => document.querySelector(q) }, { getSelection: () => sel });
  assert.ok(edit.editWidget('wdg-1'));
  const [an, ao, fn, fo] = picked.at(-1);
  assert.equal(an.textContent, 'Some text.');
  assert.equal(ao, 0);
  assert.equal(fn, an, 'one text node');
  assert.equal(fo, 'Some text.'.length, 'from its start to its end');
  assert.ok(root.isConnected);
});
