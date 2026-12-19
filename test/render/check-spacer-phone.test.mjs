import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkContent, contentWarnings } from '../../src/render/check/validate.js';

const at = { layout: { base: { col: 1, span: 60, row: 1 } } };
const lines = (...texts) => texts.map((t) => ({ style: 'paragraph', text: t }));
const text = (body, more = {}) => ({ id: 'wdg-txt1', type: 'text', body, ...at, ...more });

const check = (widgets) => {
  const doc = { version: 1, kind: 'page', id: 'pag-abcd', sections: [{ id: 'sec-abcd', widgets }] };
  const problems = checkContent('pages/pag-abcd.json', doc);
  return { problems, warnings: contentWarnings() };
};
const spacerWarnings = (widget) => check([widget]).warnings.filter((w) => w.includes('spacer Text'));
const phoneWarnings = (widget) =>
  check([widget]).warnings.filter((w) => w.includes('layout.phone.link'));

test('an empty Text warns that it is a spacer', () => {
  assert.equal(spacerWarnings(text(lines([]))).length, 1);
  assert.equal(spacerWarnings(text(lines([{ t: '' }]))).length, 1);
  assert.equal(spacerWarnings(text([])).length, 1);
  const noBody = text(lines([]));
  delete noBody.body;
  assert.equal(spacerWarnings(noBody).length, 1);
});

test('a Text of only spaces and non-breaking spaces warns that it is a spacer', () => {
  assert.equal(spacerWarnings(text(lines([{ t: '\u00a0' }]))).length, 1);
  assert.equal(spacerWarnings(text(lines([{ t: '  ' }], [{ t: '\u00a0 \u00a0' }]))).length, 1);
});

test('a Text with visible text does not warn about a spacer', () => {
  assert.deepEqual(spacerWarnings(text(lines([{ t: 'Hi' }]))), []);
  assert.deepEqual(spacerWarnings(text(lines([{ t: '\u00a0' }], [{ t: 'Hi' }]))), []);
});

test('a Text bound to a property does not warn about a spacer', () => {
  assert.deepEqual(spacerWarnings(text(lines([{ property: 'title' }]))), []);
  assert.deepEqual(spacerWarnings(text(lines([{ t: ' ' }, { property: 'title' }]))), []);
});

test('a spacer Text is a warning, not a problem', () => {
  assert.deepEqual(check([text(lines([{ t: '\u00a0' }]))]).problems, []);
});

const button = (phone) => ({
  id: 'wdg-btn1',
  type: 'button',
  label: 'Go',
  layout: { base: { col: 1, span: 60, link: { to: 'wdg-txt1', gap: 2 } }, phone },
});
const lead = text(lines([{ t: 'Hi' }]));

test('a widget with a phone link and no phone area warns', () => {
  const { problems, warnings } = check([lead, button({ link: { to: 'wdg-txt1', gap: 4 } })]);
  assert.deepEqual(problems, []);
  assert.equal(warnings.filter((w) => w.includes('layout.phone.link')).length, 1);
});

test('a phone link with a phone span does not warn', () => {
  assert.deepEqual(
    phoneWarnings(button({ span: 60, col: 1, link: { to: 'wdg-txt1', gap: 4 } })),
    [],
  );
  assert.deepEqual(phoneWarnings(button({ span: 30, link: { to: 'wdg-txt1', gap: 4 } })), []);
});

test('a phone area without a phone link does not warn', () => {
  assert.deepEqual(phoneWarnings(button({ span: 60 })), []);
  assert.deepEqual(phoneWarnings(lead), []);
});
