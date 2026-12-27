import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { linkProblem } from '../../src/render/hrefs.js';
import { htmlLines, renderBody } from '../../src/render/text.js';
import { isSafeHref } from '../../src/render/hrefs.js';

const ABOUT = 'pag-lyos';
const EXTERNAL = 'https://shop.example.com/';

test('linkProblem accepts newTab true or false on any link', () => {
  assert.equal(linkProblem({ page: ABOUT, newTab: true }), null);
  assert.equal(linkProblem({ page: ABOUT, newTab: false }), null);
  assert.equal(linkProblem({ href: EXTERNAL, newTab: true }), null);
  assert.equal(linkProblem({ href: '/about/', newTab: false }), null);
  assert.equal(linkProblem({ item: { source: 'people', id: 'noor' }, newTab: true }), null);
  assert.match(linkProblem({ page: ABOUT, newTab: 'yes' }), /"newTab" must be true/);
});

test('rich-text render opens a new tab only when newTab is true, and never when it is false', () => {
  const html = (link) =>
    renderBody([{ style: 'paragraph', text: [{ t: 'Hi', link }] }], {
      href: (l) => (l.page ? '/about/' : l.href),
    });
  const on = parseHTML(`<html><body>${html({ page: ABOUT, newTab: true })}</body></html>`).document;
  const a = on.querySelector('a');
  assert.equal(a.getAttribute('target'), '_blank');
  assert.equal(a.getAttribute('rel'), 'noopener');
  const off = parseHTML(
    `<html><body>${html({ href: EXTERNAL, newTab: false })}</body></html>`,
  ).document.querySelector('a');
  assert.equal(off.getAttribute('target'), null);
  assert.equal(off.getAttribute('rel'), null);
  const ext = parseHTML(`<html><body>${html({ href: EXTERNAL })}</body></html>`).document.querySelector(
    'a',
  );
  assert.equal(ext.getAttribute('target'), '_blank');
});

test('htmlLines keeps newTab from data-ts-link and from a pasted target=_blank', () => {
  const own = { page: ABOUT, newTab: true };
  const { document } = parseHTML(
    `<html><body><p><a href="/about/" data-ts-link='${JSON.stringify(own)}'>About</a> <a href="${EXTERNAL}" target="_blank">Shop</a></p></body></html>`,
  );
  assert.deepEqual(htmlLines(document.body, isSafeHref)[0].text, [
    { t: 'About', link: own },
    { t: ' ' },
    { t: 'Shop', link: { href: EXTERNAL, newTab: true } },
  ]);
});
