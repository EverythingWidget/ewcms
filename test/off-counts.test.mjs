// Off counts nowhere in the published output: a widget switched off (config.enabled false), or
// one in a section that is off, gives the page no title (<title>, the curtain) and, as a
// [param] page's main widget, builds no item pages (src/render/routes.js, layout/source.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramPage } from '../scripts/test-layout.mjs';
import { buildRoutes, pageTitle } from '../src/render/routes.js';
import { mainProblem } from '../src/render/layout/source.js';
import { contentFromFiles } from '../src/render/files.js';
import { routed } from './helpers/routed.mjs';
import { isOff } from '../src/render/layout/ids.js';

const title = (id, t, more = {}) => ({
  id,
  type: 'text',
  body: [{ style: 'title', text: [{ t }] }],
  ...more,
});
const off = { config: { enabled: false } };

test('isOff: the widget switched off, or its section', () => {
  assert.equal(isOff({}, {}), false);
  assert.equal(isOff({ config: { enabled: true } }, { enabled: true }), false);
  assert.equal(isOff(off, {}), true);
  assert.equal(isOff({}, { enabled: false }), true);
});

test("pageTitle: an off widget, or one in an off section, doesn't name the page", () => {
  const page = (...sections) => ({ sections });
  assert.equal(
    pageTitle(
      page({ id: 'sec-aaaa', widgets: [title('wdg-aaaa', 'Hidden', off), title('wdg-bbbb', 'Shown')] }),
    ),
    'Shown',
  );
  assert.equal(
    pageTitle(
      page(
        { id: 'sec-aaaa', enabled: false, widgets: [title('wdg-aaaa', 'Hidden')] },
        { id: 'sec-bbbb', widgets: [title('wdg-bbbb', 'Shown')] },
      ),
    ),
    'Shown',
  );
  assert.equal(
    pageTitle(page({ id: 'sec-aaaa', widgets: [title('wdg-aaaa', 'Hidden', off)] })),
    undefined,
  );
});

test('the built route: <title> and the curtain skip an off Text', () => {
  const c = contentFromFiles(
    routed(
      {
        about: {
          sections: [
            {
              id: 'sec-aaaa',
              widgets: [title('wdg-aaaa', 'Draft name', off), title('wdg-bbbb', 'About us')],
            },
          ],
        },
      },
      { 'site.json': { name: 'S', title: 'S' } },
    ),
  );
  const r = buildRoutes(c).routes.find((x) => x.id === 'about');
  assert.match(r.title, /About us/);
  assert.doesNotMatch(r.title, /Draft name/);
  assert.doesNotMatch(JSON.stringify(r.curtain ?? ''), /Draft name/);
});

const site = (mutate) => {
  const page = paramPage('people/[person]', 'people');
  mutate?.(page);
  return contentFromFiles(
    routed(
      { people: { title: 'People' }, 'people/[person]': page },
      {
        'site.json': { name: 'S', title: 'S' },
        'sources/people.json': {
          version: 1,
          items: [
            { id: 'itm-noor', slug: 'noor', name: 'Noor' },
            { id: 'itm-daan', slug: 'daan', name: 'Daan' },
          ],
        },
      },
    ),
  );
};
const people = (c, opts) => buildRoutes(c, opts).routes.filter((r) => r.id === 'people/[person]');

test('a [param] page whose main widget is off (or its section) builds no item pages', () => {
  assert.deepEqual(
    people(site()).map((r) => r.path),
    ['/people/noor/', '/people/daan/'],
  );
  const offWidget = site((p) => (p.sections[0].widgets[0].config.enabled = false));
  const offSection = site((p) => (p.sections[0].enabled = false));
  for (const c of [offWidget, offSection]) {
    assert.equal(mainProblem(c, 'people/[person]').kind, 'off');
    assert.deepEqual(people(c), []);
    const { warnings } = buildRoutes(c);
    assert.ok(
      warnings.some((w) => /No pages are built: the main widget is hidden \(or its section is\): show it/.test(w)),
      warnings.join('\n'),
    );
    // the editor still gets its pages to edit on, unbuilt (noindex), as today
    const ed = people(c, { unbuilt: true });
    assert.deepEqual(
      ed.map((r) => [r.path, r.unbuilt]),
      [
        ['/people/noor/', true],
        ['/people/daan/', true],
      ],
    );
  }
});
