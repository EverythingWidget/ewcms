import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkContent } from '../../src/render/check/validate.js';
import { newSection, newWidget } from '../../src/render/layout/index.js';

const page = (widget) => {
  const ids = new Set();
  const w = { ...newWidget('table', ids), ...widget };
  return {
    version: 1,
    kind: 'page',
    id: 'pag-tb01',
    sections: [newSection(ids, [w])],
  };
};

const problems = (widget) => checkContent('pages/pag-tb01.json', page(widget));

test('check accepts a table with look, header and rich-text cells', () => {
  assert.deepEqual(
    problems({
      look: 'grid',
      header: true,
      rows: [
        [[{ t: 'A' }], [{ t: 'B' }]],
        [[{ t: 'C', marks: ['i'] }], [{ t: 'D', link: { href: 'https://example.com' } }]],
      ],
    }),
    [],
  );
});

test('check rejects rows that are not a list of rows of cells', () => {
  assert.match(problems({ rows: 'nope' }).join('; '), /rows.*list of rows of cells/);
  assert.match(problems({ rows: ['nope'] }).join('; '), /rows\.0.*list of cells/);
  assert.match(problems({ rows: [['nope']] }).join('; '), /rows\.0\.0.*list of runs/);
});

test('check rejects a cell run that rich text would reject', () => {
  assert.match(problems({ rows: [[[{ t: 'A', marks: ['q'] }]]] }).join('; '), /marks/);
  assert.match(problems({ rows: [[[{ t: 'A', link: { href: 'javascript:alert(1)' } }]]] }).join('; '), /link/);
  assert.match(problems({ rows: [[[{ property: 'title' }]]] }).join('; '), /must be \{ t \}/);
});

test('check rejects an unknown look and a non-boolean header', () => {
  assert.match(problems({ look: 'cards' }).join('; '), /look.*lines, grid, stripes/);
  assert.match(problems({ header: 'yes' }).join('; '), /header.*true or false/);
});
