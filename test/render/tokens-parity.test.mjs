import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLS, MCOLS, PHONE_MAX } from '../../src/render/layout/grid.js';
import { TEXT_STYLES, TYPE_SCALE } from '../../src/render/layout/type.js';

const tokens = fs.readFileSync(
  path.join(fileURLToPath(new URL('../..', import.meta.url)), 'src/client/styles/_tokens.scss'),
  'utf8',
);

const scssVar = (name) => {
  const m = tokens.match(new RegExp(`\\$${name}:\\s*([^;]+);`));
  assert.ok(m, `$${name}`);
  return m[1].trim();
};

const cssVar = (name) => {
  const m = tokens.match(new RegExp(`${name}:\\s*([^;]+);`));
  assert.ok(m, name);
  return m[1].trim();
};

const cssNames = (prefix) =>
  [...tokens.matchAll(new RegExp(`(${prefix}[\\w-]+)\\s*:`, 'g'))].map((m) => m[1]).sort();

test('_tokens.scss matches grid.js PHONE_MAX, COLS and MCOLS', () => {
  assert.equal(scssVar('bp-sm'), `${PHONE_MAX}px`);
  assert.equal(cssVar('--cols'), String(COLS));
  assert.equal(cssVar('--mcols'), String(MCOLS));
});

test('_tokens.scss matches type.js TEXT_STYLES and TYPE_SCALE', () => {
  const ts = [];
  const type = [];
  for (const [k, s] of Object.entries(TEXT_STYLES)) {
    ts.push(`--ts-${k}`, `--ts-${k}-lh`, `--ts-${k}-tr`);
    assert.equal(cssVar(`--ts-${k}`), String(s.size), k);
    assert.equal(cssVar(`--ts-${k}-lh`), String(s.line), k);
    assert.equal(cssVar(`--ts-${k}-tr`), s.tracking === 0 ? '0' : `${s.tracking}em`, k);
  }
  for (const [k, s] of Object.entries(TYPE_SCALE)) {
    type.push(`--type-${k}-min`, `--type-${k}-max`, `--type-${k}-lh`);
    assert.equal(cssVar(`--type-${k}-min`), `${s.min}px`, k);
    assert.equal(cssVar(`--type-${k}-max`), `${s.max}px`, k);
    assert.equal(cssVar(`--type-${k}-lh`), String(s.line), k);
  }
  assert.deepEqual(cssNames('--ts-'), ts.sort());
  assert.deepEqual(cssNames('--type-'), type.sort());
});
