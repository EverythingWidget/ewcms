import test from 'node:test';
import assert from 'node:assert/strict';
import { PHONE_MAX, PHONE_MQ } from '../../src/render/layout/grid.js';
import { sizes } from '../../src/render/helpers.js';

test('the phone breakpoint: PHONE_MAX is $bp-sm in the site tokens; sizes() uses it', () => {
  assert.equal(PHONE_MQ, `(max-width: ${PHONE_MAX}px)`);
  assert.equal(sizes('100vw', '50vw'), `(max-width: ${PHONE_MAX}px) 100vw, 50vw`);
});

