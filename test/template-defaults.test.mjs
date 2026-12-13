// #144: item templates follow the "No defaults" rule like pages: a template whose widget stores
// size "auto" or config.enabled true is refused by the check, and saving (omitDefaults) removes them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkContent } from '../src/render/validate.js';
import { omitDefaults } from '../src/render/defaults.js';

const T = 'templates/tpl-ab12.json';
const tpl = (widget = {}, section = {}) => ({
  version: 1,
  kind: 'template',
  name: 'Card',
  sections: [
    {
      id: 'sec-ab12',
      ...section,
      widgets: [
        {
          id: 'wdg-ab12',
          type: 'text',
          body: [{ style: 'body', text: [{ t: 'Hello' }] }],
          ...widget,
        },
      ],
    },
  ],
});

test('#144: a template without stored defaults passes the check', () => {
  assert.deepEqual(checkContent(T, tpl()), []);
});

test('#144: a template whose widget stores size "auto" or config.enabled true is refused', () => {
  assert.match(checkContent(T, tpl({ size: 'auto' })).join('\n'), /"size" is the default/);
  assert.match(
    checkContent(T, tpl({ config: { enabled: true } })).join('\n'),
    /"enabled" is the default/,
  );
});

test('#144: saving a template removes its stored defaults', () => {
  const saved = omitDefaults(
    T,
    tpl({ size: 'auto', config: { enabled: true, align: 'center' } }, { height: 'auto' }),
  );
  const [w] = saved.sections[0].widgets;
  assert.equal(w.size, undefined);
  assert.deepEqual(w.config, { align: 'center' });
  assert.equal(saved.sections[0].height, undefined);
  assert.deepEqual(checkContent(T, saved), []);
});
