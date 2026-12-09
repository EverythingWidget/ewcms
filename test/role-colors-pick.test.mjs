// Sections (page and footer), the header and the phone menu pick a role colors (colour plan
// step 2): class rc-<name>, validated; a section that picks one paints its background edge to edge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { renderSections, sectionClass } from '../src/render/layout/index.js';
import { header, phoneMenu } from '../src/render/shell/header.js';
import { footer } from '../src/render/shell/footer.js';
import { checkContent } from '../src/render/validate.js';
import { ROLE_COLORS_NAMES } from '../src/render/colors.js';
import { warnings } from '../scripts/test-layout.mjs';
import { SITE_A } from './fixtures/index.mjs';

const base = loadContent(SITE_A);
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ctxWith = (more) => {
  const content = { ...base, ...more };
  return { ...content, routes: buildRoutes(content).routes, curtains: {} };
};
const page = (section) => ({ version: 1, kind: 'page', id: 'pag-ctpk', sections: [{ id: 'sec-ctpk', widgets: [], ...section }] });

test('a section\'s roleColorsName is its class rc-<name>; none or an unknown one: no class', () => {
  for (const name of ROLE_COLORS_NAMES) assert.equal(sectionClass({ roleColorsName: name }), `sec rc-${name}`);
  assert.equal(sectionClass({ width: 'full', roleColorsName: 'dark' }), 'sec sec--full rc-dark');
  assert.equal(sectionClass({}), 'sec');
  assert.equal(sectionClass({ roleColorsName: 'blue' }), 'sec');
  const ctx = ctxWith({});
  const route = ctx.routes[0];
  const [html] = warnings(() =>
    renderSections(ctx, route, 'pages/pag-xpage.json', [{ id: 'sec-ctp1', roleColorsName: 'light', widgets: [] }]),
  );
  assert.match(html, /<section class="sec rc-light"/);
});

test('validated: a section (page or footer) and header.json name a known role colors', () => {
  assert.deepEqual(checkContent('pages/pag-xpage.json', page({ roleColorsName: 'accent' })), []);
  assert.deepEqual(checkContent('pages/pag-xpage.json', page({ roleColorsName: 'blue' })), [
    'section 1: "roleColorsName" must be one of the role colors: "lightest", "light", "accent", "dark", "darkest", not "blue"',
  ]);
  assert.match(
    checkContent('footer.json', { version: 1, kind: 'footer', sections: [{ id: 'sec-ctf1', roleColorsName: 'x', widgets: [] }] }).join('\n'),
    /"roleColorsName" must be one of the role colors/,
  );
  assert.deepEqual(checkContent('header.json', { ...base.header, roleColorsName: 'darkest' }), []);
  assert.deepEqual(checkContent('header.json', { ...base.header, roleColorsName: 'Dark' }), [
    '"roleColorsName" must be one of the role colors: "lightest", "light", "accent", "dark", "darkest", not "Dark"',
  ]);
});

test('the header and the phone menu carry header.json\'s role colors; left out, the site\'s (none)', () => {
  const on = ctxWith({ header: { ...base.header, roleColorsName: 'dark' } });
  assert.match(header(on), /<header class="header rc-dark" data-header>/);
  assert.match(phoneMenu(on), /<div class="mmenu rc-dark" id="phone-menu"/);
  const off = ctxWith({});
  assert.match(header(off), /<header class="header" data-header>/);
  assert.match(phoneMenu(off), /<div class="mmenu" id="phone-menu"/);
});

test('footer sections pick one like page sections', () => {
  const ctx = ctxWith({ footer: { version: 1, kind: 'footer', sections: [{ id: 'sec-ctf2', roleColorsName: 'lightest', widgets: [] }] } });
  const [html] = warnings(() => footer(ctx, ctx.routes[0]));
  assert.match(html, /<section class="sec rc-lightest"/);
});

test('a section with a theme paints its background edge to edge (the section box is full width)', () => {
  const css = read('src/client/styles/_layout.scss');
  assert.match(css, /\.sec\[class\*=' rc-'\] \{\s*background-color: var\(--color-background\);\s*color: var\(--color-text\);/);
  // the contained width is the section's padding, not its box
  assert.match(css, /\.sec \{[\s\S]*?padding: 0 var\(--cpad\);/);
});
