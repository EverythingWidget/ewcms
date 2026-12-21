import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTAINED,
  checkLayout,
  containedOf,
  containedWidth,
  layoutVars,
} from '../../src/render/layout/contain.js';
import { checkContent } from '../../src/render/check/validate.js';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { renderRoute } from '../../src/render/render.js';
import { SITE_A } from '../fixtures/index.mjs';

test('contained width: N columns of the full-width cell, at least the side margins from the edges', () => {
  assert.equal(CONTAINED, 115);
  for (const vw of [1280, 1366, 1440, 1536, 1920]) {
    const pad = Math.min(40, Math.max(16, vw * 0.026));
    assert.ok(Math.abs(containedWidth(vw) - (vw - 2 * pad)) < 0.01, String(vw));
  }
  assert.ok(Math.abs(containedWidth(2560) - (2560 * 115) / 120) < 0.01);
  assert.equal(containedWidth(1440, 100), 1200);
  assert.equal(containedWidth(1440, 120), 1440 - 2 * 37.44);
  assert.equal(containedOf({}), 115);
  assert.equal(containedOf({ layout: { containedCols: 96 } }), 96);
  assert.equal(containedOf({ layout: { containedCols: 20 } }), 115);
  assert.equal(layoutVars({}), '');
  assert.equal(layoutVars({ layout: { containedCols: 96 } }), '--contain: 96');
  assert.equal(layoutVars({ layout: { sectionSpace: 8 } }), '--section-space: 8');
  assert.equal(
    layoutVars({ layout: { containedCols: 96, sectionSpace: 8, sectionSpacePhone: 0 } }),
    '--contain: 96; --section-space: 8; --section-space-phone: 0',
  );
  assert.equal(layoutVars({ layout: { sectionSpace: 0 } }), '');
});

test('contained width: validated in theme.json, and on the page as --contain', () => {
  assert.deepEqual(checkLayout(undefined), []);
  assert.deepEqual(checkLayout({ containedCols: 100 }), []);
  assert.deepEqual(checkLayout(3), [
    '"layout" must be an object { containedCols, maxWidth, sectionSpace, sectionSpacePhone, radius, buttons, nav, list }',
  ]);
  assert.deepEqual(checkLayout({ containedCols: 59, gap: 1 }), [
    '"layout.containedCols" must be a whole number of columns from 60 to 120',
    '"layout.gap" is not a layout setting',
  ]);
  assert.deepEqual(checkLayout({ containedCols: 100.5 }).length, 1);
  assert.deepEqual(checkLayout({ sectionSpace: 8, sectionSpacePhone: 0 }), []);
  assert.deepEqual(checkLayout({ sectionSpace: -1 }), [
    '"layout.sectionSpace" must be a whole number of rows from 0 to 999',
  ]);
  const content = loadContent(SITE_A);
  assert.deepEqual(content.theme.layout, { containedCols: 96 });
  const bad = { version: 1, layout: { containedCols: 121 } };
  assert.match(checkContent('theme.json', bad).join('\n'), /layout.containedCols/);
  const { routes } = buildRoutes(content);
  const about = routes.find((r) => r.path === '/about/');
  const head = (theme, site = content.site) => renderRoute(about, { ...content, site, theme }).head;
  assert.doesNotMatch(head({}), /--contain/);
  assert.doesNotMatch(head({ layout: { containedCols: 115 } }), /--contain/);
  assert.match(head({ layout: { containedCols: 100 } }), /--contain: 100;/);
  assert.doesNotMatch(head({}, { ...content.site, layout: { containedCols: 100 } }), /--contain/);
});

test('layout.maxWidth emits --max-width only when set', () => {
  assert.equal(layoutVars({ layout: { maxWidth: 1700 } }), '--max-width: 1700px');
  assert.equal(layoutVars({ layout: {} }), '');
});

test('checkLayout accepts maxWidth 600..4000 and rejects others', () => {
  for (const v of [600, 1700, 4000]) assert.deepEqual(checkLayout({ maxWidth: v }), []);
  for (const v of [599, 4001, 1200.5, '1200'])
    assert.equal(checkLayout({ maxWidth: v }).length, 1, String(v));
});

test('containedWidth caps at maxWidth on wide viewports', () => {
  assert.equal(containedWidth(2560, 115, 1700), 1700);
  assert.equal(containedWidth(1440, 100, 1700), 1200);
});
