// The agent guide (#146, docs/agents.md): its examples are the site in
// test/fixtures/agent-guide, which passes the content check, and each common mistake an agent
// makes gets a message that names the file, the place inside it and the fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContentOf } from '../src/cli/cli.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const GUIDE = fileURLToPath(new URL('./fixtures/agent-guide', import.meta.url));
const read = (root, f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const write = (root, f, d) => fs.writeFileSync(path.join(root, f), JSON.stringify(d, null, 2));

/** A scratch copy of the guide's site with one file changed. */
async function broken(file, change) {
  const root = tempDir('agent-guide-');
  fs.cpSync(GUIDE, root, { recursive: true });
  const d = read(root, file);
  change(d);
  write(root, file, d);
  return checkContentOf(root);
}

test('agent guide: the example site passes the content check', async () => {
  assert.deepEqual(await checkContentOf(GUIDE), []);
});

test('agent guide: every JSON example in docs/agents.md is one of the checked files', () => {
  const doc = fs.readFileSync(new URL('../docs/agents.md', import.meta.url), 'utf8');
  const blocks = [...doc.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  const files = fs
    .readdirSync(GUIDE, { recursive: true })
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.stringify(read(GUIDE, f)));
  assert.ok(blocks.length >= 8, 'the guide shows its examples');
  for (const b of blocks) assert.ok(files.includes(JSON.stringify(b)), 'example is a checked file');
});

const HOME = 'content/en/pages/pag-home.json';
const mistakes = [
  [
    'unknown key',
    'content/theme.json',
    (d) => (d.colours = []),
    /^content\/theme\.json: "colours" is not a theme setting \(.*\): remove it/,
  ],
  [
    'stored default',
    HOME,
    (d) => (d.sections[0].enabled = true),
    /^content\/en\/pages\/pag-home\.json: section 1: "enabled" is the default \(true\): leave it out$/,
  ],
  [
    'bad link',
    HOME,
    (d) => (d.sections[0].widgets[1].config.link = '/people/'),
    /^content\/en\/pages\/pag-home\.json: section 1, widget 2 \(Button\): "config\.link" must be a link: \{ "page" \}, \{ "item" \} or \{ "href" \}$/,
  ],
  [
    'missing id',
    HOME,
    (d) => delete d.sections[0].id,
    /^content\/en\/pages\/pag-home\.json: section 1: "id" must be a section id like "sec-k3x9"$/,
  ],
  [
    'wrong type',
    'content/site.json',
    (d) => (d.name = 5),
    /^content\/site\.json: "name" must be a string$/,
  ],
];

for (const [name, file, change, message] of mistakes)
  test(`agent guide: ${name} fails the check with the file, the place and the fix`, async () => {
    const problems = await broken(file, change);
    assert.ok(problems.length > 0, 'the check refuses it');
    assert.match(problems[0], message);
  });
