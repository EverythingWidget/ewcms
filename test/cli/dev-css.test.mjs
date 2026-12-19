import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withDevCss, DEV_CSS_ID } from '../../src/cli/vite-plugin-static-site.mjs';

test('a dev page links its stylesheet in <head>, so it is never shown unstyled (F64)', () => {
  const html = withDevCss('<html><head><title>x</title></head><body></body></html>');
  assert.match(
    html,
    new RegExp(
      `<link rel="stylesheet" id="${DEV_CSS_ID}" href="/@fs/[^"]*src/client/styles/main\\.scss\\?direct" />\\n</head>`,
    ),
  );
});
