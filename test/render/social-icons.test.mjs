import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { loadContent } from '../../src/cli/content.mjs';
import { checkContentOf } from '../../src/cli/cli.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { header, phoneMenu } from '../../src/render/shell/header.js';
import { SITE_A } from '../fixtures/index.mjs';
import { NETWORKS, networkOf, withSocialLink } from '../../src/render/social-icons.js';
import { tempDir } from '../helpers/temp-dir.mjs';

const base = loadContent(SITE_A);
const { routes } = buildRoutes(base);
const INSTAGRAM = 'https://www.instagram.com/unicderma/';
const cta = { show: true, label: 'Afspraak Maken', page: 'pag-boha' };

const ctxOf = (more, social = [{ label: 'Instagram', url: INSTAGRAM }]) => ({
  ...base,
  routes,
  site: { ...base.site, social },
  header: { ...base.header, cta, ...more },
});
const pillOf = (ctx) =>
  parseHTML(`<!doctype html><html><body>${header(ctx)}</body></html>`).document.querySelector('[data-header-item="social"]');

test('socialIcons: true shows the Instagram link after the CTA, with a name and an icon', () => {
  const pill = pillOf(ctxOf({ socialIcons: true }));
  const links = [...pill.children];
  assert.equal(links.length, 1, 'one social link');
  const [a] = links;
  assert.equal(a.getAttribute('href'), INSTAGRAM);
  assert.equal(a.getAttribute('target'), '_blank');
  assert.equal(a.getAttribute('rel'), 'noopener');
  assert.equal(a.getAttribute('aria-label'), 'Instagram');
  assert.ok(a.querySelector('svg'), 'an icon');
});

test('socialIcons: every social link, in order, each on its network', () => {
  const social = [
    { label: 'Facebook', url: 'https://facebook.com/x' },
    { label: 'WhatsApp', url: 'https://wa.me/31600000000' },
    { label: 'Twitter', url: 'https://twitter.com/x' },
  ];
  const links = [...pillOf(ctxOf({ socialIcons: true }, social)).querySelectorAll('.nav__social')];
  assert.deepEqual(
    links.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href'), !!a.querySelector('svg')]),
    social.map((s) => [s.label, s.url, true]),
  );
});

test('socialIcons: left out or false, the header is exactly as before', () => {
  const before = header(ctxOf({}));
  assert.equal(header(ctxOf({ socialIcons: false })), before);
  assert.ok(!before.includes('nav__social'));
});

test('socialIcons: a URL on no known network shows its label as text', () => {
  const pill = pillOf(ctxOf({ socialIcons: true }, [{ label: 'GitHub', url: 'https://github.com/Eeliya' }]));
  const a = pill.querySelector('.nav__social');
  assert.equal(a.getAttribute('href'), 'https://github.com/Eeliya');
  assert.equal(a.textContent, 'GitHub');
  assert.equal(a.querySelector('svg'), null);
});

test('socialIcons: an unsafe URL is not made a link', () => {
  const pill = pillOf(ctxOf({ socialIcons: true }, [{ label: 'Instagram', url: 'javascript:alert(1)' }]));
  assert.equal(pill, null, 'no social item without a safe link');
  const body = header(ctxOf({ socialIcons: true }, [{ label: 'Instagram', url: 'javascript:alert(1)' }]));
  assert.ok(!body.includes('javascript:'));
});

test('socialIcons: the phone menu foot shows every social icon', () => {
  const social = base.site.social;
  const on = parseHTML(`<!doctype html><html><body>${phoneMenu(ctxOf({ socialIcons: true }, social))}</body></html>`)
    .document;
  const links = [...on.querySelectorAll('.mmenu__foot .nav__social')];
  assert.equal(links.length, social.length);
  assert.deepEqual(
    links.map((a) => a.getAttribute('aria-label') || a.textContent),
    social.map((s) => s.label),
  );
  const off = phoneMenu(ctxOf({}, social));
  assert.doesNotMatch(off, /nav__social/);
  assert.match(off, /mmenu__foot/);
});

const GUIDE = fileURLToPath(new URL('../fixtures/agent-guide', import.meta.url));

function siteWith(file, change) {
  const root = tempDir('social-icons-');
  fs.cpSync(GUIDE, root, { recursive: true });
  const p = path.join(root, file);
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  change(d);
  fs.writeFileSync(p, JSON.stringify(d, null, 2));
  return root;
}

test('check: a socialIcons that is not true or false is refused, naming header.json and the key', async () => {
  const root = siteWith('content/header.json', (d) => (d.socialIcons = 'yes'));
  const problems = await checkContentOf(root);
  assert.ok(
    problems.some((p) => /content\/header\.json: "socialIcons" must be true or false/.test(p)),
    problems.join('\n'),
  );
  assert.deepEqual(await checkContentOf(siteWith('content/header.json', (d) => (d.socialIcons = true))), []);
});

test('check: socialIcons on without any social link is a warning, not a problem', async () => {
  const root = siteWith('content/header.json', (d) => (d.socialIcons = true));
  const site = path.join(root, 'content/site.json');
  const s = JSON.parse(fs.readFileSync(site, 'utf8'));
  delete s.social;
  fs.writeFileSync(site, JSON.stringify(s, null, 2));
  const warnings = [];
  assert.deepEqual(await checkContentOf(root, { warnings }), []);
  assert.match(
    warnings.join('\n'),
    /content\/header\.json: "socialIcons" is on, but content\/site\.json has no "social" links: nothing to show/,
  );
});

test('withSocialLink keeps entries in network order and replaces a network in place', () => {
  let list = withSocialLink([], 'tiktok', 'https://www.tiktok.com/@a');
  list = withSocialLink(list, 'instagram', INSTAGRAM);
  list = withSocialLink(list, 'x', 'https://x.com/a');
  assert.deepEqual(list.map((entry) => networkOf(entry.url)), ['instagram', 'x', 'tiktok']);
  assert.equal(list[0].label, 'Instagram');
  list = withSocialLink(list, 'x', ' ');
  assert.deepEqual(list.map((entry) => networkOf(entry.url)), ['instagram', 'tiktok']);
});

test('every network in NETWORKS is recognised from its own host', () => {
  const sample = { instagram: 'instagram.com', facebook: 'facebook.com', linkedin: 'linkedin.com', x: 'x.com', youtube: 'youtube.com', tiktok: 'tiktok.com', pinterest: 'pinterest.com', whatsapp: 'wa.me' };
  for (const [network] of NETWORKS) assert.equal(networkOf(`https://${sample[network]}/a`), network);
});
