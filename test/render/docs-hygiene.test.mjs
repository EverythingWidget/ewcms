import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DOCS = path.join(ROOT, 'docs');
const TOUCHED = [
  'docs/DECISIONS.md',
  'docs/building-blocks.md',
  'docs/agents.md',
  'docs/tooling.md',
  'src/editor/forms/site-settings.form.schema.json',
  'src/editor/sandbox/MOCKUP-PROTOCOL.md',
  'scripts/ticket-land.mjs',
];

function slug(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\w\- ]+/g, '')
    .replace(/ /g, '-');
}

function headings(file) {
  return new Set(
    [...readFileSync(file, 'utf8').matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1].replace(/#+$/, ''))),
  );
}

test('docs/: internal markdown links resolve', () => {
  const broken = [];
  for (const name of readdirSync(DOCS).filter((f) => f.endsWith('.md'))) {
    const file = path.join(DOCS, name);
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const href = match[1].trim();
      if (/^(https?:|mailto:)/.test(href)) continue;
      const [target, hash] = href.split('#');
      const resolved = target ? path.resolve(path.dirname(file), target) : file;
      if (target && !existsSync(resolved)) {
        broken.push(`${name}: ${href}`);
        continue;
      }
      if (hash && existsSync(resolved) && resolved.endsWith('.md') && !headings(resolved).has(hash))
        broken.push(`${name}: ${href}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('touched files have no personal site or mailbox strings', () => {
  const hits = [];
  for (const rel of TOUCHED) {
    const text = readFileSync(path.join(ROOT, rel), 'utf8');
    if (/eeliyarasta|photo-motion\.com/.test(text)) hits.push(rel);
  }
  assert.deepEqual(hits, []);
});
