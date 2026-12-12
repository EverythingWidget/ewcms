// #86: the widget list is the reading order. A widget listed after one it shows above on the
// page says so under its name; a section with two or more widgets has the (i) about it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readingOrder, phoneStack } from '../src/render/layout/grid.js';

const text = (id, t, base) => ({
  id,
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t }] }],
  ...(base ? { layout: { base } } : {}),
});
const button = (id, label, base) => ({
  id,
  type: 'button',
  label,
  config: { link: { href: 'mailto:hello@example.com' } },
  layout: { base },
});

test('readingOrder: by desktop top (a follower from its leader), then left, then list order; the phone stack follows it', () => {
  const ws = [
    text('wdg-a', 'A', { col: 1, span: 40, row: 1 }),
    text('wdg-b', 'B', { col: 60, span: 40, row: 14 }),
    button('wdg-c', 'C', { col: 60, span: 20, row: 2 }),
    text('wdg-d', 'D', { link: { to: 'wdg-b', gap: 3 } }),
  ];
  assert.deepEqual(
    readingOrder(ws).map((w) => w.id),
    ['wdg-a', 'wdg-c', 'wdg-b', 'wdg-d'],
  );
  // phoneStack stacks in that order: each follows the one before it there
  const stack = phoneStack(ws);
  assert.equal(stack.get('wdg-a').link, null);
  assert.equal(stack.get('wdg-c').link.to, 'wdg-a');
  assert.equal(stack.get('wdg-b').link.to, 'wdg-c');
  assert.equal(stack.get('wdg-d').link.to, 'wdg-b');
});
