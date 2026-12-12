// The look's finer tokens (F86–F96): the default site's tokens.scss lists each optional one after
// its `// @optional` line, and ewcms check doesn't ask a theme for them; the type scale it asks for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { requiredPart, themeWarning } from '../src/cli/cli.mjs';
import { loadSiteConfig } from '../src/cli/site-config.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const defaultSite = fs.readFileSync(path.join(root, 'default-site/theme/tokens.scss'), 'utf8');

test('ewcms check asks only for the tokens before @optional', () => {
  const dir = tempDir('ewcms-opt-');
  fs.mkdirSync(path.join(dir, 'theme'));
  fs.writeFileSync(path.join(dir, 'theme/tokens.scss'), requiredPart(defaultSite));
  assert.equal(themeWarning(loadSiteConfig(dir)), '');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('F85: the default site has the type scale, the engine\'s defaults; check asks for it, theme.json "typography" counts', () => {
  const required = requiredPart(defaultSite);
  const dir = tempDir('ewcms-type-');
  fs.mkdirSync(path.join(dir, 'theme'));
  fs.writeFileSync(
    path.join(dir, 'theme/tokens.scss'),
    required.replace(/^\s*--type-(title|heading)-[\w-]+: [^;]+;\n/gm, ''),
  );
  const w = themeWarning(loadSiteConfig(dir));
  assert.match(
    w,
    /doesn't set 6 token\(s\) of the type scale \(--type-title-min, .*content\/theme\.json "typography"/,
  );
  assert.doesNotMatch(w, /of the look/);
  fs.mkdirSync(path.join(dir, 'content'));
  fs.writeFileSync(
    path.join(dir, 'content/theme.json'),
    JSON.stringify({ typography: { title: { min: 30, max: 60, line: 1 }, heading: { min: 20 } } }),
  );
  assert.match(
    themeWarning(loadSiteConfig(dir)),
    /doesn't set 2 token\(s\) .*\(--type-heading-max, --type-heading-lh\)/,
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

