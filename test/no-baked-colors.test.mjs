// No baked colour (colour plan step 3): the chrome and widgets read the Role colors' roles and
// smart colours only (src/render/colors.js), so a palette or theme change reaches everything.
// A fixed colour is allowed only by design, named here: shades and scrims (black at n%), the
// error colour, text over an image, the engine's default palette and an album's glow. Hex, rgb(),
// hsl() and named colours (white, black, …: in a CSS value, not a word in code) count.
import { test } from 'node:test';
import assert from 'node:assert/strict';
// the CSS named colours a hand would write (currentcolor is the text's colour: not fixed)
const NAMED = [
  'white', 'black', 'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink', 'gray', 'grey',
  'silver', 'gold', 'navy', 'teal', 'maroon', 'olive', 'lime', 'aqua', 'cyan', 'magenta',
  'fuchsia', 'brown', 'beige', 'ivory', 'tan', 'coral', 'salmon', 'crimson', 'indigo', 'violet',
  'khaki', 'lavender', 'turquoise', 'wheat', 'snow', 'plum', 'orchid', 'tomato', 'chocolate',
];
// a named colour in a CSS value: after a property's colon, not quoted ("through: 'black'" is a
// word in code, "color: white" a colour)
const COLOR = new RegExp(
  `#[0-9a-f]{3,8}\\b|\\b(?:rgba?|hsla?)\\(|(?<=:[^;{}'"\\n]*?)(?<![\\w$.'"-])(?:${NAMED.join('|')})(?![\\w-])`,
  'gi',
);


test('the guard sees named colours in CSS values, not words in code', () => {
  const kinds = (text) => [...text.matchAll(COLOR)].map((m) => m[0].toLowerCase());
  assert.deepEqual(kinds('.a { color: white; }'), ['white']);
  assert.deepEqual(kinds(".a { border: 1px solid black; }"), ['black']);
  assert.deepEqual(kinds("el.style.cssText = 'background: red';"), ['red']);
  assert.deepEqual(kinds("const black = v.through === 'black';"), []);
  assert.deepEqual(kinds("{ through: 'black' }"), []);
  assert.deepEqual(kinds('.a { white-space: nowrap; color: currentcolor; }'), []);
  assert.deepEqual(kinds('.a { color: #fff; background: rgb(0 0 0 / 50%); }'), ['#fff', 'rgb(']);
});
