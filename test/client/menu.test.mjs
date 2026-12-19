import { mock } from 'bun:test';
mock.module('@site-content/animations.json', () => ({
  default: { transitions: { menu: { open: { duration: 0 }, close: { duration: 0 } } } },
}));
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { header, phoneMenu } from '../../src/render/shell/header.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function setupMenuDom() {
  const ctx = {
    site: { name: 'Demo', social: [] },
    header: {
      version: 1,
      header: [
        {
          id: 'mn-a',
          label: 'Treatments',
          href: '/treatments/',
          all: 'All treatments',
          children: [{ id: 'mn-a1', label: 'Acne', href: '/treatments/acne/' }],
        },
        {
          id: 'mn-b',
          label: 'Shop',
          href: '/shop/',
          children: [{ id: 'mn-b1', label: 'Serums', href: '/shop/serums/' }],
        },
      ],
    },
    routes: [
      { id: 'pag-a', path: '/treatments/', name: 'Treatments' },
      { id: 'pag-a1', path: '/treatments/acne/', name: 'Acne' },
      { id: 'pag-b', path: '/shop/', name: 'Shop' },
      { id: 'pag-b1', path: '/shop/serums/', name: 'Serums' },
    ],
    strings: { header: { main: 'Main', menu: 'Menu', close: 'Close', phone: 'Menu' } },
  };
  const { document, window } = parseHTML('<!doctype html><html><body></body></html>');
  document.body.innerHTML = header(ctx) + phoneMenu(ctx);
  window.history = { scrollRestoration: 'auto' };
  Object.assign(globalThis, {
    document,
    window,
    history: window.history,
    requestAnimationFrame: (f) => setTimeout(f, 16),
    cancelAnimationFrame: clearTimeout,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ addEventListener() {}, matches: false }),
  });
  return { document, window };
}

const fire = (el, event) => {
  try {
    el.dispatchEvent(event);
  } catch {
    // linkedom has no CSS engine for GSAP tweens
  }
};

test('desktop hover opens dropdown, grace delay closes on leave, entering another closes previous', async () => {
  const { document, window } = setupMenuDom();
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();

  const [groupA, groupB] = [...document.querySelectorAll('.nav__group')];
  const toggleA = groupA.querySelector('[data-dropdown-toggle]');
  const panelA = document.getElementById(toggleA.getAttribute('aria-controls'));
  const toggleB = groupB.querySelector('[data-dropdown-toggle]');
  const panelB = document.getElementById(toggleB.getAttribute('aria-controls'));

  fire(groupA, new window.Event('mouseenter'));
  assert.equal(toggleA.getAttribute('aria-expanded'), 'true');
  assert.equal(panelA.hidden, false);

  fire(groupA, new window.Event('mouseleave'));
  await wait(40);
  assert.equal(toggleA.getAttribute('aria-expanded'), 'true');
  fire(groupA, new window.Event('mouseenter'));
  await wait(140);
  assert.equal(toggleA.getAttribute('aria-expanded'), 'true');
  assert.equal(panelA.hidden, false);

  fire(groupB, new window.Event('mouseenter'));
  assert.equal(toggleA.getAttribute('aria-expanded'), 'false');
  assert.equal(panelA.hidden, true);
  assert.equal(toggleB.getAttribute('aria-expanded'), 'true');
  assert.equal(panelB.hidden, false);

  fire(groupB, new window.Event('mouseleave'));
  await wait(160);
  assert.equal(toggleB.getAttribute('aria-expanded'), 'false');
  assert.equal(panelB.hidden, true);
});

test('click toggle and Escape still open and close desktop dropdown', async () => {
  const { document, window } = setupMenuDom();
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();

  const toggle = document.querySelector('[data-dropdown-toggle]');
  const panel = document.getElementById(toggle.getAttribute('aria-controls'));

  fire(toggle, new window.Event('click', { bubbles: true }));
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);

  const esc = new window.Event('keydown', { bubbles: true });
  esc.key = 'Escape';
  fire(document, esc);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.hidden, true);
});

test('mobile submenu button toggles aria-expanded and .mmenu__sub visibility', async () => {
  const { document, window } = setupMenuDom();
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();

  const toggle = document.querySelector('[data-mmenu-toggle]');
  const sub = document.getElementById(toggle.getAttribute('aria-controls'));
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(sub.hidden, true);

  toggle.dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(sub.hidden, false);

  toggle.dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(sub.hidden, true);
});
