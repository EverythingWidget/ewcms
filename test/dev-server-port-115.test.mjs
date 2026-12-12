// #115: on Windows, Vite colours its output even when it is piped, so the dev server's URL has
// colour codes around it. The port is still found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portFromOutput } from './helpers/browser-server.mjs';

test('#115: the port is read from a dev server line with colour codes around the URL', () => {
  const e = '\x1b';
  const coloured = `\n  ${e}[32m➜${e}[39m  ${e}[1mLocal${e}[22m:   ${e}[36mhttp://localhost:${e}[1m5307${e}[22m/${e}[39m\n`;
  assert.equal(portFromOutput(coloured), '5307');
  assert.equal(portFromOutput('\n  ➜  Local:   http://localhost:5308/\n'), '5308');
  assert.equal(portFromOutput('starting...\n'), undefined);
});
