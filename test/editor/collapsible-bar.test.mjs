import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from '../helpers/dom.mjs';

let mount;
let unmount;
let flushSync;
let createRawSnippet;
let Collapsible;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  ({ Component: Collapsible, mount, unmount, flushSync, createRawSnippet } = await load('controls/Collapsible.svelte'));
});
after(cleanup);

function setup(props = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  const bar = createRawSnippet(() => ({
    render: () =>
      '<span><input type="checkbox" class="switch" role="switch"><span class="count">3</span></span>',
  }));
  const children = createRawSnippet(() => ({ render: () => '<p class="in">Body</p>' }));
  const app = mount(Collapsible, { target, props: { title: 'CTA button', bar, children, ...props } });
  flushSync();
  const isOpen = () => target.querySelector('.card__head').getAttribute('aria-expanded') === 'true';
  const click = (el) => {
    el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };
  return { target, isOpen, click, $: (sel) => target.querySelector(sel), done: () => (unmount(app), target.remove()) };
}

test("a click on the bar's padding or a plain label in it toggles it", () => {
  const c = setup({ open: false });
  assert.equal(c.isOpen(), false);
  c.click(c.$('.card__bar'));
  assert.equal(c.isOpen(), true);
  c.click(c.$('.count'));
  assert.equal(c.isOpen(), false);
  c.done();
});

test("the bar's own controls act alone: they do not toggle it", () => {
  const c = setup({ open: false });
  c.click(c.$('.switch'));
  assert.equal(c.isOpen(), false);
  c.done();
});

test('the title button toggles once, its own click, and not twice through the bar', () => {
  const c = setup({ open: false });
  c.click(c.$('.card__title'));
  assert.equal(c.isOpen(), true);
  c.click(c.$('.card__head'));
  assert.equal(c.isOpen(), false);
  c.done();
});

test("closed: a click on the card's padding (around the bar) opens it; open, it does not close it", () => {
  const c = setup({ open: false });
  c.click(c.$('.collapsible'));
  assert.equal(c.isOpen(), true);
  c.click(c.$('.collapsible'));
  assert.equal(c.isOpen(), true, 'open: only the bar toggles');
  c.done();
});
