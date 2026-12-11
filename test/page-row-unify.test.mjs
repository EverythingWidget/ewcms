// One page row: PageRow.svelte is the Pages list's row and the header menu tree's row. No other
// component makes the .page-row element or gives its parts (lead, open, title, path) their look.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const DIR = 'src/editor/svelte/';
const read = (f) => readFileSync(DIR + f, 'utf8');
const others = svelteNames().filter((f) => f.endsWith('.svelte') && f !== 'content/PageRow.svelte');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (s) => (s.match(/<style[\s\S]*?<\/style>/) || [''])[0].replace(/\/\/.*$/gm, '');

test('no component but PageRow makes a page row or styles its parts', () => {
  for (const f of others) {
    const m = markup(read(f));
    assert.doesNotMatch(m, /class="page-row"|['"]prow['"]|class="page-row__(lead|open|title|path)/, f);
    assert.doesNotMatch(
      styles(read(f)),
      /\.page-row(__lead|__open|__title|__path|__grip|__pin|__dot)?\s*\{/,
      `${f}: a page row rule`,
    );
  }
});

test('the Pages list and the header menu draw their rows with PageRow', () => {
  for (const f of ['content/PagesList.svelte', 'content/HeaderPart.svelte']) {
    assert.match(read(f), /import PageRow from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)PageRow\.svelte'/, f);
    assert.match(markup(read(f)), /<PageRow\b/, f);
  }
});

test("a list's drop line is the drop-line mixin, not a hand-written rule", () => {
  for (const f of svelteNames().filter((x) => x.endsWith('.svelte')))
    assert.doesNotMatch(styles(read(f)), /is-drop-(before|after)::(before|after)/, f);
  assert.match(readFileSync('src/editor/styles/_mixins.scss', 'utf8'), /@mixin drop-line\(/);
});
