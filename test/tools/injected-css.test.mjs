import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import stylelint from 'stylelint';
import local from '../../src/node/stylelint-editor-rules.mjs';

const BORDER = /left: -(1\.5|2)px/g;

function cssOf(file, name) {
  const src = readFileSync(file, 'utf8');
  const m = new RegExp(`const ${name} = \`([\\s\\S]*?)\`;`).exec(src);
  assert.ok(m, `${name} in ${file}`);
  return m[1].replace(/\$\{[^}]*\}/g, '0').replace(BORDER, 'left: 0');
}

for (const [file, name] of [
  ['src/editor/overlay/overlay.js', 'STYLE'],
  ['src/editor/preview/preview-runtime.js', 'INJECTED_CSS'],
])
  test(`injected CSS on the 4px grid, solid text colours: ${file}`, async () => {
    const { results } = await stylelint.lint({
      code: cssOf(file, name),
      config: {
        plugins: local,
        rules: { 'local/grid-4px': true, 'local/no-alpha-text-color': true },
      },
    });
    const problems = results[0].warnings.map((w) => `${w.line}: ${w.text}`);
    assert.deepEqual(problems, []);
  });
