// The editor header: Edit / Done and Publish are 32px (the default Button, --size-control), as the back arrow
// and the icon buttons; the actions row keeps 40px, so nothing under it moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/editor/svelte/shell/App.svelte', import.meta.url), 'utf8');

test('header: Edit / Done and Publish are 32px (--size-control); the row keeps 40px', () => {
  assert.match(app, /<Button\s+data-edit-toggle/);
  assert.match(app, /<Button\s+variant="primary"\s+title="Commit all saved/);
  assert.match(app, /\.app__actions \{[^}]*min-height: 40px;/);
});
