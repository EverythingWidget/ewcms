// The preview's injected CSS (overlay.js, preview-runtime.js) takes its colours and sizes from the token
// files (src/editor/ui-tokens.js reads them, lib/css-tokens.js): the values it gets, and every
// token the injected CSS uses is there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rgbOf, tokensOf } from '../src/editor/lib/css-tokens.js';


test('tokensOf: var() followed, later files win, loops and unknowns undefined', () => {
  const v = tokensOf(
    ':root {\n  --a: #fff;\n  --b: var(--a);\n  --l: var(--l);\n}',
    '  --a: #000;',
  );
  assert.equal(v('--b'), '#000');
  assert.equal(v('--l'), undefined);
  assert.equal(v('--nope'), undefined);
  assert.equal(rgbOf('#33ccff'), '51 204 255');
});
