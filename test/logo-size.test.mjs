// The header logo's size (#160): header.json "logoSize", a step (src/render/logo-size.js), not
// free px. Left out, the theme's --logo-size, as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { header } from '../src/render/shell/header.js';
import { checkContent } from '../src/render/validate.js';
import { LOGO_SIZES } from '../src/render/logo-size.js';
import { SITE_A } from './fixtures/index.mjs';

const base = loadContent(SITE_A);
const { routes } = buildRoutes(base);

const logo = (more) => {
  const ctx = { ...base, routes, header: { ...base.header, ...more } };
  const { document } = parseHTML(`<!doctype html><html><body>${header(ctx)}</body></html>`);
  return document.querySelector('a.header__logo');
};

test('logoSize: small, medium or large sets the logo’s size; left out, the theme’s', () => {
  assert.deepEqual(LOGO_SIZES, { small: 22, medium: 30, large: 40 });
  assert.equal(logo({ logoSize: 'large' }).getAttribute('style'), '--logo-size: 40px');
  assert.equal(logo({ logoSize: 'small' }).getAttribute('style'), '--logo-size: 22px');
  assert.equal(logo({}).hasAttribute('style'), false);
  // an image logo takes it too (it is 1em high)
  const img = logo({ logo: 'people/noor-vermeer/01.jpg', logoSize: 'medium' });
  assert.equal(img.getAttribute('style'), '--logo-size: 30px');
  assert.ok(img.querySelector('img'));
});

test('check: logoSize must be one of the steps', () => {
  const problems = (more) => checkContent('header.json', { version: 1, header: [], ...more });
  for (const size of Object.keys(LOGO_SIZES)) assert.deepEqual(problems({ logoSize: size }), []);
  for (const bad of ['40px', 40, 'huge'])
    assert.match(
      problems({ logoSize: bad }).join('\n'),
      /"logoSize" must be one of small, medium, large \(the header logo's size\)/,
      JSON.stringify(bad),
    );
});
