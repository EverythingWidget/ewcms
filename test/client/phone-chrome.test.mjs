import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sass from 'sass';
import { fileURLToPath } from 'node:url';

const styles = fileURLToPath(new URL('../../src/client/styles/', import.meta.url));
const compile = (name) => sass.compile(styles + '_' + name + '.scss', { loadPaths: [styles] }).css;
const phoneBlock = (css) => css.slice(css.indexOf('@media (max-width: 900px)'));
const rule = (css, selector) => {
  const at = Math.max(css.indexOf(selector + ' {'), css.indexOf(selector + ','));
  return at < 0 ? '' : css.slice(at, css.indexOf('}', at));
};

test('on phone the header grid drops the desktop column grid so a col 1 logo stays inside the padding', () => {
  const phone = phoneBlock(compile('chrome'));
  const grid = rule(phone, '.header__grid');
  assert.match(grid, /display: flex/);
  assert.match(grid, /margin-inline: 0/);
  const logo = rule(phone, '.header__grid > [data-header-item=logo]');
  assert.match(logo, /grid-column: auto/);
  assert.match(logo, /margin-left: 0/);
});

test('the footer and its consent strip end flush with no bottom margin', () => {
  assert.match(rule(compile('consent'), '.site-footer__consent'), /margin: 0/);
  const footer = rule(compile('chrome'), '.site-footer');
  assert.match(footer, /margin-bottom: 0/);
  assert.match(footer, /display: flow-root/);
});
