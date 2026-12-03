// On phones, widgets without a phone layout stack full width in reading order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phoneStack, widgetVars, widgetLinks } from '../src/render/layout/index.js';

const w = (id, base, extra = {}) => ({ id, type: 'text', layout: { base }, ...extra });

test('phone stack: reading order, full width, each following the one before', () => {
  const list = [
    w('wdg-dddd', { col: 61, span: 60, row: 20 }), // contact button, right of the email line
    w('wdg-aaaa', { col: 1, span: 30, row: 1 }), // photo row: 4 thumbnails
    w('wdg-cccc', { col: 1, span: 60, row: 20 }), // email line
    w('wdg-bbbb', { col: 31, span: 30, row: 1 }),
  ];
  const st = phoneStack(list);
  assert.deepEqual(
    [...st.keys()],
    ['wdg-aaaa', 'wdg-bbbb', 'wdg-cccc', 'wdg-dddd'], // top, then left
  );
  for (const v of st.values()) assert.deepEqual([v.area.col, v.area.span], [1, 60]);
  assert.equal(st.get('wdg-aaaa').link, null);
  assert.deepEqual(st.get('wdg-dddd').link, { to: 'wdg-cccc', gap: 4 });
  assert.match(widgetVars(list[0], list), /--mc:1;--ms:60;/);
  assert.equal(widgetLinks(list[0], list)['data-mlink'], 'wdg-cccc 4');
});

test('phone stack: a follower overlapping its leader still comes after it; own phone layouts stay', () => {
  const list = [
    w('wdg-aaaa', { col: 1, span: 120, row: 1 }),
    w('wdg-bbbb', { col: 1, span: 120, row: 1, link: { to: 'wdg-aaaa', gap: -3 } }),
    w('wdg-cccc', { col: 1, span: 40, row: 9 }, {}),
  ];
  list[2].layout.phone = { col: 10, span: 20, row: 3 };
  const st = phoneStack(list);
  assert.deepEqual([...st.keys()], ['wdg-aaaa', 'wdg-bbbb']);
  assert.deepEqual(st.get('wdg-bbbb').link, { to: 'wdg-aaaa', gap: -2 }); // its desktop gap halved
  assert.match(widgetVars(list[2], list), /--mc:10;--ms:20;--mr:3;/);
});
