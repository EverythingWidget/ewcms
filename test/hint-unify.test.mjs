// One note: Hint.svelte is the only place a hint, a warning or an error line is made, with its
// size, colours and box. No component writes class="hint" markup or a .hint rule, and the old
// one-off warning looks are gone. Behaviour: hint.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = readdirSync(DIR)
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const others = sources.filter(([f]) => f !== 'Hint.svelte');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (s) =>
  (s.match(/<style[\s\S]*?<\/style>/) || [''])[0]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

test('no component but Hint makes hint markup', () => {
  for (const [f, s] of others) {
    const m = markup(s);
    assert.doesNotMatch(m, /class="(?:[^"]* )?hint(?![\w-])/, `${f}: class="hint…"`);
    assert.doesNotMatch(
      m,
      /class=\{\[[^\]]*['"](?:[^'"]* )?hint(?![\w-])/,
      `${f}: class={['hint…']}`,
    );
  }
});

test('no .hint rules outside Hint: not in editor.scss, not in a component', () => {
  for (const [f, css] of [
    ['editor.scss', read('src/editor/styles/editor.scss').replace(/^\s*\/\/.*$/gm, '')],
    ...others.map(([f, s]) => [f, styles(s)]),
  ]) {
    assert.doesNotMatch(css, /\.hint\b/, `${f}: a .hint rule`);
  }
  assert.match(styles(read(DIR + 'Hint.svelte')), /:global\(:where\(\.hint\)\)/);
});

test('the old one-off warning looks are gone', () => {
  const GONE = [
    'redir__warn',
    'bs__note',
    'pub-hint',
    'ph__warn',
    'tf__hint',
    'hint small',
    'class="error"',
  ];
  for (const [f, s] of sources) {
    for (const g of GONE) assert.ok(!s.includes(g), `${f}: ${g}`);
  }
  // the tones that took their place
  const tone = (f) => [...read(DIR + f).matchAll(/<Hint[^>]*\btone="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(tone('RedirectSettings.svelte'), ['warn']);
  assert.deepEqual(tone('PageHead.svelte'), ['warn']);
  assert.deepEqual(tone('WidgetSource.svelte'), []); // its field error is ErrorRow
  assert.deepEqual(tone('PublishModal.svelte'), ['error', 'error', 'error']);
});

test('Hint has one size and the tones default, warn and error, with their roles', () => {
  const s = read(DIR + 'Hint.svelte');
  const props = s.match(/let \{([^}]*)\} = \$props\(\)/)[1];
  assert.doesNotMatch(props, /\bsmall\b/);
  for (const p of ['tone', 'flush', 'class: cls', 'children']) assert.match(props, new RegExp(p));
  assert.match(s, /'warn' \? 'status' : tone === 'error' \? 'alert' : undefined/);
  // 11px on 16px lines, the same for every tone
  assert.match(styles(s), /\.hint \{[^}]*font-size: var\(--fs-sm\);[^}]*line-height: 16px;/);
  for (const [f, src] of others) {
    for (const m of markup(src).matchAll(/<Hint\b[^>]*>/g)) {
      assert.doesNotMatch(m[0], /\bsmall\b/, `${f}: ${m[0]}`);
      const tone = m[0].match(/\btone="(\w+)"/)?.[1];
      assert.ok(!tone || ['warn', 'error'].includes(tone), `${f}: tone ${tone}`);
    }
  }
});
