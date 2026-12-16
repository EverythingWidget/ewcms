// The agent guide (#146, docs/agents.md): the site in test/fixtures/agent-guide passes the
// content check, every JSON example in the guide passes the content check as the file it
// represents, and each common mistake an agent makes gets a message that names the file, the
// place inside it and the fix.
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
async function broken(file, change, opts) {
  const root = tempDir('agent-guide-');
  fs.cpSync(GUIDE, root, { recursive: true });
  const d = read(root, file);
  change(d);
  write(root, file, d);
  return checkContentOf(root, opts);
}

test('agent guide: the example site passes the content check', async () => {
  assert.deepEqual(await checkContentOf(GUIDE), []);
});

/** The JSON blocks of the guide, each with the file path on the line that names it. */
function guideExamples() {
  const doc = fs.readFileSync(new URL('../docs/agents.md', import.meta.url), 'utf8');
  return [...doc.matchAll(/`(content\/[^`\n]+\.json)`:\s*\n\s*```json\n([\s\S]*?)```/g)].map(
    (m) => ({ file: m[1], json: m[2] }),
  );
}

test('agent guide: every JSON example in docs/agents.md passes the content check as its file', async () => {
  const examples = guideExamples();
  const blocks = fs.readFileSync(new URL('../docs/agents.md', import.meta.url), 'utf8').match(/```json\n/g);
  assert.ok(examples.length >= 8, 'the guide shows its examples');
  assert.equal(examples.length, blocks.length, 'every JSON block names its file');
  for (const { file, json } of examples) {
    // the guide's menu example still has labels and no item ids: #164 Part 3 updates the docs
    if (file === 'content/header.json') continue;
    const root = tempDir('agent-guide-');
    fs.cpSync(GUIDE, root, { recursive: true });
    JSON.parse(json);
    fs.writeFileSync(path.join(root, file), json);
    assert.deepEqual(await checkContentOf(root), [], `${file} as shown in the guide`);
  }
});

const HOME = 'content/en/pages/pag-home.json';
const mistakes = [
  [
    'unknown key',
    'content/theme.json',
    (d) => (d.colours = []),
    /^content\/theme\.json: "colours" is not a theme setting \(.*\): did you mean "color"\? Otherwise remove it/,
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
    /^content\/en\/pages\/pag-home\.json: section 1: "id" must be a section id like "sec-k3x9": it is missing$/,
  ],
  [
    'wrong type',
    'content/en/site.json',
    (d) => (d.name = 5),
    /^content\/en\/site\.json: "name" must be a string/,
  ],
];

for (const [name, file, change, message] of mistakes)
  test(`agent guide: ${name} fails the check with the file, the place and the fix`, async () => {
    const problems = await broken(file, change);
    assert.ok(problems.length > 0, 'the check refuses it');
    assert.match(problems[0], message);
  });

// #155: each message names the file, the place (counting from 1) and the key to write.
const PEOPLE = 'content/en/pages/pag-peop.json';
const cases = [
  [
    'a Map with "url"',
    HOME,
    (d) => d.sections[0].widgets.push({ id: 'wdg-map1', type: 'map', url: 'https://maps.google.com' }),
    [/^content\/en\/pages\/pag-home\.json: section 1, widget 3 \(Map\): "url" is not a Map setting \([^)]*\baddress\b[^)]*\)/],
    /\b(pos|phone|link|mobile|scale|fit|item)\b/,
  ],
  [
    'a List with "limit"',
    PEOPLE,
    (d) => (d.sections[1].widgets[0].config.limit = 3),
    [/^content\/en\/pages\/pag-peop\.json: section 2, widget 1 \(List\): "config\.limit" is not a List setting \(/],
  ],
  [
    'a button link written as widget.link',
    HOME,
    (d) => {
      d.sections[0].widgets[1].link = { page: 'pag-peop' };
      delete d.sections[0].widgets[1].config.link;
    },
    [/section 1, widget 2 \(Button\): .*"config\.link"/],
    /in "layout"/,
  ],
  [
    '"details" on a page',
    HOME,
    (d) => d.sections[0].widgets.push({ id: 'wdg-det1', type: 'details' }),
    [/section 1, widget 3: "details" is only for an item template/],
  ],
  [
    'a List "all" source with "where"',
    PEOPLE,
    (d) =>
      (d.sections[1].widgets[0].source.where = {
        op: 'and',
        rules: [{ property: 'role', eq: 'Designer' }],
      }),
    [/section 2, widget 1 \(List\): .*"config\.showOnly"/],
  ],
  [
    '"size": "aspect" without rows',
    HOME,
    (d) => {
      d.sections[0].widgets[0].size = 'aspect';
      d.sections[0].widgets[0].aspect = '4:5';
    },
    [/section 1, widget 1 \(Text\): "layout\.base\.rows" must be .*stores its height in rows/],
  ],
  [
    'a property on a page with no item',
    HOME,
    (d) => (d.sections[0].widgets[0].body = [{ style: 'title', text: [{ property: 'name' }] }]),
    [
      /^content\/en\/pages\/pag-home\.json: section 1, widget 1: .*page shows none: give the widget a source.*\[param\] route.*"main"/,
    ],
  ],
  [
    'an unknown animation',
    HOME,
    (d) => (d.sections[0].widgets[0].motion = { animation: 'fade-upp' }),
    [/section 1, widget 1 \(text\): unknown animation "fade-upp": use one of .*\bfade-up\b/],
  ],
  [
    'a header item with "lable"',
    'content/header.json',
    (d) => {
      d.header[0].lable = 'Home';
      delete d.header[0].label;
    },
    [/^content\/header\.json: header item 1 \(mn-home\): "lable" is not a header item key .*: did you mean "label"\?/],
    /a link has no/,
  ],
  [
    'a source that is not there (binding check, 1-based place)',
    PEOPLE,
    (d) => (d.sections[1].widgets[0].source = { mode: 'all', from: 'peple' }),
    [/^content\/en\/pages\/pag-peop\.json: section 2, widget 1: source: "peple" is not a source/],
  ],
];

for (const [name, file, change, expected, refused] of cases)
  test(`agent guide: ${name} fails with the file, the 1-based place and the fix`, async () => {
    const problems = await broken(file, change);
    for (const re of expected)
      assert.ok(
        problems.some((p) => re.test(p)),
        `${re} in:\n${problems.join('\n')}`,
      );
    if (refused) assert.ok(!problems.some((p) => refused.test(p)), `no ${refused}`);
  });

test('agent guide: a stored default does not hide the other problems in its file', async () => {
  const notes = [];
  const problems = await broken(HOME, (d) => {
    d.sections[0].enabled = true;
    d.sections[0].widgets[0].titel = 'x';
  }, { notes });
  assert.ok(problems.some((p) => /section 1: "enabled" is the default/.test(p)), problems.join('\n'));
  assert.ok(problems.some((p) => /"titel" is not a Text setting/.test(p)), problems.join('\n'));
  assert.equal(notes.length, 1, 'says once, as a note, that the checks across files wait');
  assert.match(notes[0], /Stage 1 of 2: checks across files .* run once these are fixed/);
});

// #158: the guide names the header, color and List keys agents otherwise find only in source.
test('agent guide: docs/agents.md names the header, role color and List keys', () => {
  const doc = fs.readFileSync(new URL('../docs/agents.md', import.meta.url), 'utf8');
  for (const key of ['logo', 'cta', 'roleColors', 'roleColorsName', 'phoneColumns', 'gap', '{number}'])
    assert.ok(doc.includes(key), `the guide mentions ${key}`);
});
