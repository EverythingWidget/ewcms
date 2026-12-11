// Space between sections, in grid rows (F90): site-wide only, theme.json layout.sectionSpace /
// layout.sectionSpacePhone (Theme › Layout).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkLayout, layoutVars } from '../src/render/layout/contain.js';
import * as layout from '../src/render/layout/index.js';
import { sveltePath } from './helpers/svelte-files.mjs';

const { clampSpaceRows, sectionVars, siteSectionSpaceOf, siteSectionSpacePhoneOf } = layout;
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

test('the renderer ignores a section\'s sectionSpace: no --sspace / --msspace, nothing else changes', () => {
  assert.equal(sectionVars(sec()), '--rows:1;--mrows:1');
  for (const more of [{ sectionSpace: 8 }, { sectionSpace: 0 }, { sectionSpacePhone: 4 }])
    assert.equal(sectionVars(sec(more)), sectionVars(sec()));
  // the per-section helpers are gone too
  for (const name of ['sectionSpaceOf', 'phoneSectionSpaceOf', 'hasOwnSectionSpace', 'hasOwnSectionSpacePhone'])
    assert.equal(layout[name], undefined, name);
});

test('the first visible page section keeps --nav-h; later sections and the footer use the site space', () => {
  const css = readFileSync(new URL('../src/client/styles/_layout.scss', import.meta.url), 'utf8');
  assert.match(css, /padding-top: calc\(var\(--section-space, 0\) \* var\(--cell\)\);/);
  assert.match(
    css,
    /padding-top: calc\(var\(--section-space-phone, var\(--section-space, 0\)\) \* var\(--cell\)\);/,
  );
  assert.doesNotMatch(css, /--sspace|--msspace/);
  assert.match(
    css,
    /\[data-router-view\] > \.sec:nth-child\(1 of :not\(\[hidden\]\)\) \{\s*padding-top: var\(--nav-h\);/,
  );
  // two of these (desktop context and the phone breakpoint)
  assert.equal(
    [
      ...css.matchAll(
        /\[data-router-view\] > \.sec:nth-child\(1 of :not\(\[hidden\]\)\) \{\s*padding-top: var\(--nav-h\);/g,
      ),
    ].length,
    2,
  );
  // the footer is not under [data-router-view], so its first section keeps the space
  assert.doesNotMatch(css, /data-footer.*padding-top: var\(--nav-h\)/s);
  assert.doesNotMatch(css, /\.site-footer[^{]*padding-top: var\(--nav-h\)/);
});

test('the editor: Theme › Layout keeps the site fields; the section popup has no space field', () => {
  const read = (f) => readFileSync(new URL(`../${sveltePath(f)}`, import.meta.url), 'utf8');
  const site = read('theme/ThemePanel.svelte');
  const section = read('sections/SectionSettings.svelte');
  assert.match(site, /label="Space between sections"/);
  assert.match(site, /label="Space between sections \(phone\)"/);
  assert.match(site, /layout\/sectionSpace/);
  assert.match(site, /layout\/sectionSpacePhone/);
  assert.doesNotMatch(site, /A section can override/);
  assert.doesNotMatch(section, /Space above this section|sectionSpace|SectionSpace/);
  assert.doesNotMatch(read('sections/SectionPopup.svelte'), /Space above this section/);
  const ops = readFileSync(new URL('../src/editor/layout-ops.js', import.meta.url), 'utf8');
  assert.doesNotMatch(ops, /sectionSpace/);
});
