import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteFonts, absoluteUrls } from '../../src/editor/lib/site-fonts.js';

const face = (family, url) => ({
  type: 5,
  cssText: `@font-face { font-family: ${family}; src: url(${url}) format("woff2"); font-weight: 400; }`,
  style: { getPropertyValue: (p) => (p === 'font-family' ? family : '') },
});
const doc = {
  baseURI: 'http://localhost:5185/over-mij/',
  documentElement: {},
  defaultView: {
    getComputedStyle: () => ({
      getPropertyValue: (n) =>
        ({
          '--f-display': ` Asap, 'Helvetica Neue', sans-serif`,
          '--f-body': `"Work Sans", Arial`,
        })[n],
    }),
  },
  styleSheets: [
    { href: null, cssRules: [face('Asap', '/fonts/asap.woff2')] },
    {
      href: 'http://localhost:5185/assets/main.css',
      cssRules: [{ cssRules: [face('"Work Sans"', '../fonts/ws.woff2')] }],
    },
    {
      get cssRules() {
        throw new Error('cross-origin');
      },
    },
  ],
};

test('siteFonts: the faces renamed, url()s absolute, the stacks pointing at them', () => {
  const f = siteFonts(doc);
  assert.equal(f.display, `"site Asap", 'Helvetica Neue', sans-serif`);
  assert.equal(f.body, `"site Work Sans", Arial`);
  assert.match(
    f.css,
    /font-family: "site Asap"; src: url\("http:\/\/localhost:5185\/fonts\/asap\.woff2"\)/,
  );
  assert.match(
    f.css,
    /font-family: "site Work Sans"; src: url\("http:\/\/localhost:5185\/fonts\/ws\.woff2"\)/,
  );
  assert.equal(siteFonts(null), null);
  assert.equal(
    absoluteUrls('url(data:font/woff2;base64,AA)', 'http://x/'),
    'url(data:font/woff2;base64,AA)',
  );
});


import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tempDir } from '../helpers/temp-dir.mjs';
import { loadSiteConfig } from '../../src/cli/site-config.mjs';
import { syncSiteFonts } from '../../src/cli/site-fonts.mjs';
import { checkType, typeVarList } from '../../src/render/layout/type.js';

const repo = fileURLToPath(new URL('../..', import.meta.url));

function fontSite() {
  const dir = tempDir('ewcms-fonts-');
  cpSync(path.join(repo, 'default-site'), dir, {
    recursive: true,
    filter: (p) => !/[\\/](dist|node_modules|\.generated)([\\/]|$)/.test(p),
  });
  return dir;
}

function setFamilies(dir, families) {
  const file = path.join(dir, 'content/theme.json');
  const theme = JSON.parse(readFileSync(file, 'utf8'));
  theme.typography = { ...(theme.typography || {}) };
  if (families) theme.typography.families = families;
  else delete theme.typography.families;
  writeFileSync(file, `${JSON.stringify(theme, null, 2)}\n`);
}

function fakeGoogle() {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    const u = String(url);
    if (u.startsWith('https://fonts.googleapis.com/css2')) {
      const weight = /wght@(\d+)/.exec(u)[1];
      return new Response(
        `/* latin-ext */\n@font-face { src: url(https://fonts.gstatic.com/ext-${weight}.woff2) format('woff2'); }\n` +
          `/* latin */\n@font-face { src: url(https://fonts.gstatic.com/latin-${weight}.woff2) format('woff2'); }\n`,
      );
    }
    return new Response(Buffer.from(`wOF2 ${u}`));
  };
  return { calls, fetchImpl };
}

const offline = async () => {
  throw new Error('offline');
};

function build(dir) {
  return execFileSync(
    process.execPath,
    [path.join(repo, 'src/cli/bin.mjs'), 'build', '--root', dir, '--no-images'],
    {
      env: { ...process.env, EWCMS_ENGINE: repo },
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
}

const generated = (dir) =>
  existsSync(path.join(dir, '.generated/fonts'))
    ? readdirSync(path.join(dir, '.generated/fonts')).filter((f) => f.endsWith('.woff2')).sort()
    : [];

test('typography.families joins the theme fonts: its family sets the font variables', () => {
  const theme = {
    typography: {
      families: [{ family: 'Montserrat', weights: [400, 700] }],
      fonts: { body: 'Montserrat' },
    },
  };
  assert.deepEqual(checkType(theme.typography), []);
  assert.deepEqual(typeVarList(theme, [{ family: 'DM Mono' }]), [
    ['--f-body', "'Montserrat', sans-serif"],
  ]);
  assert.ok(checkType({ families: [{ family: 'Montserrat', weights: [450] }] }).length);
});

test('a downloaded family is in the built page with its @font-face and preload, served from the site', async () => {
  const dir = fontSite();
  try {
    setFamilies(dir, [{ family: 'Montserrat', weights: [400, 700] }]);
    const google = fakeGoogle();
    await syncSiteFonts(loadSiteConfig(dir), { fetchImpl: google.fetchImpl });
    assert.deepEqual(generated(dir), ['montserrat-400.woff2', 'montserrat-700.woff2']);
    assert.ok(google.calls.some((u) => u.endsWith('/latin-400.woff2')));
    build(dir);
    const html = readFileSync(path.join(dir, 'dist/index.html'), 'utf8');
    assert.match(html, /@font-face \{ font-family: "Montserrat";[^}]*font-weight: 700;/);
    assert.match(html, /<link rel="preload" href="\/fonts\/montserrat-400\.woff2" as="font"/);
    assert.ok(existsSync(path.join(dir, 'dist/fonts/montserrat-400.woff2')));
    assert.ok(existsSync(path.join(dir, 'dist/fonts/dm-mono-400.woff2')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('removing a family or a weight deletes its downloaded file and keeps public/fonts', async () => {
  const dir = fontSite();
  try {
    const site = () => loadSiteConfig(dir);
    const google = fakeGoogle();
    setFamilies(dir, [
      { family: 'Montserrat', weights: [400, 700] },
      { family: 'Lora', weights: [400] },
    ]);
    await syncSiteFonts(site(), { fetchImpl: google.fetchImpl });
    assert.deepEqual(generated(dir), [
      'lora-400.woff2',
      'montserrat-400.woff2',
      'montserrat-700.woff2',
    ]);
    setFamilies(dir, [{ family: 'Montserrat', weights: [400] }]);
    await syncSiteFonts(site(), { fetchImpl: google.fetchImpl });
    assert.deepEqual(generated(dir), ['montserrat-400.woff2']);
    setFamilies(dir, null);
    await syncSiteFonts(site(), { fetchImpl: google.fetchImpl });
    assert.deepEqual(generated(dir), []);
    assert.ok(existsSync(path.join(dir, 'public/fonts/dm-mono-400.woff2')));
    assert.ok(existsSync(path.join(dir, 'public/fonts/momo-trust-display-400.woff2')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a second sync with the files already downloaded does not fetch again', async () => {
  const dir = fontSite();
  try {
    setFamilies(dir, [{ family: 'Montserrat', weights: [400] }]);
    await syncSiteFonts(loadSiteConfig(dir), { fetchImpl: fakeGoogle().fetchImpl });
    const again = fakeGoogle();
    await syncSiteFonts(loadSiteConfig(dir), { fetchImpl: again.fetchImpl });
    assert.deepEqual(again.calls, []);
    await assert.doesNotReject(syncSiteFonts(loadSiteConfig(dir), { fetchImpl: offline }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a missing font with no network names the family; a site with only its own fonts builds as before', async () => {
  const dir = fontSite();
  try {
    const before = (() => {
      build(dir);
      return readFileSync(path.join(dir, 'dist/index.html'), 'utf8');
    })();
    assert.ok(!before.includes('/fonts/montserrat'));
    assert.match(before, /rel="preload" href="\/fonts\/dm-mono-400\.woff2"/);
    setFamilies(dir, [{ family: 'Montserrat', weights: [400] }]);
    await assert.rejects(
      syncSiteFonts(loadSiteConfig(dir), { fetchImpl: offline }),
      /Montserrat/,
    );
    mkdirSync(path.join(dir, '.generated'), { recursive: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
