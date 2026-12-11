// One switch: Switch.svelte is the only place an on/off switch is made (a checkbox drawn as a
// track), with its look. No component writes switch markup (class="switch", role="switch") or
// gives it rules. Behaviour: switch.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = svelteNames()
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const others = sources.filter(([f]) => f !== 'controls/Switch.svelte');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (s) => (s.match(/<style[\s\S]*?<\/style>/) || [''])[0].replace(/^\s*\/\/.*$/gm, '');

test('no component but Switch makes switch markup', () => {
  for (const [f, s] of others) {
    const m = markup(s);
    assert.doesNotMatch(m, /<input[^>]*role="switch"/, `${f}: role="switch"`);
    assert.doesNotMatch(m, /class="[^"]*\bswitch\b/, `${f}: class="switch"`);
    assert.doesNotMatch(m, /class=\{\[[^\]]*['"]switch\b/, `${f}: class={['switch']}`);
  }
});

test('no .switch rules outside Switch: not in editor.scss, not in a component', () => {
  for (const [f, css] of [
    ['editor.scss', read('src/editor/styles/editor.scss').replace(/^\s*\/\/.*$/gm, '')],
    ...others.map(([f, s]) => [f, styles(s)]),
  ]) {
    assert.doesNotMatch(css, /\.switch\b/, `${f}: a .switch rule`);
  }
  assert.match(styles(read(DIR + 'controls/Switch.svelte')), /:global\(\.switch\)/);
});

test('the Switch props: checked, onchange, label, labelledby, title, disabled, onfocus, class', () => {
  const s = read(DIR + 'controls/Switch.svelte');
  const props = s.match(/let \{([^}]*)\} = \$props\(\)/)[1];
  for (const p of ['checked', 'onchange', 'label', 'labelledby', 'title', 'disabled', 'onfocus']) {
    assert.match(props, new RegExp(`\\b${p}\\b`), p);
  }
  assert.match(props, /class: cls/);
  assert.match(s, /type="checkbox"\s+role="switch"/);
});

test('every switch is a Switch, with a name (label or labelledby)', () => {
  const uses = {
    'fields/Field.svelte': 1, // type="boolean"
    'content/HeaderPart.svelte': 1, // CTA
    'widgets/WidgetLayout.svelte': 1, // Shrink to fit
    'animations/MotionGroups.svelte': 1, // Custom
    'content/ScrollBackdrop.svelte': 1, // Show the backdrop
    'widgets/WidgetSource.svelte': 1, // Main widget
  };
  for (const [f, n] of Object.entries(uses)) {
    const m = markup(read(DIR + f));
    assert.match(m, /import Switch from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Switch\.svelte'/, f);
    const tags = m.match(/<Switch\b[^>]*>/g) || [];
    assert.equal(tags.length, n, `${f}: ${n} <Switch>`);
    for (const t of tags)
      assert.match(t, /(?:\{label\}|\blabel=|\blabelledby=)/, `${f}: ${t} has no name`);
  }
  // the Field boolean takes its name from the field's label
  assert.match(read(DIR + 'fields/Field.svelte'), /<Switch \{label\}/);
});

test('no other component is given a switch: no checkbox used as one', () => {
  for (const [f, s] of others) {
    const m = markup(s);
    // a plain checkbox beside a sentence (PublishDialog's Save first) is a form checkbox
    if (f === 'dialogs/PublishDialog.svelte') continue;
    assert.doesNotMatch(m, /type="checkbox"/, `${f}: a checkbox`);
  }
});
