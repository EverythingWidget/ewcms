import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, preprocess } from 'svelte/compiler';
import * as sass from 'sass';
import { cleanup, document, load, window } from '../helpers/dom.mjs';

const controlFile = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../src/editor/svelte/controls/SegmentedControl.svelte',
);

let mount;
let unmount;
let flushSync;
let Segmented;

before(async () => {
  ({ Component: Segmented, mount, unmount, flushSync } = await load('SegmentedControl.svelte'));
});

after(cleanup);

const OPTIONS = [
  { value: 'a', text: 'Alpha' },
  { value: 'b', text: 'Beta' },
  { value: 'c', text: 'Gamma' },
];

function setup(props) {
  const target = document.createElement('div');
  document.body.append(target);
  const calls = [];
  const log = [];
  const app = mount(Segmented, {
    target,
    props: {
      options: OPTIONS,
      label: 'Pick',
      ...props,
      onchange: (v) => {
        calls.push(v);
        log.push(`change:${v}`);
      },
      onfocus: () => log.push('focus'),
    },
  });
  flushSync();
  const group = target.firstElementChild;
  const buttons = () => [...group.querySelectorAll('button')];
  // linkedom has no KeyboardEvent, and Svelte redefines currentTarget on the event it delegates:
  // a plain event with that property left configurable
  const fire = (i, type, extra) => {
    const ev = Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), extra);
    Object.defineProperty(ev, 'currentTarget', { configurable: true, writable: true, value: null });
    buttons()[i].dispatchEvent(ev);
    return ev;
  };
  const key = (i, k) => fire(i, 'keydown', { key: k });
  const click = (i) => fire(i, 'click');
  return {
    group,
    buttons,
    key,
    click,
    calls,
    log,
    done: () => (unmount(app), target.remove()),
  };
}

test('radio (the default): a radiogroup of radios, the picked one active, one tab stop', () => {
  const s = setup({ value: 'b' });
  assert.equal(s.group.getAttribute('role'), 'radiogroup');
  assert.equal(s.group.getAttribute('aria-label'), 'Pick');
  assert.ok(s.group.classList.contains('segmented-control'));
  assert.deepEqual(
    s.buttons().map((b) => b.getAttribute('role')),
    ['radio', 'radio', 'radio'],
  );
  assert.deepEqual(
    s.buttons().map((b) => b.getAttribute('aria-checked')),
    ['false', 'true', 'false'],
  );
  assert.deepEqual(
    s.buttons().map((b) => b.classList.contains('is-selected')),
    [false, true, false],
  );
  assert.deepEqual(
    s.buttons().map((b) => b.getAttribute('tabindex')),
    ['-1', '0', '-1'],
  );
  assert.deepEqual(
    s.buttons().map((b) => b.textContent.trim()),
    ['Alpha', 'Beta', 'Gamma'],
  );
  s.done();
});

test('radio: with nothing picked the first option is the tab stop', () => {
  const s = setup({ value: 'zzz' });
  assert.deepEqual(
    s.buttons().map((b) => b.getAttribute('tabindex')),
    ['0', '-1', '-1'],
  );
  assert.ok(s.buttons().every((b) => b.getAttribute('aria-checked') === 'false'));
  s.done();
});

test('radio: Right and Down pick the next, Left and Up the previous, wrapping at the ends', () => {
  const s = setup({ value: 'a' });
  s.key(0, 'ArrowRight');
  s.key(1, 'ArrowDown');
  s.key(2, 'ArrowRight');
  s.key(0, 'ArrowLeft');
  s.key(2, 'ArrowUp');
  assert.deepEqual(s.calls, ['b', 'c', 'a', 'c', 'b']);
  s.done();
});

test('radio: Home and End jump to the first and the last; the key is not left to scroll', () => {
  const s = setup({ value: 'b' });
  const end = s.key(1, 'End');
  const home = s.key(1, 'Home');
  assert.deepEqual(s.calls, ['c', 'a']);
  assert.ok(end.defaultPrevented && home.defaultPrevented);
  assert.ok(!s.key(1, 'a').defaultPrevented);
  assert.equal(s.calls.length, 2);
  s.done();
});

test('radio: a click picks, the picked one too; onfocus comes before every pick', () => {
  const s = setup({ value: 'a' });
  s.click(1);
  s.click(0);
  s.key(0, 'ArrowRight');
  assert.deepEqual(s.calls, ['b', 'a', 'b']);
  assert.deepEqual(s.log, ['focus', 'change:b', 'focus', 'change:a', 'focus', 'change:b']);
  s.done();
});

test('radio: disabled and off options are skipped by the arrow keys and ignore a click', () => {
  const s = setup({
    value: 'a',
    options: [
      { value: 'a', text: 'A' },
      { value: 'b', text: 'B', disabled: true },
      { value: 'c', text: 'C', off: true, title: 'not here' },
      { value: 'd', text: 'D' },
    ],
  });
  s.key(0, 'ArrowRight');
  s.key(3, 'ArrowRight');
  s.click(2);
  s.click(1);
  assert.deepEqual(s.calls, ['d', 'a']);
  assert.equal(s.buttons()[2].getAttribute('aria-disabled'), 'true');
  assert.ok(s.buttons()[2].classList.contains('is-off'));
  assert.equal(s.buttons()[2].getAttribute('title'), 'not here');
  assert.ok(s.buttons()[1].hasAttribute('disabled'));
  s.done();
});

test('buttons mode: a role=group of plain buttons, each its own onclick, nothing picked, no arrow keys', () => {
  const hits = [];
  const s = setup({
    mode: 'buttons',
    value: 'a',
    options: [
      { value: 'up', text: 'Bring forward', onclick: () => hits.push('up') },
      { value: 'down', text: 'Send backward', onclick: () => hits.push('down') },
    ],
  });
  assert.equal(s.group.getAttribute('role'), 'group');
  for (const b of s.buttons()) {
    assert.equal(b.getAttribute('role'), null);
    assert.equal(b.getAttribute('aria-checked'), null);
    assert.equal(b.getAttribute('tabindex'), null);
    assert.ok(!b.classList.contains('is-selected'));
  }
  s.click(1);
  s.click(0);
  s.click(0);
  const arrow = s.key(0, 'ArrowRight');
  assert.deepEqual(hits, ['down', 'up', 'up']);
  assert.ok(!arrow.defaultPrevented);
  assert.deepEqual(s.calls, []);
  s.done();
});

test('buttons mode without an onclick on an option: onchange(value)', () => {
  const s = setup({ mode: 'buttons', options: OPTIONS });
  s.click(2);
  assert.deepEqual(s.calls, ['c']);
  s.done();
});

test('all icon-only options: the control is marked as fitting; any option with text makes it fill', () => {
  const icons = setup({
    options: [
      { value: 'd', icon: 'desktop', label: 'Desktop' },
      { value: 'p', icon: 'mobile', label: 'Phone' },
    ],
    value: 'd',
  });
  assert.ok(icons.group.classList.contains('segmented-control--fit'));
  icons.done();
  const mixed = setup({
    options: [
      { value: 'd', icon: 'desktop', label: 'Desktop' },
      { value: 'p', icon: 'mobile', text: 'Phone', label: 'Phone' },
    ],
    value: 'd',
  });
  assert.ok(!mixed.group.classList.contains('segmented-control--fit'));
  mixed.done();
});

test('an icon-only option has no visible text, and its label is the accessible name', () => {
  const s = setup({
    options: [
      { value: 'd', icon: 'desktop', label: 'Desktop' },
      { value: 'p', icon: 'mobile', label: 'Phone' },
    ],
    value: 'd',
  });
  const [d] = s.buttons();
  assert.equal(d.getAttribute('aria-label'), 'Desktop');
  assert.equal(d.textContent.trim(), '');
  assert.ok(d.querySelector('i.fa-desktop'));
  s.click(1);
  assert.deepEqual(s.calls, ['p']);
  s.done();
});

test('drawn renders the icon without a content snippet', () => {
  const s = setup({
    options: [
      { value: 'bar', drawn: 'cookie-bar', label: 'Bar' },
      { value: 'pill', drawn: 'cookie-pill', label: 'Pill' },
    ],
    value: 'bar',
  });
  assert.ok(s.buttons()[0].querySelector('svg'));
  assert.equal(s.buttons()[0].textContent.trim(), '');
  assert.equal(s.buttons()[0].getAttribute('aria-label'), 'Bar');
  s.done();
});

test('variant="tiles" renders a picture and a label per tile; arrow keys, Home and End still move and pick', () => {
  const s = setup({
    variant: 'tiles',
    value: 'bar',
    options: [
      { value: 'bar', drawn: 'cookie-bar', text: 'Bar' },
      { value: 'pill', drawn: 'cookie-pill', text: 'Pill' },
    ],
  });
  assert.ok(s.group.classList.contains('segmented-control--tiles'));
  const tiles = s.buttons();
  assert.equal(tiles.length, 2);
  assert.ok(tiles[0].querySelector('.segmented-control__pic svg'));
  assert.equal(tiles[0].querySelector('.segmented-control__caption').textContent, 'Bar');
  assert.equal(tiles[1].querySelector('.segmented-control__caption').textContent, 'Pill');
  s.key(0, 'ArrowRight');
  s.key(1, 'Home');
  s.key(0, 'End');
  assert.deepEqual(s.calls, ['pill', 'bar', 'pill']);
  s.done();
});

test('a tiles control with 2 options still lays out on the 4-column grid', async () => {
  const s = setup({
    variant: 'tiles',
    value: 'bar',
    options: [
      { value: 'bar', drawn: 'cookie-bar', text: 'Bar' },
      { value: 'pill', drawn: 'cookie-pill', text: 'Pill' },
    ],
  });
  assert.ok(s.group.classList.contains('segmented-control--tiles'));
  assert.equal(s.buttons().length, 2);
  s.done();

  const src = await readFile(controlFile, 'utf8');
  const pre = await preprocess(
    src,
    {
      style: ({ content, attributes, filename }) => {
        if (attributes.lang !== 'scss') return { code: content };
        return { code: sass.compileString(content, { loadPaths: [dirname(filename)] }).css };
      },
    },
    { filename: controlFile },
  );
  const css = compile(pre.code, { filename: controlFile, css: 'external' }).css.code;
  const tilesRule = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].find(
    (m) =>
      m[1].includes('.segmented-control--tiles') &&
      !m[1].includes(':has(') &&
      m[2].includes('grid-template-columns'),
  );
  assert.ok(tilesRule, 'tiles look defines a grid-template-columns rule');
  assert.match(tilesRule[2], /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.doesNotMatch(css, /:has\(/);
});

test('unknown variant values are not accepted (only bar and tiles)', () => {
  const s = setup({ variant: 'icon', value: 'a' });
  assert.ok(s.group.classList.contains('segmented-control--bar'));
  assert.ok(!s.group.classList.contains('segmented-control--icon'));
  assert.ok(!s.group.classList.contains('segmented-control--tiles'));
  assert.deepEqual(
    s.buttons().map((b) => b.textContent.trim()),
    ['Alpha', 'Beta', 'Gamma'],
  );
  s.done();
  const tiles = setup({ variant: 'tiles', value: 'a' });
  assert.ok(tiles.group.classList.contains('segmented-control--tiles'));
  tiles.done();
});

test('swatch options render decorative swatches beside labels and remain selectable', () => {
  const s = setup({
    value: 'line',
    options: [
      { value: 'line', text: 'Line', swatch: '#aaaaaa' },
      { value: 'text', text: 'Text', swatch: '#111111' },
      { value: 'accent', text: 'Accent', swatch: '#cc5500' },
    ],
  });
  const btns = s.buttons();
  assert.deepEqual(
    btns.map((b) => b.textContent.trim()),
    ['Line', 'Text', 'Accent'],
  );
  assert.ok(btns.every((b) => b.querySelector('[aria-hidden="true"]')));
  s.click(2);
  assert.deepEqual(s.calls, ['accent']);
  s.done();
});
