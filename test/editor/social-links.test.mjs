import { test } from 'node:test';
import assert from 'node:assert/strict';

const INSTAGRAM = 'https://www.instagram.com/unicderma/';
const MASTODON = 'https://mastodon.social/@unic';

async function mountSocialLinks(social) {
  const { createStore } = await import('../../src/editor/store.js');
  const { SITE } = await import('../../src/render/content/files.js');
  const dom = await import('../helpers/dom.mjs');
  const store = createStore();
  store.load({ [SITE]: { version: 1, ...(social ? { social } : {}) } });
  const { createLive } = await dom.loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await dom.load('site-settings/SocialLinks.svelte');
  const target = dom.document.createElement('div');
  dom.document.body.append(target);
  mount(Component, { target, props: { live } });
  flushSync();
  const inputOf = (name) =>
    [...target.querySelectorAll('.field')]
      .find((field) => field.querySelector('.field__label')?.textContent.trim() === name)
      ?.querySelector('input');
  const type = (name, value) => {
    const input = inputOf(name);
    input.value = value;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    input.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    flushSync();
  };
  return { store, SITE, inputOf, type, cleanup: dom.cleanup };
}

test('filling Instagram adds one /social entry and clearing it removes it', async () => {
  const { store, SITE, type, cleanup } = await mountSocialLinks();
  type('Instagram', INSTAGRAM);
  assert.deepEqual(store.get(SITE, '/social'), [{ label: 'Instagram', url: INSTAGRAM }]);
  type('Instagram', '');
  assert.equal((store.get(SITE, '/social') ?? []).length, 0);
  await cleanup();
});

test('existing entries load into their network field and an unknown host survives an edit', async () => {
  const { store, SITE, inputOf, type, cleanup } = await mountSocialLinks([
    { label: 'Mastodon', url: MASTODON },
    { label: 'Insta', url: INSTAGRAM },
  ]);
  assert.equal(inputOf('Instagram').value, INSTAGRAM);
  type('TikTok', 'https://www.tiktok.com/@unic');
  const urls = store.get(SITE, '/social').map((entry) => entry.url);
  assert.ok(urls.includes(MASTODON));
  assert.ok(urls.includes(INSTAGRAM));
  assert.equal(urls.length, 3);
  await cleanup();
});
