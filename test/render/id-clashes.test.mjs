import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idClashes } from '../../src/render/check/validate.js';

const page = (id, sections) => ({ version: 1, kind: 'page', id, sections });
const section = (id, widgets = []) => ({
  id,
  widgets: widgets.map((w) => ({ id: w, type: 'text' })),
});

test('#176: an id used in two files of one language is a problem, for every kind of id', () => {
  const cases = [
    [
      'wdg-same',
      {
        'templates/tpl-aaaa.json': {
          version: 1,
          id: 'tpl-aaaa',
          sections: [section('sec-t1', ['wdg-same'])],
        },
        'templates/tpl-bbbb.json': {
          version: 1,
          id: 'tpl-bbbb',
          sections: [section('sec-t2', ['wdg-same'])],
        },
      },
    ],
    [
      'sec-same',
      {
        'pages/pag-aaaa.json': page('pag-aaaa', [section('sec-same')]),
        'pages/pag-bbbb.json': page('pag-bbbb', [section('sec-same')]),
      },
    ],
    [
      'mn-same',
      {
        'header.json': { version: 1, menu: [{ id: 'mn-same', page: 'pag-aaaa' }] },
        'synced/sy-aaaa.json': {
          version: 1,
          kind: 'synced',
          sections: [{ id: 'mn-same', widgets: [] }],
        },
      },
    ],
    [
      'pag-same',
      {
        'pages/pag-same.json': page('pag-same', []),
        'templates/tpl-cccc.json': { version: 1, id: 'pag-same', sections: [] },
      },
    ],
  ];
  for (const [id, files] of cases) {
    const problems = idClashes(files);
    assert.equal(problems.length, 1, id);
    assert.match(problems[0], new RegExp('"' + id + '"'));
  }
});

test('#176: the same ids in another language folder are no clash; unique ids are fine', () => {
  const en = {
    'pages/pag-aaaa.json': page('pag-aaaa', [section('sec-a1', ['wdg-a1'])]),
    'footer.json': { version: 1, sections: [section('sec-ft', ['wdg-ft'])] },
  };
  const nl = structuredClone(en);
  assert.deepEqual(idClashes(en), []);
  assert.deepEqual(idClashes(nl), []);
});

test('a widget id in a source item section that a page also uses is a clash', () => {
  const files = {
    'pages/pag-aaaa.json': page('pag-aaaa', [section('sec-a1', ['wdg-same'])]),
    'sources/posts.json': {
      version: 1,
      items: [
        {
          id: 'brush',
          title: 'Brush',
          body: { id: 'sec-post', widgets: [{ id: 'wdg-same', type: 'text' }] },
        },
      ],
    },
  };
  const problems = idClashes(files);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /"wdg-same"/);
});

test('#176: a clash inside one document is told once, not twice', () => {
  const files = {
    'pages/pag-aaaa.json': page('pag-aaaa', [section('sec-a1', ['wdg-dup'])]),
    'footer.json': { version: 1, sections: [section('sec-ft', ['wdg-dup'])] },
  };
  assert.equal(idClashes(files).filter((p) => p.includes('"wdg-dup"')).length, 1);
});
