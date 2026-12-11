// One field system: Field.svelte is the only place a label + control (+ hint / tip) group is made.
// No component writes its own .field / .field__label markup, or a label row of its own look (a label
// margin, a dot, a reset beside a label): they use Field's slots (children, actions, labelContent,
// tip, reset). Motion fields use Field too (motion-field-unify.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = svelteNames()
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const others = sources.filter(([f]) => f !== 'fields/Field.svelte');
const editor = read('src/editor/styles/editor.scss');
// the markup part of a component (its <style> block is checked separately)
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');

test('no component but Field makes a .field group or a .field__label row', () => {
  for (const [f, s] of others) {
    const m = markup(s);
    assert.doesNotMatch(m, /class="[^"]*(?<![\w-])field(?![\w-])[^"]*"/, `${f}: class="field"`);
    assert.doesNotMatch(m, /class=\{\[[^\]]*['"]field['"]/, `${f}: class={['field', …]}`);
    // #46: the label inside an image or source card is the same .field__label
    if (f === 'sources/SourceField.svelte') return;
    assert.doesNotMatch(m, /class="[^"]*\bfield__label\b/, `${f}: class="field__label"`);
    assert.doesNotMatch(m, /['"]field__label['"]/, `${f}: 'field__label'`);
    assert.doesNotMatch(m, /class="[^"]*\btf__(?:name|lead)\b/, `${f}: a label part`);
  }
});

test('no component styles a label row of its own: its margin, its dot, a reset beside it', () => {
  for (const [f, s] of others) {
    // (the Scroll backdrop's off state only dims its labels' colour: .bd--off :global(:is(.field__label, …)))
    const css = (s.match(/<style[\s\S]*?<\/style>/) || [''])[0].replace(
      /\.scroll-backdrop--off :global\([^{]*\{/g,
      '',
    );
    // a rule for .field / .field__label itself (a :global one as well); .field__input and .field__hint stay
    assert.doesNotMatch(
      css,
      /\.field(?:__label|__lead|__name)?\s*[{,]/,
      `${f}: a .field / .field__label rule`,
    );
    // (a place for a Field inside its parent, :global(.field) { justify-self }, is the parent's layout)
  }
  // the pieces that were each one's own copy of the label row
  for (const gone of [
    '.hreset',
    '.color-element__role.is-unsaved',
    '.widget-layout__scale-label',
    '.media-uses',
    '.entrance-curtain__ease',
  ]) {
    const rule = new RegExp(gone.replace(/\./g, '\\.') + '(?![\\w-])\\s*[{,>]');
    assert.doesNotMatch(editor, rule, `editor.scss: ${gone}`);
    for (const [f, t] of sources) assert.doesNotMatch(t, rule, `${f}: ${gone}`);
  }
});

test('Field owns the label row: the gap, the dot, the focus colour, and the slots a caller fills', () => {
  const field = read(DIR + 'fields/Field.svelte');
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
  // #46: the field is a flex column; its one gap spaces label, control, help and error
  assert.match(editor, /\.field \{[^}]*display: flex;\s*flex-direction: column;\s*gap: var\(--gap-label\);/);
  assert.doesNotMatch(editor, /\.field__label \{[^}]*margin-bottom/);
  assert.match(editor, /\.field\.is-unsaved \.field__label::after/);
  assert.match(editor, /\.field:focus-within > \.field__label/);
  // one dot, one place: nothing else shows it by a class of its own
  assert.doesNotMatch(editor, /\.color-element__role[^{,]*\.field__label::after/);
});

test('a label row of a Field is made in one place: .field__label is defined once', () => {
  assert.equal(editor.match(/^\.field > \.field__label \{/gm)?.length, 1);
  assert.equal(editor.match(/^\.field__label \{/gm)?.length ?? 0, 0);
});
