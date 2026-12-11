// The side panel and its cards on the surface roles (_mixins.scss surface()): every control reads
// the role colours from the surface it is on; no fallbacks, no panel-only input tokens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames, sveltePath } from './helpers/svelte-files.mjs';

const root = new URL('../src/editor/', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const svelte = svelteNames().filter((f) => f.endsWith('.svelte'));
const all = [read('styles/editor.scss'), ...svelte.map((f) => read(`svelte/${f}`))].join('\n');

test('the page, the panel, the cards and the dialogs are surfaces', () => {
  assert.match(read('styles/editor.scss'), /\.ed \{[^}]*@include page-surface;/);
  assert.match(
    read('styles/_mixins.scss'),
    /@mixin page-surface \{\s*@include surface\(var\(--c-bg\), \$quiet: 52%\);/,
  );
  // a sandbox mock page is on it too, with no wrapper of its own
  assert.match(
    readFileSync(new URL('../../sandbox/sandbox.scss', root), 'utf8'),
    /#sandbox \{\s*(?:\/\/[^\n]*\n\s*)*@include page-surface;/,
  );
  assert.match(
    read('styles/editor.scss'),
    /\.dialog__box \{[^}]*@include surface\(var\(--c-card\), \$quiet: 45%\);/,
  );
  assert.match(read('svelte/shell/App.svelte'), /@include surface\(var\(--c-surface\), \$quiet: 50%\);/);
  assert.match(
    read('svelte/widgets/WidgetInspector.svelte'),
    /\.widget-inspector:not\(\.widget-inspector--bare\) \{\s*@include surface\(var\(--c-card\), \$quiet: 45%\);/,
  );
  for (const f of ['Toasts', 'WidgetToolbar'])
    assert.match(read(sveltePath(`${f}.svelte`).slice('src/editor/'.length)), /@include surface\(var\(--c-card\)\);/, f);
  for (const f of ['Card', 'EntranceCurtain', 'PagesList'])
    assert.match(
      read(sveltePath(`${f}.svelte`).slice('src/editor/'.length)),
      /@include surface\(var\(--c-card\), \$quiet: 45%\);/,
      f,
    );
  assert.match(
    read('svelte/widgets/WidgetRow.svelte'),
    /@include surface\(var\(--c-widget-card\), \$quiet: 45%\);/,
  );
  assert.match(
    read('svelte/content/SeoSection.svelte'),
    /@include surface\(var\(--c-surface-2\), \$quiet: 45%\);/,
  );
});

test('no role fallbacks, no panel-only input tokens', () => {
  assert.doesNotMatch(
    all,
    /var\(--(field-bg|field-tile|field-hover|text-quiet|text-strong|selected-bg|selected-fg|focus-line),/,
  );
  assert.doesNotMatch(all, /--c-shadow|--c-input|--c-focus-ring|--field-hover-line|--c-settings/);
  const tokens = read('styles/_tokens.scss');
  assert.doesNotMatch(tokens, /--c-shadow:|--c-input:|--c-focus-ring:|--c-settings:/);
});

test("a section card's bar sits inside the ring and the rounded corners", () => {
  const s = read('svelte/controls/Card.svelte');
  // the bar's fill stays inside the card's top radius (same token as the card)
  assert.match(
    s,
    /\.card__bar \{[^}]*border-start-start-radius: var\(--radius-lg\);[^}]*border-start-end-radius: var\(--radius-lg\);/s,
  );
  // the ring is redrawn on top of the sticky bar; clicks pass through
  assert.match(
    s,
    /\.card \{[\s\S]*?&::after \{[^}]*border-color: inherit;[^}]*border-radius: inherit;/,
  );
  assert.match(s, /&::after \{[^}]*pointer-events: none;/);
  // overflow:hidden on the card would clip focus rings and break the sticky bar
  const secBlock = s.match(/ {2}\.card \{[\s\S]*?\n {2}\}\n\n {2}\.card__bar \{/)[0];
  const props = secBlock.replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(props, /^\s*overflow:/m);
});
