// covers: bin/, vite.js, index.html, default-site/, src/cli/, src/render/, src/client/, test/helpers/temp-dir.mjs
// Custom code, a real build (split out of custom-code.test.mjs): $ sequences stay as written, and a
// snippet that needs consent stays in the page's blob until Accept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, cpSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseHTML } from 'linkedom';
import { slotStored } from '../src/render/custom-code.js';
import { CONSENT_CODE_ID } from '../src/render/consent.js';
import { initConsent, resetConsent } from '../src/client/consent.js';
import { tempDir } from './helpers/temp-dir.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test("a real build leaves $', $& and $$ in Custom code as written", { timeout: 20000 }, () => {
  const head = "<script>window.price='$'+1; window.ref='$&';</script>";
  const bodyEnd = '<script>var cur="US$$";</script>';
  const dir = tempDir('ewcms-cc-dollar-');
  try {
    const src = fileURLToPath(new URL('../default-site', import.meta.url));
    cpSync(src, dir, {
      recursive: true,
      filter: (p) => !/[\\/](dist|node_modules|\.generated)([\\/]|$)/.test(p),
    });
    const siteFile = path.join(dir, 'content/site.json');
    const siteJson = JSON.parse(readFileSync(siteFile, 'utf8'));
    siteJson.customCode = { headEnd: slotStored(head), bodyEnd: slotStored(bodyEnd) };
    writeFileSync(siteFile, `${JSON.stringify(siteJson, null, 2)}\n`);
    execFileSync(
      process.execPath,
      [path.join(root, 'bin/ewcms.mjs'), 'build', '--root', dir, '--no-images'],
      {
        env: { ...process.env, EWCMS_ENGINE: root },
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    const html = readFileSync(path.join(dir, 'dist/index.html'), 'utf8');
    assert.ok(html.includes(head), 'headEnd snippet is in the built HTML exactly');
    assert.ok(html.includes(bodyEnd), 'bodyEnd snippet is in the built HTML exactly');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the editor write path stores { html, needsConsent }; a build keeps a gated snippet in the blob until Accept', { timeout: 20000 }, () => {
  const snippet = '<meta name="ew-gated" content="1">';
  const stored = slotStored(snippet, true);
  assert.deepEqual(stored, { html: snippet, needsConsent: true });

  const dir = tempDir('ewcms-cc-consent-');
  try {
    const src = fileURLToPath(new URL('../default-site', import.meta.url));
    cpSync(src, dir, {
      recursive: true,
      filter: (p) => !/[\\/](dist|node_modules|\.generated)([\\/]|$)/.test(p),
    });
    const siteFile = path.join(dir, 'content/site.json');
    const siteJson = JSON.parse(readFileSync(siteFile, 'utf8'));
    siteJson.cookieBanner = true;
    siteJson.customCode = { headEnd: stored };
    writeFileSync(siteFile, `${JSON.stringify(siteJson, null, 2)}\n`);
    execFileSync(
      process.execPath,
      [path.join(root, 'bin/ewcms.mjs'), 'build', '--root', dir, '--no-images'],
      {
        env: { ...process.env, EWCMS_ENGINE: root },
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    const html = readFileSync(path.join(dir, 'dist/index.html'), 'utf8');
    assert.match(html, new RegExp(`id="${CONSENT_CODE_ID}"`));
    const { document } = parseHTML(html);
    const blob = document.getElementById(CONSENT_CODE_ID);
    assert.ok(blob, 'gated JSON blob is on the page');
    assert.equal(JSON.parse(blob.textContent).headEnd, snippet);
    assert.equal(document.querySelector('meta[name="ew-gated"]'), null);
    assert.ok(document.querySelector('[data-consent-settings]'), 'Cookie settings is in the footer');
    assert.ok(document.getElementById('ewcms-consent'));

    const store = {
      map: new Map(),
      getItem(k) {
        return this.map.has(k) ? this.map.get(k) : null;
      },
      setItem(k, v) {
        this.map.set(k, String(v));
      },
    };
    resetConsent();
    const start = initConsent({ doc: document, store });
    assert.equal(start.choice, '');
    assert.equal(document.getElementById('ewcms-consent').hidden, false);
    document.querySelector('[data-consent="accept"]').dispatchEvent(
      new document.defaultView.Event('click', { bubbles: true }),
    );
    assert.ok(document.querySelector('meta[name="ew-gated"]'), 'Accept injects the gated snippet');
    assert.equal(document.getElementById('ewcms-consent').hidden, true);
    document.querySelector('[data-consent-settings]').dispatchEvent(
      new document.defaultView.Event('click', { bubbles: true }),
    );
    assert.equal(document.getElementById('ewcms-consent').hidden, false, 'Cookie settings reopens the banner');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
