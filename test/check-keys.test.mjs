// #154: unknown keys and bad values, round two. ewcms check refuses unknown keys in site.json,
// header.json, text runs and lines, form fields, hero images and source items, and values that
// would reach the page wrong (site url, lang, links, layers, type sizes, rows, aspects).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContent } from '../src/render/validate.js';
import { checkContentOf } from '../src/cli/cli.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const GUIDE = fileURLToPath(new URL('./fixtures/agent-guide', import.meta.url));
const SITE = 'content/site.json';
const HEADER = 'content/header.json';
const PEOPLE = 'content/en/sources/people.json';
const HOME = 'content/en/pages/pag-home.json';

/** The check of a scratch copy of the agent-guide site with one file changed: its problems. */
async function checked(file, change) {
  const root = tempDir('check-keys-');
  fs.cpSync(GUIDE, root, { recursive: true });
  const at = path.join(root, file);
  const d = JSON.parse(fs.readFileSync(at, 'utf8'));
  change(d);
  fs.writeFileSync(at, JSON.stringify(d, null, 2));
  return checkContentOf(root);
}

// each case: [name, file, break it, fix it, what the problem says]
const FILES = [
  [
    'site.json "descripton"',
    SITE,
    (d) => (d.descripton = 'x'),
    (d) => delete d.descripton,
    /^content\/site\.json: "descripton" is not a site\.json key \(.*\): did you mean "description"\? Otherwise remove it$/,
  ],
  [
    'site.json "cookiebanner"',
    SITE,
    (d) => (d.cookiebanner = true),
    (d) => delete d.cookiebanner,
    /"cookiebanner" is not a site\.json key/,
  ],
  [
    'site.json forms with "targt"',
    SITE,
    (d) => (d.forms = { targt: 'email' }),
    (d) => (d.forms = { target: 'email' }),
    /forms: "targt" is not a forms key/,
  ],
  [
    'header.json "logoo"',
    HEADER,
    (d) => (d.logoo = 'logo.svg'),
    (d) => delete d.logoo,
    /^content\/header\.json: "logoo" is not a header\.json key \(.*\): did you mean "logo"\? Otherwise remove it$/,
  ],
  [
    'a source item with "rol"',
    PEOPLE,
    (d) => (d.items[0].rol = 'Lead'),
    (d) => delete d.items[0].rol,
    /^content\/en\/sources\/people\.json: item 1 \(Noor Vermeer\): "rol" is not a property of this source \(.*\): did you mean "role"\?/,
  ],
  [
    'site.url "example.com"',
    SITE,
    (d) => (d.url = 'example.com'),
    (d) => (d.url = 'https://example.com'),
    /^content\/site\.json: "url" must be the full address of the site, starting with https:\/\//,
  ],
  [
    'site.url "javascript:alert(1)//"',
    SITE,
    (d) => (d.url = 'javascript:alert(1)//'),
    (d) => (d.url = 'https://example.com'),
    /"url" must be the full address of the site/,
  ],
  [
    'lang "Dutch"',
    SITE,
    (d) => (d.lang = 'Dutch'),
    (d) => (d.lang = 'nl'),
    /"lang" must be a language code like "en" or "nl", not "Dutch"/,
  ],
  [
    'a social link without url',
    SITE,
    (d) => (d.social = [{ label: 'Instagram' }]),
    (d) => (d.social = [{ label: 'Instagram', url: 'https://www.instagram.com/example/' }]),
    /social 1: needs a non-empty "url"/,
  ],
  [
    'country 31',
    SITE,
    (d) => (d.country = 31),
    (d) => (d.country = 'NL'),
    /"country" must be a string, not a number/,
  ],
  [
    'jobTitle 5',
    'content/en/site.json',
    (d) => (d.jobTitle = 5),
    (d) => (d.jobTitle = 'Designer'),
    /"jobTitle" must be a string, not a number/,
  ],
  [
    'a menu href "people"',
    HEADER,
    (d) => (delete d.header[0].page, (d.header[0].href = 'people')),
    (d) => (delete d.header[0].page, (d.header[0].href = '/people/')),
    /header item 1 \(mn-home\): a link path starts with \//,
  ],
  [
    'a text line with "align"',
    HOME,
    (d) => (d.sections[0].widgets[0].body[0].align = 'center'),
    (d) => delete d.sections[0].widgets[0].body[0].align,
    /body\.0": "align" is not a line key \(style, list, fit, text\)/,
  ],
  [
    'a text run with "href"',
    HOME,
    (d) => (d.sections[0].widgets[0].body[1].text[0].href = '/people/'),
    (d) => delete d.sections[0].widgets[0].body[1].text[0].href,
    /body\.1\.text\.0": "href" is not a text run key \(t, marks, link\)/,
  ],
];

for (const [name, file, breakIt, fixIt, message] of FILES)
  test(`${name} fails the check with the file and the key, and passes when fixed`, async () => {
    const problems = await checked(file, breakIt);
    assert.ok(
      problems.some((p) => message.test(p)),
      problems.join('\n') || 'no problem found',
    );
    assert.deepEqual(await checked(file, fixIt), []);
  });

// --- values and keys checked on one file's data (checkContent(file, data))

const page = (widgets, section = {}) => ({
  version: 1,
  kind: 'page',
  id: 'pag-home',
  sections: [{ id: 'sec-a001', widgets, ...section }],
});
const text = (extra = {}) => ({ id: 'wdg-t001', type: 'text', body: [], ...extra });
const problems = (data) => checkContent('pages/pag-home.json', data);
const has = (list, re) =>
  assert.ok(
    list.some((p) => re.test(p)),
    list.join('\n') || 'no problem',
  );

test('a chip (a property run) with "mark" fails', () => {
  const chip = (extra) =>
    text({ body: [{ style: 'paragraph', text: [{ property: 'name', ...extra }] }] });
  has(
    problems(page([chip({ mark: 'b' })])),
    /body\.0\.text\.0": "mark" is not a text run key \(property, format\)/,
  );
});

test('a form field with "requried" fails; a good field passes', () => {
  const field = (extra) => ({ name: 'email', type: 'email', ...extra });
  const form = (f) => ({ id: 'wdg-f001', type: 'form', fields: [f] });
  has(
    problems(page([form(field({ requried: true }))])),
    /field 1: "requried" is not a form field key \(.*required.*\): did you mean "required"\? Otherwise remove it/,
  );
  assert.deepEqual(problems(page([form(field({ required: true }))])), []);
});

test('a hero image with "alt" fails; a good image passes', () => {
  const hero = (image) => ({ id: 'wdg-h001', type: 'hero', images: [image] });
  has(
    problems(page([hero({ src: 'a.jpg', alt: 'x' })])),
    /images\.0: "alt" is not a hero image key \(.*\): remove it, or rename it to one of those/,
  );
  assert.ok(!problems(page([hero({ src: 'a.jpg' })])).some((p) => /hero image key/.test(p)));
});

test('a negative layer fails under a section background, not in a section without one', () => {
  const widget = (layer) => text({ layer });
  const bg = { background: { image: 'a.jpg' } };
  has(
    problems(page([widget(-2)], bg)),
    /widget 1: "layer" -2 puts the widget behind the section's background/,
  );
  assert.ok(!problems(page([widget(-2)])).some((p) => /layer/.test(p)), 'no background: fine');
  assert.ok(!problems(page([widget(1)], bg)).some((p) => /layer/.test(p)));
});

test('a row, a row count and an aspect past the limits fail; sane ones pass', () => {
  const at = (base, extra = {}) =>
    text({
      size: 'rows',
      layout: { base: { col: 1, span: 40, row: 1, rows: 6, ...base } },
      ...extra,
    });
  has(problems(page([at({ row: 50000 })])), /"layout\.base\.row" must be 999 or less/);
  has(problems(page([at({ rows: 100000 })])), /"layout\.base\.rows" must be 999 or less/);
  has(
    problems(page([text({ size: 'aspect', aspect: '1:5000' })])),
    /"aspect" can be at most 20 times wider than tall/,
  );
  assert.deepEqual(problems(page([at({ row: 999, rows: 999 })])), []);
  assert.deepEqual(problems(page([text({ size: 'aspect', aspect: '21:9' })])), []);
});

test('type sizes of 0.01 or 100000 fail; the line height too; sane ones pass', () => {
  const theme = (heading) => checkContent('theme.json', { version: 1, typography: { heading } });
  has(theme({ min: 0.01 }), /typography\.heading\.min must be from 4 to 500 \(px\)/);
  has(theme({ max: 100000 }), /typography\.heading\.max must be from 4 to 500 \(px\)/);
  has(theme({ line: 40 }), /typography\.heading\.line must be from 0.5 to 4/);
  assert.deepEqual(theme({ min: 30, max: 120, line: 0.9 }), []);
});
