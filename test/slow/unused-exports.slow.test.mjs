// covers: src/, test/helpers/unused-exports.mjs, test/fixtures/unused-exports/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { analyze } from '../helpers/unused-exports.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const fixture = fileURLToPath(new URL('../fixtures/unused-exports', import.meta.url));

test('src named exports are imported elsewhere or are public entrypoints', { timeout: 20000 }, () => {
  const { unused, parseErrors } = analyze(root);
  assert.deepEqual(parseErrors, []);
  assert.deepEqual(
    unused.map((row) => `${row.file} ${row.name}`),
    [],
  );
});

test('the unused-export check reports a fixture export that nothing imports', () => {
  const { unused, parseErrors } = analyze(fixture);
  assert.deepEqual(parseErrors, []);
  assert.deepEqual(unused.map((row) => row.name).sort(), ['onlyHere', 'unused']);
});
