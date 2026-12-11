// The line from an open widget row or section card to its settings pop-up
// (svelte/controls/popup-connector.js, PopupConnector.svelte): side choice, stubs, straight vs curve, tokens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LEVEL_EPS,
  STUB,
  RING,
  HANDLE_MIN,
  HANDLE_MAX,
  SAME_SIDE_EXTRA,
  mid,
  inside,
  connect,
  handleLength,
  isStraight,
  rectsOverlap,
  pathFromPair,
  connectorPath,
} from '../src/editor/svelte/controls/popup-connector.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function box(left, top, w, h) {
  return { left, top, right: left + w, bottom: top + h, width: w, height: h };
}

test('mid is the middle of a left or right edge, never top or bottom', () => {
  const r = box(100, 40, 200, 50);
  assert.deepEqual(mid(r, 'left'), { x: 100, y: 65 });
  assert.deepEqual(mid(r, 'right'), { x: 300, y: 65 });
});

test('inside is true only when the point is within the box (1px inset on x)', () => {
  const r = box(10, 10, 100, 40);
  assert.equal(inside({ x: 50, y: 20 }, r), true);
  assert.equal(inside({ x: 11, y: 20 }, r), false, 'left edge + 1 is not inside');
  assert.equal(inside({ x: 109, y: 20 }, r), false, 'right edge - 1 is not inside');
  assert.equal(inside({ x: 50, y: 10 }, r), false, 'top edge is not inside');
  assert.equal(inside({ x: 50, y: 50 }, r), false, 'bottom edge is not inside');
});

test('a widget-like pair: facing sides (row left, header right); dy = 0 is a plain horizontal line', () => {
  // pop-up 12px left of the panel; row and header share a mid y
  const row = box(512, 200, 280, 48);
  const head = box(120, 200, 380, 48);
  const pop = box(120, 200, 380, 400);
  const bounds = box(0, 0, 1000, 800);
  const pair = connect(row, head, pop, bounds);
  assert.equal(pair.rs, 'left');
  assert.equal(pair.hs, 'right');
  const path = pathFromPair(pair);
  assert.equal(path.straight, true);
  assert.equal(path.p1, 512 - STUB);
  assert.equal(path.e.x, 500 + RING);
  assert.equal(path.p2, 500 + RING + STUB);
  assert.equal(path.d, 'M512 224 H502');
  assert.doesNotMatch(path.d, /C/, 'shared height: a plain horizontal line, no curve');
});

test('a tall vertical offset uses a cubic with horizontal tangents (an S, not a straight line)', () => {
  const row = box(512, 200, 280, 56);
  const head = box(120, 400, 380, 48);
  const pop = box(120, 400, 380, 400);
  const path = connectorPath(row, head, pop, box(0, 0, 1000, 800));
  assert.equal(path.rs, 'left');
  assert.equal(path.hs, 'right');
  assert.equal(path.straight, false);
  const k = handleLength(path.p1, path.p2, false);
  assert.equal(k, HANDLE_MIN);
  assert.equal(path.d, `M512 228 H510 C${510 - k} 228 ${504 + k} 424 504 424 H502`);
  assert.match(path.d, /C/);
});

test('overlapping horizontally prefers a same-side pair (a C), unless it would bulge off the window', () => {
  const row = box(500, 200, 280, 48);
  const head = box(520, 400, 380, 48);
  const pop = box(520, 400, 380, 400);
  const roomy = connect(row, head, pop, box(0, 0, 1200, 800));
  assert.equal(roomy.rs, 'left');
  assert.equal(roomy.hs, 'left');
  const tight = connect(row, head, pop, box(490, 0, 30, 800));
  assert.notEqual(
    tight.rs + '-' + tight.hs,
    'left-left',
    'a left bulge off a tight window is dropped',
  );
});

test("a row under the pop-up attaches on the row's left, never the right", () => {
  // narrow editor (400px): the pages panel is the bottom half and the pop-up covers it.
  // The scorer used to pick the row's right, so the line ran across the pop-up and
  // appeared to end on the right of a Content field row that sits over that card.
  const row = box(8, 600, 384, 48);
  const head = box(10, 400, 380, 48);
  const pop = box(10, 400, 380, 420);
  const bounds = box(0, 0, 400, 844);
  const pair = connect(row, head, pop, bounds);
  assert.ok(pair, 'a pair is still chosen');
  assert.equal(pair.rs, 'left');
  const path = pathFromPair(pair);
  assert.equal(path.rs, 'left');
  assert.equal(path.a.x, row.left);
  // every candidate the scorer may consider is left-sided on the row
  // (right-right / right-left are not offered)
});

test('an end hidden under the other box is not chosen when a visible pair exists', () => {
  // header's right mid sits inside the top of a tall row, so row-left / header-right
  // would be hidden; the row's left mid is below the pop-up, so row-left / header-left
  // is visible (the row no longer attaches on the right)
  const row = box(200, 120, 200, 400);
  const head = box(50, 110, 180, 40);
  const pop = box(50, 100, 180, 80);
  const pair = connect(row, head, pop, box(0, 0, 1000, 800));
  assert.equal(inside(mid(head, 'right'), row), true);
  assert.equal(inside(mid(row, 'left'), pop), false);
  assert.ok(pair.score < 1e4, 'a visible pair wins over a hidden end');
  assert.equal(pair.rs, 'left');
  assert.notEqual(pair.hs, 'right');
});

test('handle length is clamp(|dx|/2, 32, 140), plus 48 for same-side before the clamp', () => {
  assert.equal(handleLength(0, 20, false), HANDLE_MIN);
  assert.equal(handleLength(0, 200, false), 100);
  assert.equal(handleLength(0, 400, false), HANDLE_MAX);
  assert.equal(handleLength(0, 20, true), 10 + SAME_SIDE_EXTRA);
});

test('straight only when dy is 0 (within 0.5px); a small non-zero dy is still a curve', () => {
  assert.equal(LEVEL_EPS, 0.5);
  assert.equal(isStraight(0, 0, 400, 0), true, 'exact same height');
  assert.equal(isStraight(0, 100, 20, 100), true);
  assert.equal(isStraight(0, 0, 400, 0.49), true, 'sub-pixel, still level');
  assert.equal(isStraight(0, 0, 400, -0.49), true);
  assert.equal(isStraight(0, 0, 400, 0.5), false);
  assert.equal(isStraight(0, 0, 400, 1), false, '1px of dy is already a curve');
  assert.equal(isStraight(0, 0, 20, 8), false, 'a short span with dy is still a curve');
  assert.equal(isStraight(0, 0, 0, 16), false);
  const level = pathFromPair({
    a: { x: 200, y: 100 },
    b: { x: 80, y: 100 },
    rs: 'left',
    hs: 'right',
  });
  assert.equal(level.straight, true);
  assert.doesNotMatch(level.d, /C/);
  assert.equal(level.d, 'M200 100 H82');
  const slight = pathFromPair({
    a: { x: 200, y: 100 },
    b: { x: 80, y: 108 },
    rs: 'left',
    hs: 'right',
  });
  assert.equal(slight.straight, false, '8px of dy: a gentle curve, not a slanted segment');
  assert.match(slight.d, /C/);
  const curved = pathFromPair({
    a: { x: 200, y: 100 },
    b: { x: 80, y: 200 },
    rs: 'left',
    hs: 'right',
  });
  assert.equal(curved.straight, false);
  assert.match(curved.d, /C/);
});

test('widget and section cards use the same geometry; only the attach box and colour differ', () => {
  // the same two boxes (a title bar or a widget row: both are just a rect) yield the same path
  const src = box(512, 200, 280, 48);
  const head = box(120, 216, 380, 48); // 16px of dy: a curve, not a short slant
  const pop = box(120, 216, 380, 400);
  const bounds = box(0, 0, 1000, 800);
  const a = connectorPath(src, head, pop, bounds);
  const b = connectorPath({ ...src }, { ...head }, { ...pop }, bounds);
  assert.deepEqual(a, b);
  assert.equal(a.straight, false);
  assert.match(a.d, /C/);
  // the module has no kind switch: colour and the attach element live in the component
  const mod = read('src/editor/svelte/controls/popup-connector.js');
  assert.doesNotMatch(
    mod,
    /\bkind\b|--c-section-ring|--c-widget-accent|card__bar|data-widget-row/,
  );
  const srcs = read('src/editor/svelte/controls/PopupConnector.svelte');
  assert.match(
    srcs,
    /kind === 'widget' \? 'var\(--c-widget-accent\)' : 'var\(--c-section-ring\)'/,
  );
  assert.match(srcs, /\.card__bar/);
  assert.match(srcs, /connectorPath\(attach, head\.getBoundingClientRect\(\), popBox/);
});

test('rectsOverlap is true only when the boxes share area', () => {
  const a = box(0, 0, 100, 50);
  assert.equal(rectsOverlap(a, box(90, 40, 20, 20)), true);
  assert.equal(rectsOverlap(a, box(100, 0, 20, 20)), false, 'sharing an edge is not an overlap');
  assert.equal(rectsOverlap(a, box(0, 60, 20, 20)), false);
  assert.equal(rectsOverlap(a, null), false);
});

test('the section ring is a solid #bcbcbc, peek white over the card, no opacity', () => {
  const tokens = read('src/editor/styles/_tokens.scss');
  assert.match(tokens, /--c-section-ring: #bcbcbc;/);
  assert.match(tokens, /--c-widget-accent: var\(--teal-400\);/);
  assert.match(tokens, /--teal-400: #54beac;/);
  assert.match(tokens, /--c-card: var\(--gray-21\);/);
  assert.match(tokens, /--gray-21: #212121;/);
  assert.match(tokens, /--c-line-peek: var\(--white-a70\);/);
  assert.match(tokens, /--white-a70: rgb\(255 255 255 \/ 0\.7\);/);
  // --c-line-peek over --c-card: 0.7 * 255 + 0.3 * 0x21 = 188.4 → 188 = #bcbcbc
  const mix = Math.round(0.7 * 255 + 0.3 * 0x21);
  assert.equal(mix, 0xbc);
  assert.match(
    tokens.replace(/\s+/g, ' '),
    /--shadow-pop-widget: 0 0 0 2px var\(--c-widget-accent\), 0 2px 4px var\(--black-a50\), 0 16px 40px var\(--black-a65\), 0 40px 96px var\(--black-a80\);/,
  );
  assert.match(
    tokens.replace(/\s+/g, ' '),
    /--shadow-pop-section: 0 0 0 2px var\(--c-section-ring\), 0 1px 2px var\(--black-a30\), 0 4px 8px var\(--black-a30\), 0 12px 24px var\(--black-a35\), 0 24px 48px var\(--black-a45\);/,
  );
});

test('the open card and the pop-up share a 2px ring in the same colour (shadows, no layout shift)', () => {
  const row = read('src/editor/svelte/widgets/WidgetRow.svelte');
  assert.match(row, /&\.is-open \{\s*box-shadow: inset 0 0 0 2px var\(--c-widget-accent\);/);
  assert.match(row, /box-shadow: inset 0 0 0 1px var\(--c-widget-line-hover\);/);
  const css = read('src/editor/styles/editor.scss');
  assert.match(
    css,
    /\.card\[data-section\^='sec-'\]\.is-selected:not\(\.is-danger\) \{\s*border-color: transparent;\s*&::after \{\s*inset: 0;\s*border-width: 2px;\s*border-color: var\(--c-section-ring\);/,
  );
  const pop = read('src/editor/svelte/controls/SettingsPopup.svelte');
  assert.match(pop, /\.settings-popup--widget \{[\s\S]*?box-shadow: var\(--shadow-pop-widget\);/);
  assert.match(pop, /\.settings-popup--section \{[\s\S]*?box-shadow: var\(--shadow-pop-section\);/);
});

test('PopupConnector is one fixed SVG under the pop-up, pointer-events none, rAF and ResizeObserver', () => {
  const src = read('src/editor/svelte/controls/PopupConnector.svelte');
  assert.match(src, /document\.body\.appendChild/);
  assert.match(src, /z-index: var\(--z-connector\);/);
  assert.match(src, /pointer-events: none;/);
  assert.match(src, /stroke-width: 2;/);
  assert.match(src, /stroke-linecap: butt;/);
  assert.match(src, /new ResizeObserver/);
  assert.match(src, /requestAnimationFrame/);
  assert.match(src, /rectsOverlap/);
  assert.match(src, /\.card__bar/);
  assert.match(src, /querySelector\('\.settings-popup__head'\)/);
  assert.doesNotMatch(src, /opacity/, 'no real opacity on the line');
  // the pop-up draws it (one place), for both tones; the panel does not
  assert.match(
    read('src/editor/svelte/controls/SettingsPopup.svelte'),
    /<PopupConnector kind=\{tone\} \{id\} \/>/,
  );
  assert.doesNotMatch(read('src/editor/svelte/content/ContentPanel.svelte'), /PopupConnector/);
  // the template editor uses the same widget pop-up path; its section card opens no section pop-up
  const tpl = read('src/editor/svelte/templates/TemplatePanel.svelte');
  assert.match(tpl, /onopen=\{\(wid\) => \(selectWidgets\(\[wid\]\), openPopup\(\)\)\}/);
  assert.match(tpl, /onsection=\{\(\) => \{\}\}/);
  assert.doesNotMatch(tpl, /PopupConnector|SectionPopup/);
});
