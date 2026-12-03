// The editor's styles injected in the preview (preview-runtime.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the editor\'s preview has no header clock styles (the clock is gone)', () => {
  const bridge = readFileSync(new URL('../src/editor/preview-runtime.js', import.meta.url), 'utf8');
  assert.doesNotMatch(bridge, /header__clock/);
});
