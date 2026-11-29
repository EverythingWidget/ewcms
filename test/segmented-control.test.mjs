// SegmentedControl: the one segmented group. Behaviour: the radio mode (roles, one tab stop, the
// arrow keys with wrapping, Home / End, a click on the picked one) and the buttons mode. The
// component is compiled and mounted for real (linkedom), no hand-made copy of its logic.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import { compile } from 'svelte/compiler';

let dir;
let mount;
let unmount;
let flushSync;
let Segmented;
const { window, document } = parseHTML('<!doctype html><html><body></body></html>');

before(async () => {
  Object.assign(globalThis, {
    window,
    document,
    ...Object.fromEntries(
      [
        'Node',
        'Element',
        'HTMLElement',
        'Text',
        'Comment',
        'DocumentFragment',
        'Event',
        'MouseEvent',
        'CustomEvent',
      ].map((k) => [k, window[k]]),
    ),
  });
  // linkedom calls a listener with `this` unset to the node it was added on: Svelte's delegated
  // events need it
  const EventTarget = Object.getPrototypeOf(window.Node.prototype).constructor;
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    const node = this;
    return add.call(node, type, typeof fn === 'function' ? (e) => fn.call(node, e) : fn, opts);
  };
  // linkedom keeps firstChild / nextSibling on its Node subclasses, Svelte reads them off
  // Node.prototype: make that one ask the node's own class
  for (const name of ['firstChild', 'nextSibling']) {
    const base = Object.getOwnPropertyDescriptor(window.Node.prototype, name).get;
    Object.defineProperty(window.Node.prototype, name, {
      configurable: true,
      get() {
        for (
          let p = Object.getPrototypeOf(this);
          p && p !== window.Node.prototype;
          p = Object.getPrototypeOf(p)
        ) {
          const own = Object.getOwnPropertyDescriptor(p, name);
          if (own?.get) return own.get.call(this);
        }
        return base.call(this);
      },
    });
  }
  globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 0);
  dir = await mkdtemp(join('node_modules', '.seg-test-'));
  // the markup and script only: the scoped styles need Sass, and nothing here looks at them
  const source = (await readFile('src/editor/svelte/SegmentedControl.svelte', 'utf8')).replace(
    /<style[\s\S]*<\/style>/,
    '',
  );
  const { js } = compile(source, {
    filename: 'SegmentedControl.svelte',
    generate: 'client',
    runes: true,
  });
  const file = join(dir, 'SegmentedControl.svelte.mjs');
  await writeFile(file, js.code);
  // the client build (a plain import of 'svelte' is the server's under Node)
  const svelte = await import(
    new URL('src/index-client.js', import.meta.resolve('svelte/package.json')).href
  );
  ({ mount, unmount, flushSync } = svelte);
  Segmented = (await import(pathToFileURL(file).href)).default;
});

after(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});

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
  assert.ok(s.group.classList.contains('seg'));
  assert.deepEqual(
    s.buttons().map((b) => b.getAttribute('role')),
    ['radio', 'radio', 'radio'],
  );
  assert.deepEqual(
    s.buttons().map((b) => b.getAttribute('aria-checked')),
    ['false', 'true', 'false'],
  );
  assert.deepEqual(
    s.buttons().map((b) => b.classList.contains('is-active')),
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
  s.key(2, 'ArrowRight'); // c → a
  s.key(0, 'ArrowLeft'); // a → c
  s.key(2, 'ArrowUp'); // c → b
  assert.deepEqual(s.calls, ['b', 'c', 'a', 'c', 'b']);
  s.done();
});

test('radio: Home and End jump to the first and the last; the key is not left to scroll', () => {
  const s = setup({ value: 'b' });
  const end = s.key(1, 'End');
  const home = s.key(1, 'Home');
  assert.deepEqual(s.calls, ['c', 'a']);
  assert.ok(end.defaultPrevented && home.defaultPrevented);
  assert.ok(!s.key(1, 'a').defaultPrevented); // other keys are left alone
  assert.equal(s.calls.length, 2);
  s.done();
});

test('radio: a click picks, the picked one too; onfocus comes before every pick', () => {
  const s = setup({ value: 'a' });
  s.click(1);
  s.click(0); // a click on the picked one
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
    assert.ok(!b.classList.contains('is-active'));
  }
  s.click(1);
  s.click(0);
  s.click(0); // an action again and again: nothing is "picked"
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

test('icon and hset variants: the text is the aria-label and the title; the content snippet is drawn', () => {
  const s = setup({
    variant: 'icon',
    options: [
      { value: 'd', text: 'Desktop', icon: 'desktop' },
      { value: 'p', text: 'Phone', icon: 'mobile' },
    ],
    value: 'd',
  });
  const [d] = s.buttons();
  assert.equal(d.getAttribute('aria-label'), 'Desktop');
  assert.equal(d.getAttribute('title'), 'Desktop');
  assert.equal(d.textContent.trim(), '');
  assert.ok(d.querySelector('i.fa-desktop'));
  assert.ok(s.group.classList.contains('seg--icon'));
  s.done();
  const h = setup({ variant: 'hset', value: 'a' });
  assert.ok(h.group.classList.contains('hset'));
  assert.ok(!h.group.classList.contains('seg'));
  assert.ok(h.buttons().every((b) => b.classList.contains('hset__btn')));
  h.done();
});
