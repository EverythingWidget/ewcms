// A Collapsible's whole header opens and closes it: a click on the bar's padding (and on the
// card's top edge, now the bar's) toggles it, not only one on the title or the caret; the bar's
// own controls (a switch, a reset button, a count's link) act alone. Closed, a click on the
// card's leftover padding (below the bar) opens it too, the whole card a pointer target; open,
// only the bar toggles. The title button keeps the keyboard and aria. Nothing moves on screen:
// the card's top padding is the bar's now (the sticky bar's offsets follow); the bottom padding
// stays the card's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';

const col = readFileSync(new URL('../src/editor/svelte/controls/Collapsible.svelte', import.meta.url), 'utf8');
const card = readFileSync(new URL('../src/editor/svelte/controls/Card.svelte', import.meta.url), 'utf8');

/** The component's bar click handler, run as is on a stand-in bar. */
function barHandler() {
  const code = col.match(/const BAR_CONTROLS =[\s\S]*?function barClick\(e\) \{[\s\S]*?\n {2}\}/)[0];
  const log = [];
  const make = new Function('toggle', `${code}; return barClick;`);
  return { barClick: make(() => log.push('toggle')), log };
}

const { document } = parseHTML(`<div class="card__bar">
  <button class="card__head"><span class="card__title">CTA button</span></button>
  <input type="checkbox" class="switch" role="switch">
  <span class="color-element__colors-reset"><button class="color-element__role-reset"><i></i></button></span>
  <span class="count">3</span>
  <button class="collapsible__caret"><i></i></button>
</div>`);
const $ = (sel) => document.querySelector(sel);

test("a click on the bar's padding (its former dead edge) toggles it", () => {
  const { barClick, log } = barHandler();
  barClick({ target: $('.card__bar') }); // the padding: the bar itself is the target
  barClick({ target: $('.count') }); // a plain label in it
  assert.deepEqual(log, ['toggle', 'toggle']);
});

test("the bar's own controls act alone; the title and caret toggle once (their own click)", () => {
  const { barClick, log } = barHandler();
  for (const sel of ['.switch', '.color-element__role-reset i', '.card__head .card__title', '.collapsible__caret i'])
    barClick({ target: $(sel) });
  assert.deepEqual(log, []);
  assert.match(
    card,
    /class="card__head"\s*aria-expanded=\{expanded\}\s*aria-controls="\{uid\}-body"\s*onclick=\{toggle\}/,
  );
  assert.match(col, /class=\{\['collapsible__caret'[\s\S]{0,120}onclick=\{toggle\}/);
});

test("the card's top padding is the bar's: the whole header a target, nothing moved", () => {
  assert.match(card, /\n {2}\.card \{[^}]*?padding: 0 0 var\(--space-3\);/);
  assert.match(
    card,
    /\.card__bar \{\s*display: flex;\s*padding: var\(--space-3\) var\(--space-2\) 0;/,
  );
  // the sticky bar (a panel's top level): its title still 4px under the scroll area's top
  // (a section card's bar, data-card, is its own 48px: SectionCard.svelte, cards-header.test.mjs)
  assert.match(col, /top: -16px;[^}]*z-index: 1;/);
  assert.match(
    col,
    /\.collapsible > \.card__bar\) \{\s*position: sticky;\s*top: -16px;[^}]*margin-bottom: -8px;\s*padding: var\(--space-3\) var\(--space-2\) var\(--space-2\);/,
  );
});

/** The component's card click handler, run as is on a stand-in card. */
function cardHandler({ isOpen = false } = {}) {
  const code = col.match(/const BAR_CONTROLS =[\s\S]*?function cardClick\(e\) \{[\s\S]*?\n {2}\}/)[0];
  const log = [];
  const make = new Function('toggle', 'isOpen', `${code}; return cardClick;`);
  return { cardClick: make(() => log.push('toggle'), isOpen), log };
}

const standIn = parseHTML(`<section class="card collapsible">
  <div class="card__bar">
    <button class="card__head"><span class="card__title">Lightest</span></button>
    <input type="checkbox" class="switch" role="switch">
    <button class="collapsible__caret"><i></i></button>
  </div>
</section>`).document;
const $card = (sel) => standIn.querySelector(sel);

test("closed: a click on the card's padding (around the bar) opens it", () => {
  const { cardClick, log } = cardHandler();
  cardClick({ target: $card('.collapsible') });
  assert.deepEqual(log, ['toggle']);
});

test('open: only the bar toggles; a click on the card itself does not', () => {
  const { cardClick, log } = cardHandler({ isOpen: true });
  cardClick({ target: $card('.collapsible') });
  assert.deepEqual(log, []);
  assert.match(col, /onclick=\{cardClick\}/);
  assert.match(col, /!isOpen && 'is-toggle'/);
});

test("a click on the bar is the bar's: the card handler doesn't toggle twice", () => {
  const { cardClick, log } = cardHandler();
  cardClick({ target: $card('.card__bar') });
  cardClick({ target: $card('.card__title') });
  cardClick({ target: $card('.switch') });
  assert.deepEqual(log, []);
});

test('closed: the whole card is a pointer target; padding and layout stay', () => {
  assert.match(col, /:global\(\.collapsible\.is-toggle\) \{\s*cursor: pointer;/);
  // nothing moved: the card still holds the bottom padding, the bar the top
  assert.match(card, /\n {2}\.card \{[^}]*?padding: 0 0 var\(--space-3\);/);
  assert.match(
    card,
    /\.card__bar \{\s*display: flex;\s*padding: var\(--space-3\) var\(--space-2\) 0;/,
  );
});
