import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';

const rule = (css, selector) => {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `missing ${selector}`);
  return css.slice(start, css.indexOf('}', start));
};

test('table lines cells keep a right gap and the last cell stays flush', () => {
  const css = sass.compile(
    fileURLToPath(new URL('../../src/widgets/table/style.scss', import.meta.url)),
  ).css;
  const cells = rule(css, '.table--lines th,\n.table--lines td');
  assert.match(cells, /padding:\s*12px 16px 12px 0/);
  const last = rule(css, '.table--lines th:last-child,\n.table--lines td:last-child');
  assert.match(last, /padding-right:\s*0/);
});
