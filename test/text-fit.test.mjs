import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBody, renderBody, splitLine, tidyBody, toggleFit } from '../src/render/text.js';

const L = (t, style = 'title', more = {}) => ({ style, ...more, text: [{ t }] });

test('Full-width line: a line\'s "fit" (any style), toggled on the caret\'s line', () => {
  const body = [L('Noor'), L('Amsterdam', 'paragraph')];
  const on = toggleFit(body, 1);
  assert.equal(on[1].fit, true);
  assert.equal(on[0].fit, undefined); // only that line
  assert.equal(body[1].fit, undefined); // not in place
  assert.equal(toggleFit(on, 1)[1].fit, undefined); // off: its style's size
  assert.deepEqual(checkBody(on), []);
  assert.match(checkBody([L('a', 'title', { fit: 'yes' })])[0], /\.fit" must be true/);
  const html = renderBody(on);
  assert.match(html, /class="ts ts--paragraph" data-line="paragraph" data-fit>Amsterdam/);
  assert.doesNotMatch(html, /ts--title"[^>]*data-fit/);
  // kept by tidying and by a split mid-line; Enter at the end of a title: a plain paragraph
  assert.equal(tidyBody(on)[1].fit, true);
  const s = splitLine([L('Noor', 'statement', { fit: true })], { line: 0, at: 2 });
  assert.deepEqual(
    s.map((l) => l.fit),
    [true, true],
  );
  const e = splitLine([L('Noor', 'title', { fit: true })], { line: 0, at: 4 });
  assert.equal(e[1].style, 'paragraph');
  assert.equal(e[1].fit, undefined);
});

