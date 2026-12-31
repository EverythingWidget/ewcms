import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sass from 'sass';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { header } from '../../src/render/shell/header.js';
import { headerLookOf } from '../../src/render/theme/header-look.js';

const styles = fileURLToPath(new URL('../../src/client/styles/', import.meta.url));
const compile = (name) => sass.compile(styles + '_' + name + '.scss', { loadPaths: [styles] }).css;
const phoneBlock = (css) => css.slice(css.indexOf('@media (max-width: 760px)'));
const rule = (css, selector) => {
  const at = Math.max(css.indexOf(selector + ' {'), css.indexOf(selector + ','));
  return at < 0 ? '' : css.slice(at, css.indexOf('}', at));
};

test('on phone the header grid drops the desktop column grid so a col 1 logo stays inside the padding', () => {
  const phone = phoneBlock(compile('chrome'));
  const grid = rule(phone, '.header__grid');
  assert.match(grid, /display: flex/);
  assert.match(grid, /margin-inline: 0/);
  assert.match(grid, /min-width: 0/);
  const logo = rule(phone, '.header__grid > [data-header-item=logo]');
  assert.match(logo, /grid-column: auto/);
  assert.match(logo, /align-self: center/);
  assert.match(logo, /margin-left: 0/);
  assert.doesNotMatch(phone, /\[data-header-item=logo\]:not\(\[data-placed\]\)/);
  assert.doesNotMatch(phone, /\[data-header-item=logo\]\[data-placed\]:has\(img\) \{/);
});

test('on phone placed image logos are bounded by --logo-size while desktop logoArea stays stretched', () => {
  const css = compile('chrome');
  const desktopPlacedImg = rule(
    css.slice(0, css.indexOf('@media (max-width: 760px)')),
    '.header:not([data-menu-collapsed]) .header__grid > [data-header-item=logo][data-placed]:has(img) img',
  );
  assert.match(desktopPlacedImg, /width: 100%/);
  assert.match(desktopPlacedImg, /height: 100%/);

  const phone = phoneBlock(css);
  const phoneLogo = rule(phone, '.header__grid > [data-header-item=logo]');
  assert.match(phoneLogo, /align-self: center/);
  assert.match(phoneLogo, /max-width: 100%/);

  const phoneImg = rule(phone, '.header__grid > [data-header-item=logo] img');
  assert.match(phoneImg, /height: var\(--logo-size, 40px\)/);
  assert.match(phoneImg, /max-height: var\(--logo-size, 40px\)/);
  assert.match(phoneImg, /width: auto/);
  assert.match(phoneImg, /max-width: 100%/);
  assert.match(phoneImg, /object-fit: contain/);
  assert.match(phoneImg, /object-position: left center/);
});

test('rendered header with logoArea and logoSize emits --logo-size on the placed logo element', () => {
  const ctx = {
    site: { name: 'Demo', social: [] },
    header: headerLookOf(
      { version: 1, header: { logoSize: 36 } },
      {
        version: 1,
        menu: [],
        logo: 'logo.png',
        logoArea: { col: 1, span: 16, row: 1, rows: 4 },
      },
    ),
    images: { 'logo.png': { width: 288, height: 346 } },
    routes: [],
    strings: {
      header: { main: 'Main', menu: 'Menu', close: 'Close', phone: 'Menu', home: '{name}' },
    },
  };
  const { document } = parseHTML(header(ctx));
  const logo = document.querySelector('[data-header-item="logo"]');
  assert.ok(logo);
  assert.equal(logo.hasAttribute('data-placed'), true);
  const style = logo.getAttribute('style') || '';
  assert.match(style, /--logo-size:\s*36px/);
  assert.match(style, /--c:\s*1/);
});

test('the footer and its consent strip end flush with no bottom margin', () => {
  assert.match(rule(compile('consent'), '.site-footer__consent'), /margin: 0/);
  const footer = rule(compile('chrome'), '.site-footer');
  assert.match(footer, /margin-bottom: 0/);
  assert.match(footer, /display: flow-root/);
});
