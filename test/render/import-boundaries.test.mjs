import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const RENDER = join(ROOT, 'src/render');
const CLIENT = join(ROOT, 'src/client');
const LIST = join(ROOT, 'src/widgets/list');
const SPEC = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|mjs|svelte)$/.test(e.name)) out.push(p);
  }
  return out;
}

function resolvedImports(file) {
  const text = readFileSync(file, 'utf8');
  const hits = [];
  for (const m of text.matchAll(SPEC)) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    hits.push(resolve(dirname(file), spec));
  }
  return hits;
}

function under(file, dir) {
  const rel = relative(dir, file);
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith('/'));
}

test('src/render imports nothing from src/client', () => {
  const hits = [];
  for (const file of walk(RENDER)) {
    for (const target of resolvedImports(file)) {
      if (under(target, CLIENT)) hits.push(`${relative(ROOT, file)} -> ${relative(ROOT, target)}`);
    }
  }
  assert.deepEqual(hits, []);
});

test('src/render has no deep imports from src/widgets/list', () => {
  const hits = [];
  for (const file of walk(RENDER)) {
    for (const target of resolvedImports(file)) {
      if (under(target, LIST)) hits.push(`${relative(ROOT, file)} -> ${relative(ROOT, target)}`);
    }
  }
  assert.deepEqual(hits, []);
});
