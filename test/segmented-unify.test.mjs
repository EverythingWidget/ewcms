// One segmented control: SegmentedControl.svelte is the only place a joined group of buttons (a
// value picker: .segmented-control, or the icon variant .segmented-control__hset) is made, with its look and its keys. No component
// writes seg / hset markup or gives the group a look of its own. Behaviour: segmented-control.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = svelteNames()
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const others = sources.filter(([f]) => f !== 'controls/SegmentedControl.svelte');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (s) => (s.match(/<style[\s\S]*?<\/style>/) || [''])[0];

test('no component but SegmentedControl makes seg / hset markup', () => {
  for (const [f, s] of others) {
    const m = markup(s);
    assert.doesNotMatch(m, /class="[^"]*\b(?:seg|hset)(?:__btn)?\b/, `${f}: class="segmented-control…"`);
    assert.doesNotMatch(
      m,
      /class=\{\[[^\]]*['"](?:seg|hset)(?:__btn)?\b/,
      `${f}: class={['segmented-control…']}`,
    );
    // a group of radios made by hand (the colour swatches and the Position grid are other controls)
    assert.doesNotMatch(
      m,
      /role="radiogroup"[^>]*>\s*\{#each[^]*?class=\{\['(?:seg|hset)/,
      `${f}: a radiogroup of seg buttons`,
    );
  }
});

test('no component styles the look of a segmented group: its fill, ring, padding or colours', () => {
  const LOOK = /\b(?:background|box-shadow|border|padding|color|height|width|font-size)\b/;
  for (const [f, s] of [...others, ['editor.scss', read('src/editor/styles/editor.scss')]]) {
    // the Scroll backdrop's off state only dims its labels and buttons: .scroll-backdrop--off :global(:is(…))
    const css = (f.endsWith('.svelte') ? styles(s) : s)
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\.scroll-backdrop--off :global\([^{]*\{[^}]*\}/g, '');
    for (const m of css.matchAll(/([^{}]*\.(?:seg|hset)(?:__btn|--\w+)?\b[^{}]*)\{([^}]*)\}/g)) {
      assert.doesNotMatch(m[2], LOOK, `${f}: ${m[1].trim()} { … }`);
    }
  }
});

test('every segmented group is a SegmentedControl', () => {
  const uses = {
    'fields/Field.svelte': 1, // type="seg": the Source / Style / Transition choices, ColorPicker, TemplateCols
    'animations/AnimEditor.svelte': 1,
    'shell/App.svelte': 1,
    'fields/ColorElement.svelte': 1,
    'animations/EntrancePageCurtain.svelte': 1,
    'animations/MotionField.svelte': 1,
    'sections/SectionSettings.svelte': 1,
    'widgets/WidgetLayout.svelte': 4, // Layer (buttons), Size, the ratios, Content box
    'widgets/WidgetSource.svelte': 1,
  };
  for (const [f, n] of Object.entries(uses)) {
    const count = (read(DIR + f).match(/<SegmentedControl[\s>]/g) || []).length;
    assert.equal(count, n, `${f}: ${count} <SegmentedControl>, expected ${n}`);
  }
  assert.match(read(DIR + 'fields/Field.svelte'), /<SegmentedControl\s+\{label\}/);
});

test('SegmentedControl: radio by default, arrow keys, a buttons mode, the .segmented-control look once', () => {
  const s = read(DIR + 'controls/SegmentedControl.svelte');
  assert.match(s, /mode = 'radio'/);
  assert.match(s, /role=\{radio \? 'radiogroup' : 'group'\}/);
  assert.match(s, /role=\{radio \? 'radio' : undefined\}/);
  assert.match(s, /aria-checked=\{radio \? on : undefined\}/);
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'])
    assert.match(s, new RegExp(k), k);
  assert.match(s, /tabindex=\{radio \? \(i === stop \? 0 : -1\) : undefined\}/);
  for (const sel of ['.segmented-control', '.segmented-control__btn', '.segmented-control__hset', '.segmented-control__hset-btn', '.segmented-control--icon .segmented-control__btn'])
    assert.equal(s.split(`:global(${sel}) {`).length - 1, 1, `${sel} is styled once, here`);
  assert.doesNotMatch(read('src/editor/styles/editor.scss'), /^\.segmented-control\b/m);
});
