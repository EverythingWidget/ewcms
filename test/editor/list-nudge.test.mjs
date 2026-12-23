import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from '../helpers/dom.mjs';

after(cleanup);

function altArrow(key) {
  const e = new window.Event('keydown', { bubbles: true, cancelable: true });
  e.key = key;
  e.altKey = true;
  return e;
}

const settle = async (flushSync) => {
  flushSync();
  await new Promise((r) => setTimeout(r));
  flushSync();
};

const lists = [
  ['ListField', 'ListField.svelte', 'item', '<span>Row</span>', '[data-list-field-item]', '.list-field__grip'],
  ['ImageList', 'ImageList.svelte', 'row', '<button class="field__image-thumb">Pick</button>', '[data-image-card]', '.field__image-thumb'],
];

for (const [name, file, rowProp, rowHtml, rowSelector, focusSelector] of lists) {
  test(name + ' Alt+Arrow moves a row by id, keeps the key inside and focuses the moved row', async () => {
    const { Component, mount, unmount, flushSync, createRawSnippet } = await load(file);
    const { reorderable } = await import('../fixtures/reorderable.svelte.js');
    const list = reorderable([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    const target = document.createElement('div');
    document.body.append(target);
    const escaped = [];
    const listen = (e) => escaped.push(e.key);
    document.body.addEventListener('keydown', listen);
    const app = mount(Component, {
      target,
      props: {
        label: 'Things',
        get items() {
          return list.items;
        },
        onmove: list.move,
        onremove: () => {},
        onadd: () => {},
        [rowProp]: createRawSnippet(() => ({ render: () => rowHtml })),
      },
    });
    flushSync();
    const rows = () => [...target.querySelectorAll(rowSelector)];
    const [a, b] = rows();

    a.querySelector(focusSelector).dispatchEvent(altArrow('ArrowDown'));
    await settle(flushSync);
    assert.deepEqual(list.items.map((x) => x.id), ['b', 'a', 'c']);
    assert.equal(rows()[0], b);
    assert.equal(rows()[1], a);
    assert.equal(document.activeElement, rows()[1].querySelector(focusSelector));
    assert.deepEqual(escaped, []);

    rows()[2].querySelector(focusSelector).dispatchEvent(altArrow('ArrowDown'));
    await settle(flushSync);
    assert.deepEqual(list.items.map((x) => x.id), ['b', 'a', 'c']);

    rows()[1].querySelector(focusSelector).dispatchEvent(altArrow('ArrowUp'));
    await settle(flushSync);
    assert.deepEqual(list.items.map((x) => x.id), ['a', 'b', 'c']);
    assert.equal(document.activeElement, a.querySelector(focusSelector));

    document.body.removeEventListener('keydown', listen);
    unmount(app);
    target.remove();
  });
}
