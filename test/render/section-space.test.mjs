import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLayout, layoutVars } from '../../src/render/layout/contain.js';
import * as layout from '../../src/render/layout/index.js';
import { parseHTML } from 'linkedom';
import { checkContent } from '../../src/render/check/validate.js';

const { clampSpaceRows, renderSections, sectionVars, siteSectionSpaceOf, siteSectionSpacePhoneOf } =
  layout;
const sec = (more = {}) => ({ id: 'sec-aaaa', widgets: [], ...more });

test('unset is 0: a site without sectionSpace adds no space', () => {
  assert.equal(siteSectionSpaceOf({}), 0);
  assert.equal(siteSectionSpaceOf({ layout: { containedCols: 96 } }), 0);
  assert.equal(siteSectionSpacePhoneOf({}), 0);
  assert.equal(layoutVars({}), '');
});

test('the site default: the same for every section', () => {
  const site = { layout: { sectionSpace: 8, sectionSpacePhone: 12 } };
  assert.equal(siteSectionSpaceOf(site), 8);
  assert.equal(siteSectionSpacePhoneOf(site), 12);
  assert.equal(layoutVars(site), '--section-space: 8; --section-space-phone: 12');
});

test("on phones, an unset phone value uses the same row count as the desktop's", () => {
  const site = { layout: { sectionSpace: 8 } };
  assert.equal(siteSectionSpacePhoneOf(site), 8);
  assert.equal(layoutVars(site), '--section-space: 8');
  assert.equal(
    layoutVars({ layout: { sectionSpace: 8, sectionSpacePhone: 0 } }),
    '--section-space: 8; --section-space-phone: 0',
  );
});

test('layout.sectionSpace is a whole number of rows from 0 to 999', () => {
  assert.deepEqual(checkLayout({ sectionSpace: 8, sectionSpacePhone: 0 }), []);
  assert.ok(checkLayout({ sectionSpace: -1 }).some((m) => m.includes('"layout.sectionSpace"')));
  assert.ok(checkLayout({ gap: 1 }).some((m) => m.includes('"layout.gap"')));
  assert.equal(clampSpaceRows(8.4), 8);
  assert.equal(clampSpaceRows(-3), 0);
  assert.equal(clampSpaceRows(2000), 999);
  assert.equal(clampSpaceRows(undefined), null);
});

test("the renderer ignores a section's sectionSpace: no --sspace / --msspace, nothing else changes", () => {
  assert.equal(sectionVars(sec()), '--rows:1;--mrows:1');
  for (const more of [{ sectionSpace: 8 }, { sectionSpace: 0 }, { sectionSpacePhone: 4 }])
    assert.equal(sectionVars(sec(more)), sectionVars(sec()));
  for (const name of [
    'sectionSpaceOf',
    'phoneSectionSpaceOf',
    'hasOwnSectionSpace',
    'hasOwnSectionSpacePhone',
  ])
    assert.equal(layout[name], undefined, name);
});


const page = (section) =>
  checkContent('pages/pag-test.json', {
    version: 1,
    id: 'pag-test',
    kind: 'page',
    sections: [section],
  });

test('spaceBelow: that many rows under the section; left out or 0, nothing changes', () => {
  assert.equal(sectionVars(sec({ spaceBelow: 6 })), '--rows:1;--mrows:1;--space-below:6');
  assert.equal(sectionVars(sec({ spaceBelow: 0 })), sectionVars(sec()));
  const { document } = parseHTML(
    `<!doctype html><html><body>${renderSections({}, {}, 'pages/pag-test.json', [sec({ spaceBelow: 6 }), sec({ id: 'sec-bbbb' })])}</body></html>`,
  );
  const [first, second] = document.querySelectorAll('section');
  assert.match(first.getAttribute('style'), /--space-below:6/);
  assert.doesNotMatch(second.getAttribute('style'), /--space-below/);
});

test('check: spaceBelow is a whole number of rows from 0 to 999', () => {
  assert.deepEqual(page(sec({ spaceBelow: 0 })), []);
  assert.deepEqual(page(sec({ spaceBelow: 12 })), []);
  for (const bad of [-1, 2.5, '8', 1000, null])
    assert.match(
      page(sec({ spaceBelow: bad })).join('\n'),
      /section 1: "spaceBelow" must be a whole number of rows from 0 to 999/,
      JSON.stringify(bad),
    );
});

test('phone.spaceBelow 0 and 999 render that value and pass ewcms check', () => {
  assert.equal(
    sectionVars(sec({ phone: { spaceBelow: 0 } })),
    '--rows:1;--mrows:1;--space-below-phone:0',
  );
  assert.equal(
    sectionVars(sec({ spaceBelow: 6, phone: { spaceBelow: 999 } })),
    '--rows:1;--mrows:1;--space-below:6;--space-below-phone:999',
  );
  assert.deepEqual(page(sec({ phone: { spaceBelow: 0 } })), []);
  assert.deepEqual(page(sec({ phone: { spaceBelow: 999 } })), []);
});

test('check: phone.spaceBelow is a whole number of rows from 0 to 999', () => {
  for (const bad of [-1, 1000, 1.5, '8'])
    assert.match(
      page(sec({ phone: { spaceBelow: bad } })).join('\n'),
      /section 1: "phone.spaceBelow" must be a whole number of rows from 0 to 999/,
      JSON.stringify(bad),
    );
});

test('desktop render values stay unchanged when phone.spaceBelow is set', () => {
  assert.equal(sectionVars(sec({ spaceBelow: 6 })), '--rows:1;--mrows:1;--space-below:6');
  assert.equal(
    sectionVars(sec({ spaceBelow: 6, phone: { spaceBelow: 2 } })),
    '--rows:1;--mrows:1;--space-below:6;--space-below-phone:2',
  );
  assert.equal(sectionVars(sec({ spaceBelow: 0 })), sectionVars(sec()));
});

test('an unset phone.spaceBelow emits no phone variable', () => {
  assert.equal(sectionVars(sec({ spaceBelow: 6 })), '--rows:1;--mrows:1;--space-below:6');
  assert.doesNotMatch(sectionVars(sec({ spaceBelow: 6, phone: { height: 'half' } })), /space-below-phone/);
  assert.doesNotMatch(sectionVars(sec()), /space-below-phone/);
});
