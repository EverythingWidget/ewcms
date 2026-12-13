// #157: check messages tell the truth. What an agent reads from `ewcms check`: the problem
// count counts only problems (the stage 1 of 2 note is shown beside them, not counted), and a
// widget id that is too short says so and gives the allowed range.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from '../src/cli/cli.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const GUIDE = fileURLToPath(new URL('./fixtures/agent-guide', import.meta.url));
const HOME = 'content/en/pages/pag-home.json';

function copy() {
  const root = tempDir('check-count-');
  fs.cpSync(GUIDE, root, { recursive: true });
  return root;
}

/** Everything `ewcms check` prints, as lines. */
async function output(root, opts) {
  const lines = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => lines.push(a.join(' '));
  try {
    await check(root, opts);
  } finally {
    Object.assign(console, saved);
  }
  return lines.join('\n');
}

test('check: N broken things are "N problem(s)"; the stage 1 of 2 note is shown, not counted', async () => {
  const root = copy();
  const file = path.join(root, HOME);
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  d.sections[0].widgets[0].titel = 'x';
  d.sections[0].widgets[1].labl = 'y';
  fs.writeFileSync(file, JSON.stringify(d, null, 2));
  const out = await output(root, { lint: false });
  const listed = out
    .split('\n')
    .filter((l) => l.startsWith('  ') && l.includes('pag-home.json'));
  assert.equal(listed.length, 2, out);
  assert.match(out, /✗ content: 2 problem\(s\)/);
  assert.match(out, /note: Stage 1 of 2: checks across files .* run once these are fixed/);
});

test('check: a widget id with 3 characters says it is too short and the allowed range', async () => {
  const root = copy();
  const file = path.join(root, HOME);
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  d.sections[0].widgets[0].id = 'wdg-wkh';
  fs.writeFileSync(file, JSON.stringify(d, null, 2));
  const out = await output(root, { lint: false });
  assert.match(
    out,
    /section 1, widget 1 \(Text\): "id" must be a widget id like "wdg-7qpa": it is too short \(3, needs 4 to 12\)/,
  );
});

test('check: the guide site passes, with no note', async () => {
  const out = await output(copy(), { lint: false });
  assert.match(out, /✓ content/);
  assert.doesNotMatch(out, /Stage 1 of 2/);
});
