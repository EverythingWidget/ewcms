// One busy spinner (#33): BusyIndicator.svelte is the only editor component that draws it, with
// its look in src/editor/styles/_busy.scss (also injected into the preview iframe). "Busy" is the
// one word for this concept: the image state is media.busy.
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const others = svelteNames()
  .filter((f) => f.endsWith('.svelte') && f !== 'shell/BusyIndicator.svelte')
  .map((f) => [f, read(DIR + f)]);

test('no component but BusyIndicator draws the busy spinner markup', () => {
  for (const [f, s] of others) {
    const markup = s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
    assert.doesNotMatch(markup, /busy__spinner/, `${f}: a hand-written busy spinner`);
    assert.doesNotMatch(markup, /fa-spinner/, `${f}: a hand-written spinner icon`);
  }
});

test('the busy spinner look lives in _busy.scss only', () => {
  for (const [f, s] of others) {
    const css = (s.match(/<style[\s\S]*?<\/style>/) || [''])[0];
    assert.doesNotMatch(css, /\.busy\b|busy-spin/, `${f}: busy spinner styles`);
  }
  assert.doesNotMatch(read(DIR + 'shell/BusyIndicator.svelte'), /<style/);
  assert.match(read('src/editor/styles/_busy.scss'), /@keyframes busy-spin/);
});

test('the image state for sizes still being made is media.busy', () => {
  assert.match(read(DIR + 'state/media.svelte.js'), /busy: \{\}/);
});
