import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');
const CODE = new Set(['.js', '.mjs', '.cjs', '.svelte']);
const IMPORT =
  /(?:import|export)\s+(?:[^'"\n]+?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) {
      if (name === 'mocks' || name === 'history' || name === 'thumbs') continue;
      walk(file, out);
    } else if (CODE.has(extname(name))) out.push(file);
  }
  return out;
}

function specsOf(file) {
  const text = readFileSync(file, 'utf8');
  const specs = [];
  for (const m of text.matchAll(IMPORT)) specs.push(m[1] || m[2]);
  return specs;
}

function resolved(from, spec) {
  if (!spec.startsWith('.')) return null;
  return resolve(dirname(from), spec);
}

function under(file, folder) {
  const rel = relative(folder, file);
  return rel && !rel.startsWith('..') && !rel.startsWith('/');
}

const files = walk(src);

test('src never imports from scripts/', () => {
  const hits = [];
  for (const file of files) {
    for (const spec of specsOf(file)) {
      const target = resolved(file, spec);
      if (target && under(target, join(root, 'scripts')))
        hits.push(`${relative(root, file)} -> ${spec}`);
      if (spec.includes('/scripts/') || spec.startsWith('scripts/'))
        hits.push(`${relative(root, file)} -> ${spec}`);
    }
  }
  assert.deepEqual(hits, []);
});

test('src/cli and src/editor have no circular dependency', () => {
  const cli = join(src, 'cli');
  const editor = join(src, 'editor');
  const cliToEditor = [];
  const editorToCli = [];
  for (const file of files) {
    for (const spec of specsOf(file)) {
      const target = resolved(file, spec);
      if (!target) continue;
      if (under(file, cli) && under(target, editor))
        cliToEditor.push(`${relative(root, file)} -> ${spec}`);
      if (under(file, editor) && under(target, cli))
        editorToCli.push(`${relative(root, file)} -> ${spec}`);
    }
  }
  assert.deepEqual(editorToCli, []);
  assert.equal(cliToEditor.length > 0 && editorToCli.length > 0, false);
});

test('src/node does not import src/cli or src/editor', () => {
  const node = join(src, 'node');
  const hits = [];
  for (const file of files) {
    if (!under(file, node)) continue;
    for (const spec of specsOf(file)) {
      const target = resolved(file, spec);
      if (!target) continue;
      if (under(target, join(src, 'cli')) || under(target, join(src, 'editor')))
        hits.push(`${relative(root, file)} -> ${spec}`);
    }
  }
  assert.deepEqual(hits, []);
});
