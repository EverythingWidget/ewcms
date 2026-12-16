// #151: `ewcms check` refuses what the render copes with and the build only warns about: dead
// links, missing images and templates, no home or 404 page, a widget of an unknown type, half-
// finished widgets, a form with nowhere to go, clashing ids, a Show only with no such property.
// Each mistake is made on a copy of the agent guide's site; the message names the file, the place
// and the fix, and the corrected version passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContentOf } from '../src/cli/cli.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const GUIDE = fileURLToPath(new URL('./fixtures/agent-guide', import.meta.url));
const HOME = 'content/en/pages/pag-home.json';
const PEOPLE = 'content/en/pages/pag-peop.json';
const PERSON = 'content/en/pages/pag-pers.json';
const FOOTER = 'content/en/footer.json';

/** A scratch copy of the guide's site, `edit(change)` changes one JSON file of it. */
function copy() {
  const root = tempDir('check-refs-');
  fs.cpSync(GUIDE, root, { recursive: true });
  const edit = (file, change) => {
    const p = path.join(root, file);
    const d = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { version: 1 };
    change(d);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(d, null, 2));
  };
  return { root, edit };
}

const widget = (id, type, more = {}) => ({ id, type, ...more });
const addWidget = (w) => (d) => d.sections[0].widgets.push(w);
const form = (config) =>
  widget('wdg-form', 'form', {
    config,
    fields: [
      { name: 'email', type: 'email', label: 'Email', required: true },
      { name: 'message', type: 'textarea', label: 'Message', required: true },
    ],
  });
const picture = { id: 'wdg-pict', type: 'image', src: 'https://example.com/a.jpg' };

// [name, the mistake, the message it gets, the corrected version]
const cases = [
  [
    'a button to a page that is gone',
    (s) => s.edit(HOME, (d) => (d.sections[0].widgets[1].config.link = { page: 'pag-gone' })),
    /^content\/en\/pages\/pag-home\.json: section 1, widget 2 \(Button\): a button points at page "pag-gone", which is no page: link to a page that exists/,
    (s) => s.edit(HOME, (d) => (d.sections[0].widgets[1].config.link = { page: 'pag-peop' })),
  ],
  [
    'a link to an item that is gone',
    (s) =>
      s.edit(HOME, (d) => {
        d.sections[0].widgets[1].config.link = { item: { source: 'people', id: 'nobody' } };
      }),
    /pag-home\.json: section 1, widget 2 \(Button\): a button points at item "nobody" of "people", which isn't there: use an item id/,
    (s) =>
      s.edit(HOME, (d) => {
        d.sections[0].widgets[1].config.link = { item: { source: 'people', id: 'noor-vermeer' } };
      }),
  ],
  [
    'an image that is not in media/',
    (s) => s.edit(HOME, addWidget({ ...picture, src: 'nope.jpg' })),
    /pag-home\.json: section 1, widget 3 \(Image\): image "nope\.jpg" is not in media\/ \(run ewcms images/,
    (s) => s.edit(HOME, addWidget(picture)),
  ],
  [
    'a social image that is not there',
    (s) => s.edit('content/site.json', (d) => (d.socialImage = 'nope.jpg')),
    /^content\/site\.json: "socialImage": image "nope\.jpg" is not in media\//,
    (s) => s.edit('content/site.json', (d) => (d.socialImage = 'https://example.com/a.jpg')),
  ],
  [
    'a header logo that is not there',
    (s) => s.edit('content/header.json', (d) => (d.logo = 'nope.jpg')),
    /^content\/header\.json: "logo": image "nope\.jpg" is not in media\//,
    (s) => s.edit('content/header.json', (d) => (d.logo = 'https://example.com/a.jpg')),
  ],
  [
    'a section background that is not there',
    (s) => s.edit(HOME, (d) => (d.sections[0].background = { image: 'nope.jpg' })),
    /pag-home\.json: section 1: image "nope\.jpg" is not in media\//,
    (s) =>
      s.edit(HOME, (d) => (d.sections[0].background = { image: 'https://example.com/a.jpg' })),
  ],
  [
    'a tiled section background that is not there',
    (s) =>
      s.edit(HOME, (d) => (d.sections[0].background = { image: 'nope.jpg', size: 'repeat' })),
    /pag-home\.json: section 1: image "nope\.jpg" is not in media\//,
    (s) => s.edit(HOME, (d) => delete d.sections[0].background),
  ],
  [
    'a List with a template that is not there',
    (s) => s.edit(PEOPLE, (d) => (d.sections[1].widgets[0].config.template = 'tpl-nope')),
    /pag-peop\.json: section 2, widget 1 \(List\): template "tpl-nope" is missing \(content\/templates\/tpl-nope\.json\): pick another template/,
    (s) => s.edit(PEOPLE, (d) => (d.sections[1].widgets[0].config.template = 'preset:row')),
  ],
  [
    'a menu that lists a source that is not there',
    (s) => s.edit('content/header.json', (d) => (d.header[1].items = 'nosrc')),
    /^content\/header\.json: "People" lists source "nosrc", which is missing: name a source/,
    (s) => s.edit('content/header.json', (d) => (d.header[1].items = 'people')),
  ],
  [
    'an item page whose main widget is not on the page',
    (s) => s.edit(PERSON, (d) => (d.main = 'wdg-zzzz')),
    /^content\/en\/pages\/pag-pers\.json: "main" is "wdg-zzzz", which is no widget of this page/,
    (s) => s.edit(PERSON, (d) => (d.main = 'wdg-name')),
  ],
  [
    'a redirect to a page that does not exist',
    (s) => s.edit('content/routes.json', (d) => d.redirects.push({ from: '/old/', to: '/gone/' })),
    /^content\/routes\.json: redirect \/old\/ -> \/gone\/: there is no page \/gone\/: redirect to a page that exists/,
    (s) => s.edit('content/routes.json', (d) => (d.redirects = [{ from: '/old/', to: '/people/' }])),
  ],
  [
    'redirects that go round',
    (s) =>
      s.edit('content/routes.json', (d) =>
        d.redirects.push({ from: '/a/', to: '/b/' }, { from: '/b/', to: '/a/' }),
      ),
    /^content\/routes\.json: redirect \/a\/ -> \/b\/: the redirects go round in a loop \(\/a\/ -> \/b\/ -> \/a\/\)/,
    (s) =>
      s.edit('content/routes.json', (d) => {
        d.redirects = [{ from: '/a/', to: '/people/' }, { from: '/b/', to: '/people/' }];
      }),
  ],
  [
    'no home page route',
    (s) => s.edit('content/routes.json', (d) => delete d.routes['/']),
    /^content\/routes\.json: no route "\/": add "\/": "<page id>" for the home page/,
    null,
  ],
  [
    'no 404 page route',
    (s) => s.edit('content/routes.json', (d) => delete d.routes['/404/']),
    /^content\/routes\.json: no route "\/404\/": add "\/404\/": "<page id>"/,
    null,
  ],
  [
    'a widget type in the wrong case',
    (s) => s.edit(HOME, (d) => (d.sections[0].widgets[1].type = 'Button')),
    /pag-home\.json: section 1, widget 2: "Button" is not a widget type, so it is not shown: use "button" \(lower case\) or one of /,
    (s) => s.edit(HOME, (d) => (d.sections[0].widgets[1].type = 'button')),
  ],
  [
    'an item template widget (details) on a page',
    (s) => s.edit(HOME, addWidget(widget('wdg-dtls', 'details'))),
    /pag-home\.json: section 1, widget 3: "details" is only for an item template/,
    null,
  ],
  [
    'a button without a label',
    (s) => s.edit(HOME, (d) => delete d.sections[0].widgets[1].label),
    /pag-home\.json: section 1, widget 2 \(Button\): "label" is missing: a button needs its label text/,
    null,
  ],
  [
    'an image with only a caption',
    (s) => s.edit(HOME, addWidget(widget('wdg-pict', 'image', { caption: 'A caption' }))),
    /pag-home\.json: section 1, widget 3 \(Image\): "src" is missing: pick an image/,
    (s) => s.edit(HOME, addWidget({ ...picture, caption: 'A caption' })),
  ],
  [
    'an aspect without size aspect',
    (s) => s.edit(HOME, (d) => (d.sections[0].widgets[0].aspect = '4:5')),
    /pag-home\.json: section 1, widget 1 \(Text\): "aspect" is only used with "size": "aspect"/,
    (s) =>
      s.edit(HOME, (d) => {
        const w = d.sections[0].widgets[0];
        Object.assign(w, { aspect: '4:5', size: 'aspect' });
        w.layout.base.rows = 10;
      }),
  ],
  [
    'a form that sends by email and a site with no email',
    (s) => s.edit(HOME, addWidget(form({ target: 'email' }))),
    /pag-home\.json: section 1, widget 3 \(Contact form\): a form sends by email link, but site\.json "email" is not set/,
    (s) => s.edit('content/site.json', (d) => (d.email = 'hi@example.com')),
  ],
  [
    'a form that sends to an endpoint and no forms.endpoint',
    (s) => s.edit(HOME, addWidget(form({ target: 'endpoint' }))),
    /pag-home\.json: section 1, widget 3 \(Contact form\): a form sends to an external endpoint, but site\.json "forms\.endpoint" is not set/,
    (s) => s.edit('content/site.json', (d) => (d.forms = { endpoint: 'https://forms.example.com/x' })),
  ],
  [
    'a widget id used on a page and in the footer',
    (s) => s.edit(FOOTER, (d) => d.sections.push({ id: 'sec-foot', widgets: [widget('wdg-intr', 'text', { body: [{ style: 'paragraph', text: [{ t: 'Hi' }] }] })] })),
    /^content\/en\/footer\.json: the id "wdg-intr" is also used in content\/en\/pages\/pag-home\.json: a page, its synced sections and the footer are one document/,
    (s) => s.edit(FOOTER, (d) => d.sections.push({ id: 'sec-foot', widgets: [widget('wdg-fttr', 'text', { body: [{ style: 'paragraph', text: [{ t: 'Hi' }] }] })] })),
  ],
  [
    'a section named like one on the page, in the footer',
    (s) => {
      s.edit(HOME, (d) => (d.sections[0].name = 'Contact'));
      s.edit(FOOTER, (d) => d.sections.push({ id: 'sec-foot', name: 'Contact', widgets: [] }));
    },
    /^content\/en\/footer\.json: a section's name makes the anchor #contact, which content\/en\/pages\/pag-home\.json has too/,
    (s) => s.edit(FOOTER, (d) => d.sections.push({ id: 'sec-foot', name: 'Reach us', widgets: [] })),
  ],
  [
    'Show only with a property the source does not have',
    (s) => s.edit(PEOPLE, (d) => (d.sections[1].widgets[0].config.showOnly = { property: 'rol', value: 'Designer' })),
    /pag-peop\.json: section 2, widget 1: config\.showOnly\.property: "rol" is not a property of people \(name, role\): use one of them/,
    (s) => s.edit(PEOPLE, (d) => (d.sections[1].widgets[0].config.showOnly = { property: 'role', value: 'Designer' })),
  ],
];

for (const [name, mistake, message, fixed] of cases)
  test(`check: ${name} is refused, with the file, the place and the fix`, async () => {
    const site = copy();
    mistake(site);
    const problems = await checkContentOf(site.root);
    assert.ok(
      problems.some((p) => message.test(p)),
      `no problem matches ${message}:\n${problems.join('\n')}`,
    );
    if (!fixed) return; // nothing to correct but the mistake itself
    // the corrected version passes
    const again = copy();
    fixed(again);
    assert.deepEqual(await checkContentOf(again.root), [], 'the corrected site passes');
  });

test('check: a Show only value no item has is a warning, not a problem', async () => {
  const site = copy();
  site.edit(PEOPLE, (d) => (d.sections[1].widgets[0].config.showOnly = { property: 'role', value: 'designer' }));
  const warnings = [];
  assert.deepEqual(await checkContentOf(site.root, { warnings }), []);
  assert.match(warnings.join('\n'), /config\.showOnly\.value: no item of people has role "designer" \(case matters; it has: Designer, Photographer\)/);
});

test('check: what stays a warning does not fail it (an item without an optional property, an image without alt text)', async () => {
  const site = copy();
  site.edit('content/en/sources/people.json', (d) => d.items.push({ id: 'lee-kim', name: 'Lee Kim' }));
  site.edit(HOME, addWidget(picture));
  assert.deepEqual(await checkContentOf(site.root), []);
});

test('check: the editor keeps a half-finished page: only the check refuses an unknown widget type or an empty button', async () => {
  const { checkContent } = await import('../src/render/validate.js');
  const page = JSON.parse(fs.readFileSync(path.join(GUIDE, HOME), 'utf8'));
  page.sections[0].widgets[1].type = 'Button';
  delete page.sections[0].widgets[0].layout;
  assert.deepEqual(checkContent('pages/pag-home.json', page), []);
});
