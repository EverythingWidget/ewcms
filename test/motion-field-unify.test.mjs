// Motion fields use Field: no leftover .f chrome, no hand-written number + range pair, and no
// raw type="range" in the motion / entrance / backdrop components (the curtain timeline and the
// colour picker keep their own sliders, which are not input type=range).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const FILES = [
  'animations/MotionField.svelte',
  'widgets/WidgetMotion.svelte',
  'animations/AnimEditor.svelte',
  'animations/MotionGroups.svelte',
  'animations/EntranceCurtain.svelte',
  'animations/EntranceFade.svelte',
  'animations/EntrancePageCurtain.svelte',
  'animations/EntranceCard.svelte',
  'animations/EntranceCurtainTimeline.svelte',
  'content/ScrollBackdrop.svelte',
  'content/ScrollBackdropCard.svelte',
  'content/PageMotionPanel.svelte',
  'animations/AnimationsPanel.svelte',
];
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');

test('no motion, entrance or backdrop component writes .f chrome or a type=range', () => {
  for (const f of FILES) {
    const s = read(DIR + f);
    const m = markup(s);
    assert.doesNotMatch(m, /class="[^"]*\bf\b[^"]*"/, `${f}: class="f"`);
    assert.doesNotMatch(m, /class=\{\[[^\]]*['"]f['"]/, `${f}: class={['f', …]}`);
    assert.doesNotMatch(m, /\bf__[a-z]/, `${f}: f__*`);
    assert.doesNotMatch(m, /type="range"/, `${f}: type="range"`);
    assert.doesNotMatch(
      m,
      /type="range"[\s\S]{0,400}type="number"|type="number"[\s\S]{0,400}type="range"/,
      `${f}: a hand-written number + range pair`,
    );
  }
  const css = read('src/editor/styles/editor.scss').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(css, /(?<![-\w])\.f(?:__[\w-]+)?(?![\w-])/, 'editor.scss: a .f / .f__* rule');
  assert.doesNotMatch(css, /\.scrub__range\b/, 'editor.scss: .scrub__range');
});

test('MotionField is a Field caller: kinds map onto Field, EasePicker and SegmentedControl', () => {
  const mf = read(DIR + 'animations/MotionField.svelte');
  assert.match(mf, /import Field from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Field\.svelte'/);
  assert.match(mf, /type="number"/);
  assert.match(mf, /class="field__pair"/);
  assert.match(mf, /<EasePicker/);
  assert.match(mf, /<SegmentedControl/);
  assert.match(mf, /suggestions=\{def\.suggestions/);
  assert.doesNotMatch(mf, /<input/);
});

test('the duration + ease pair is one grid, 1fr 2fr, Field number with steppers kept', () => {
  const css = read('src/editor/styles/editor.scss');
  assert.match(
    css,
    /\.field__pair \{[^}]*display: grid;[^}]*grid-template-columns: 1fr 2fr;[^}]*gap: var\(--space-2\);/,
  );
  assert.doesNotMatch(css, /\.f__pair\b/);
  const mf = read(DIR + 'animations/MotionField.svelte');
  assert.match(mf, /<div class="field__pair">[\s\S]*?type="number"[\s\S]*?<EasePicker/);
  // steppers stay (1/4 was too small); the inner Field is a number, not a bare text input
  assert.doesNotMatch(mf, /nf__steps[\s\S]{0,40}display:\s*none/);
});
