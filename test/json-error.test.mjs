// Broken content JSON reports where it broke, the same on every runtime (JSON.parse's own message
// has no position under Bun): jsonError finds the first mistake itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsonError } from '../src/render/json-error.js';
import { parseContent } from '../src/render/validate.js';

const at = (text) => {
  const e = jsonError(text);
  return e && [e.line, e.column];
};

test('the line and column of the first mistake, from 1', () => {
  assert.deepEqual(at('{\n  "a": 1\n  "b": 2\n}'), [3, 3]); // missing comma
  assert.deepEqual(at('{ "a": 1,\n}'), [2, 1]); // trailing comma
  assert.deepEqual(at('[1, 2,, 3]'), [1, 7]);
  assert.deepEqual(at("{ 'a': 1 }"), [1, 3]); // single quotes
  assert.deepEqual(at('{\n  "a": tru\n}'), [2, 8]);
  assert.deepEqual(at('{\n  "a": "x\ny"\n}'), [2, 10]); // a raw line break in a string
  assert.deepEqual(at('{"a": 01}'), [1, 8]);
  assert.deepEqual(at('{"a": 1} x'), [1, 10]);
  assert.deepEqual(at('{"a": [1, 2}'), [1, 12]);
});

test('the end of the text, an empty text, a bad escape', () => {
  assert.deepEqual(at('{"a": 1'), [1, 8]);
  assert.deepEqual(at('{\n  "a": [\n'), [3, 1]);
  assert.deepEqual(at(''), [1, 1]);
  assert.deepEqual(at('"a\\x"'), [1, 4]);
  assert.deepEqual(at('"\\u12G4"'), [1, 4]);
});

test('the column counts characters, not UTF-16 units', () => {
  assert.deepEqual(at('{ "naam": "é😀" x }'), [1, 16]);
});

test('good JSON is not an error, whatever its layout', () => {
  for (const ok of [
    '{}',
    '[]',
    ' \n\t{"a": [1, -2.5e+3, true, false, null, "x\\n\\u00e9\\"", {"b": {}}]}\r\n',
    '0',
    '"é😀"',
  ])
    assert.equal(jsonError(ok), null, ok);
});

test('agrees with JSON.parse on what is JSON, for every cut and every one-character change of a document', () => {
  const doc = JSON.stringify(
    {
      version: 1,
      items: [{ name: 'A é', n: -1.5e3, ok: true, none: null, tags: ['x', 'y'] }, {}, []],
    },
    null,
    2,
  );
  const valid = (t) => {
    try {
      JSON.parse(t);
      return true;
    } catch {
      return false;
    }
  };
  const variants = [];
  for (let i = 0; i <= doc.length; i++) {
    variants.push(doc.slice(0, i), doc.slice(i + 1));
    for (const c of ['"', ',', '}', ']', ':', '{', '[', 'x', '\\', '1', ' '])
      variants.push(doc.slice(0, i) + c + doc.slice(i));
  }
  for (const t of variants) assert.equal(jsonError(t) === null, valid(t), JSON.stringify(t));
});

test('parseContent names the file, the line and the column', () => {
  assert.throws(
    () => parseContent('{\n  "a": 1\n  "b": 2\n}', 'pages/about/index.json'),
    /^Error: content\/en\/pages\/about\/index\.json: invalid JSON, .* \(line 3, column 3\)$/,
  );
});
