import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scss = fs.readFileSync(
  path.join(fileURLToPath(new URL('../..', import.meta.url)), 'src/client/styles/_layout.scss'),
  'utf8',
);

test('stacked sections keep list order: auto-flow is row, so a later widget cannot jump up', () => {
  assert.match(scss, /\.sec--stacked \{[\s\S]*?grid-auto-flow:\s*row;/);
  assert.doesNotMatch(scss, /grid-auto-flow:\s*row dense/);
  assert.equal([...scss.matchAll(/grid-auto-flow:\s*row;/g)].length, 1);
});
