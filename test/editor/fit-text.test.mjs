import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

const { window, document } = parseHTML('<!doctype html><html><body></body></html>');
Object.assign(globalThis, {
  window,
  document,
  getComputedStyle: () => ({ paddingLeft: '0px', paddingRight: '0px', textIndent: '0px' }),
});
const { fitOne } = await import('../../src/client/modules/fit.js');

const ROOM = 329;
const statementWidthAtUnitScale = 877;

function widget() {
  const el = document.createElement('div');
  el.className = 'wgt';
  el.innerHTML =
    '<div class="text__body"><div class="ts ts--statement" data-line="statement" data-fit>Statement</div></div>';
  const body = el.querySelector('.text__body');
  Object.defineProperty(body, 'clientWidth', { value: ROOM, configurable: true });
  layOut(el);
  return el;
}
function layOut(el) {
  for (const line of el.querySelectorAll('.ts[data-fit]')) {
    line.getBoundingClientRect = () => ({
      width: statementWidthAtUnitScale * (parseFloat(line.style.getPropertyValue('--tkf')) || 1),
    });
  }
}
const fitOf = (el) =>
  [...el.querySelectorAll('.ts[data-fit]')].map(
    (l) => parseFloat(l.style.getPropertyValue('--tkf')) || 1,
  );

test('#128: a Full-width line keeps its fitted size when the lines are made again with the same text', () => {
  const el = widget();
  fitOne(el);
  const [first] = fitOf(el);
  assert.ok(first < 0.5, `first fit: ${first}`);

  const body = el.querySelector('.text__body');
  body.innerHTML = body.innerHTML.replace(/ style="[^"]*"/g, '');
  layOut(el);
  fitOne(el);
  for (const k of fitOf(el))
    assert.equal(k, first, 'the new line is fitted like before, not full size');

  body.innerHTML = body.innerHTML.replace(/ style="[^"]*"/g, '');
  layOut(el);
  fitOne(el);
  for (const k of fitOf(el)) assert.equal(k, first);
});
