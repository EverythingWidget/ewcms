import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finalUrl } from '../../src/client/lib/final-url.js';
import { crossesLanguage } from '../../src/client/lib/language.js';

const at = (href) => new URL(href, 'https://site.example');

test('router: a redirected fetch ends at its final URL, with the hash asked for', () => {
  const asked = at('/people/old/#3');
  assert.equal(
    finalUrl(asked, { redirected: false, url: 'https://site.example/people/old/' }),
    asked,
  );
  assert.equal(finalUrl(asked, undefined), asked);
  const to = finalUrl(asked, { redirected: true, url: 'https://site.example/models/old/' });
  assert.equal(to.pathname + to.search + to.hash, '/models/old/#3');
  const own = finalUrl(asked, { redirected: true, url: 'https://site.example/m/?a=1#top' });
  assert.equal(own.pathname + own.search + own.hash, '/m/?a=1#top');
  const draft = finalUrl(at('/old/?draft=x'), {
    redirected: true,
    url: 'https://site.example/new/?draft=x',
  });
  assert.equal(draft.pathname + draft.search, '/new/?draft=x');
  assert.equal(finalUrl(asked, { redirected: true, url: 'https://elsewhere.example/' }), null);
});

test('a link that crosses languages is a full page load', () => {
  const langs = ['nl', 'en'];
  assert.equal(crossesLanguage('/over-ons/', '/en/about/', langs), true);
  assert.equal(crossesLanguage('/en/about/', '/over-ons/', langs), true);
  assert.equal(crossesLanguage('/en/about/', '/en/only/', langs), false);
  assert.equal(crossesLanguage('/over-ons/', '/alleen-nl/', langs), false);
  assert.equal(crossesLanguage('/', '/en/', langs), true);
  assert.equal(crossesLanguage('/en/about/', '/en/only/', ['en']), false);
  assert.equal(crossesLanguage('/a/', '/b/', []), false);
});

test('router: asking again for the page that is coming plays it once', async () => {
  const { queueNav, nextNav } = await import('../../src/client/lib/nav-queue.js');
  const ask = (href, push = true) => ({ url: at(href), push });
  const running = at('/about/?draft=x');
  assert.equal(queueNav(running, ask('/about/?draft=x')), null);
  const other = ask('/projects/?draft=x');
  assert.equal(queueNav(running, other), other);
  assert.equal(queueNav(null, other), other);
  assert.ok(queueNav(running, ask('/about/?draft=x#top')));
  assert.equal(nextNav(other, at('/about/?draft=x')), other);
  assert.equal(nextNav(ask('/about/?draft=x'), at('/about/?draft=x')), null);
  assert.equal(nextNav(null, at('/about/')), null);
});
