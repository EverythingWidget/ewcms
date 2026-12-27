import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { build, check } from '../../src/cli/cli.mjs';
import { SITE_A } from '../fixtures/index.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const MARK = 'ew-custom-css-cascade-marker';

function copy() {
  const root = tempDir('custom-css-build-');
  fs.cpSync(SITE_A, root, { recursive: true });
  return root;
}

function cssText(root) {
  const dir = path.join(root, 'dist');
  const files = [];
  const walk = (d) => {
    for (const name of fs.readdirSync(d)) {
      const file = path.join(d, name);
      if (fs.statSync(file).isDirectory()) walk(file);
      else if (name.endsWith('.css')) files.push(file);
    }
  };
  walk(dir);
  return files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
}

async function quietly(fn) {
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, saved);
  }
}

test('a site with theme/custom.css includes its CSS after engine and widget styles', async () => {
  const root = copy();
  fs.mkdirSync(path.join(root, 'theme'), { recursive: true });
  fs.writeFileSync(path.join(root, 'theme/custom.css'), `.${MARK} { color: rgb(1, 2, 3); }\n`);
  await quietly(() => build(root, { images: false }));
  const css = cssText(root);
  const widget = css.indexOf('.wgt--button');
  const custom = css.indexOf(`.${MARK}`);
  assert.ok(widget >= 0, 'built CSS includes widget styles');
  assert.ok(custom >= 0, 'built CSS includes theme/custom.css');
  assert.ok(custom > widget, 'custom CSS comes after widget styles');
});

test('a site without theme/custom.css builds and passes check cleanly', async () => {
  const root = copy();
  assert.equal(fs.existsSync(path.join(root, 'theme/custom.css')), false);
  const ok = await quietly(() => check(root, { lint: false }));
  assert.equal(ok, true);
  await quietly(() => build(root, { images: false }));
  const css = cssText(root);
  assert.ok(css.includes('.wgt--button'));
  assert.equal(css.includes(MARK), false);
});

test('an empty theme/custom.css builds and passes check cleanly', async () => {
  const root = copy();
  fs.mkdirSync(path.join(root, 'theme'), { recursive: true });
  fs.writeFileSync(path.join(root, 'theme/custom.css'), '\n');
  const ok = await quietly(() => check(root, { lint: false }));
  assert.equal(ok, true);
  await quietly(() => build(root, { images: false }));
  assert.ok(cssText(root).includes('.wgt--button'));
});

test('incomplete theme/custom.css still builds and lands after widget styles', async () => {
  const root = copy();
  fs.mkdirSync(path.join(root, 'theme'), { recursive: true });
  fs.writeFileSync(path.join(root, 'theme/custom.css'), `.${MARK} { color:\n`);
  await quietly(() => build(root, { images: false }));
  const css = cssText(root);
  const widget = css.indexOf('.wgt--button');
  const custom = css.indexOf(`.${MARK}`);
  assert.ok(widget >= 0);
  assert.ok(custom > widget);
});
