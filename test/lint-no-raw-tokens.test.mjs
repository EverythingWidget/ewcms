// The stylelint rule local/no-raw-tokens (#65): a raw rgb() or hsl() colour is flagged outside the
// token file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import stylelint from 'stylelint';
import { fileURLToPath } from 'node:url';

test('lint local/no-raw-tokens flags raw rgb() and hsl() colours outside the token file', async () => {
  const lint = (code, codeFilename) =>
    stylelint.lint({ code, codeFilename, configFile: fileURLToPath(new URL('../stylelint.config.mjs', import.meta.url)) });
  const msgs = async (code, file) =>
    (await lint(code, file)).results.flatMap((r) => r.warnings).filter((w) => w.rule === 'local/no-raw-tokens');
  const file = fileURLToPath(new URL('../src/editor/styles/_busy.scss', import.meta.url));
  assert.equal((await msgs('.a { background: rgb(0 0 0 / 40%); }', file)).length, 1);
  assert.equal((await msgs('.a { color: rgba(0, 0, 0, 0.4); }', file)).length, 1);
  assert.equal((await msgs('.a { background: hsl(200 50% 10%); }', file)).length, 1);
  assert.equal((await msgs('.a { background: hsla(200, 50%, 10%, 0.5); }', file)).length, 1);
  assert.equal((await msgs('.a { background: var(--black-a40); }', file)).length, 0);
  const tokens = fileURLToPath(new URL('../src/editor/styles/_tokens.scss', import.meta.url));
  assert.equal((await msgs(':root { --black-a40: rgb(0 0 0 / 0.4); }', tokens)).length, 0);
});
