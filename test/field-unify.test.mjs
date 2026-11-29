// One field system: Field.svelte is the only place a label + control (+ hint / tip) group is made.
// No component writes its own .tf / .tf__label markup, or a label row of its own look (a label
// margin, a dot, a reset beside a label): they use Field's slots (children, actions, labelContent,
// tip, reset). The Motion chrome (.f__top / .f__label) is another job and is not checked here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = readdirSync(DIR)
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const others = sources.filter(([f]) => f !== 'Field.svelte');
const editor = read('src/editor/styles/editor.scss');
// the markup part of a component (its <style> block is checked separately)
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');

test('no component but Field makes a .tf group or a .tf__label row', () => {
  for (const [f, s] of others) {
    const m = markup(s);
    assert.doesNotMatch(m, /class="[^"]*\btf\b[^"]*"/, `${f}: class="tf"`);
    assert.doesNotMatch(m, /class=\{\[[^\]]*['"]tf['"]/, `${f}: class={['tf', …]}`);
    assert.doesNotMatch(m, /class="[^"]*\btf__label\b/, `${f}: class="tf__label"`);
    assert.doesNotMatch(m, /['"]tf__label['"]/, `${f}: 'tf__label'`);
    assert.doesNotMatch(m, /class="[^"]*\btf__(?:name|lead)\b/, `${f}: a label part`);
  }
});

test('no component styles a label row of its own: its margin, its dot, a reset beside it', () => {
  for (const [f, s] of others) {
    // (the Scroll backdrop's off state only dims its labels' colour: .bd--off :global(:is(.tf__label, …)))
    const css = (s.match(/<style[\s\S]*?<\/style>/) || [''])[0].replace(
      /\.bd--off :global\([^{]*\{/g,
      '',
    );
    // a rule for .tf / .tf__label itself (a :global one as well); .tf__input and .tf__hint stay
    assert.doesNotMatch(
      css,
      /\.tf(?:__label|__lead|__name)?\s*[{,]/,
      `${f}: a .tf / .tf__label rule`,
    );
    // (a place for a Field inside its parent, :global(.tf) { justify-self }, is the parent's layout)
  }
  // the pieces that were each one's own copy of the label row
  for (const gone of [
    '.hreset',
    '.crole.is-unsaved',
    '.wl__scale-label',
    '.media-uses',
    '.entrance__ease',
  ]) {
    const rule = new RegExp(gone.replace(/\./g, '\\.') + '(?![\\w-])\\s*[{,>]');
    assert.doesNotMatch(editor, rule, `editor.scss: ${gone}`);
    for (const [f, t] of sources) assert.doesNotMatch(t, rule, `${f}: ${gone}`);
  }
});

test('Field owns the label row: the gap, the dot, the focus colour, and the slots a caller fills', () => {
  const field = read(DIR + 'Field.svelte');
  for (const prop of [
    'children',
    'actions',
    'labelContent',
    'labelId',
    'labelFor',
    'wrap',
    'tip',
    'reset',
    'unsaved',
  ]) {
    assert.match(field, new RegExp(`\\b${prop}\\b`), `Field: ${prop}`);
  }
  assert.match(field, /\{@render actions\?\.\(\)\}/);
  assert.match(editor, /\.tf__label \{[^}]*margin-bottom: var\(--gap-label\);/);
  assert.match(editor, /\.tf\.is-unsaved > \.tf__label::after/);
  assert.match(editor, /\.tf:focus-within > \.tf__label/);
  // one dot, one place: nothing else shows it by a class of its own
  assert.doesNotMatch(editor, /\.crole[^{,]*\.tf__label::after/);
});

test('a label row of a Field is made in one place: .tf__label is defined once', () => {
  assert.equal(editor.match(/^\.tf__label \{/gm)?.length, 1);
});
