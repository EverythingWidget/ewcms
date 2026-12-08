// A text widget's text fills the widget's width (no reading measure inside the grid).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as sass from 'sass';

test('inside a widget no text style keeps a max-width (64ch / 1280px are for outside text)', () => {
  const css = sass.compile(new URL('../src/client/styles/_layout.scss', import.meta.url).pathname, {
    loadPaths: [new URL('../src/client/styles/', import.meta.url).pathname],
  }).css;
  assert.match(css, /\.wgt \.ts \{\s*max-width: none;/);
  const text = readFileSync(new URL('../src/client/styles/_text.scss', import.meta.url), 'utf8');
  // the text styles' reading measures are single-class selectors (.ts--style, 0,1,0), which
  // .wgt .ts (0,2,0) outranks; a measure on a selector that is itself inside a widget, or as
  // specific, would win or tie
  const rules = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [
    m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim(),
    m[2],
  ]);
  const measures = rules.filter(([, body]) => /max-width:\s*(?!none|100%)\S/.test(body));
  assert.ok(measures.length > 0, 'the text styles have reading measures');
  for (const [sel] of measures)
    for (const one of sel.split(','))
      assert.match(one.trim(), /^\.ts(--[a-z]+)?$/, `${one.trim()} sets a reading measure`);
});
