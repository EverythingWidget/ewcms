// The "Screens and URLs" table in docs/editor.md: every file it names exists, every area is in
// it, and every `at` and `dialog` it lists is one the router (#89) accepts and writes back.
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { AREAS, opensIn } from '../src/editor/areas.js';
import { URL_DIALOGS } from '../src/editor/svelte/dialogs/dialogs.svelte.js';
import { formatAt, formatDialog, parseAt, parseDialog } from '../src/editor/svelte/state/at.js';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const doc = readFileSync(path.join(root, 'docs/editor.md'), 'utf8');
const section = doc.slice(doc.indexOf('## Screens and URLs'), doc.indexOf('## How text maps to JSON'));
const rows = section
  .split('\n')
  .filter((l) => l.startsWith('| ') && !l.startsWith('| Screen'))
  .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

test('the table names only files that exist, and names some', () => {
  assert.ok(rows.length > 20, `${rows.length} rows`);
  const files = [...section.matchAll(/`((?:src|scripts)\/[^`]+)`/g)].map((m) => m[1]);
  assert.ok(files.length > 20);
  const missing = files.filter((f) => !existsSync(path.join(root, f)));
  assert.deepEqual(missing, [], `files in the table that don't exist: ${missing.join(', ')}`);
});

test('every area appears in the table, and every at in it is one the router accepts and writes back', () => {
  for (const area of AREAS)
    assert.ok(
      rows.some(([label]) => label.startsWith(area.label)),
      `area ${area.id} (${area.label}) is not in the table`,
    );
  const ats = [...section.matchAll(/(?<![\w-])at=([\w/%.-]+)/g)].map((m) => m[1]).filter((v) => !v.endsWith('/'));
  assert.ok(ats.length >= 15, ats.join(' '));
  for (const at of ats) {
    const place = parseAt(at);
    assert.ok(place, `at=${at} is not a place the router knows`);
    assert.equal(formatAt(place), at, `at=${at}`);
  }
  // every panel area's own name is in the table (a subOnly area's: its sub-places, at=theme/color)
  for (const area of AREAS.filter((a) => opensIn(a) === 'panel'))
    assert.ok(
      area.at.subOnly
        ? ats.some((v) => v.startsWith(`${area.at.name}/`))
        : ats.includes(area.at.name),
      `at=${area.at.name}`,
    );
});

test('every dialog in the table is one the router accepts and writes back', () => {
  const dialogs = [...section.matchAll(/(?<![\w-])dialog=([\w/%.-]+)/g)].map((m) => m[1]).filter((v) => !v.endsWith('/'));
  assert.ok(dialogs.length >= 5, dialogs.join(' '));
  for (const d of dialogs) {
    const parsed = parseDialog(d);
    assert.ok(parsed, `dialog=${d} is not a dialog the router knows`);
    assert.equal(formatDialog(parsed.entry, parsed.params), d, `dialog=${d}`);
  }
  for (const d of URL_DIALOGS) assert.ok(dialogs.some((v) => v.split('/')[0] === d.at), `dialog=${d.at}`);
});
