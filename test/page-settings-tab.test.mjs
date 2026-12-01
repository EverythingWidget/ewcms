// The page Settings tab: id 'page-settings' (never 'settings' or the old 'seo', except the
// session migration), two Collapsible cards, and the old stacked pane margins gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test("the page tab id is 'page-settings', not 'seo' (except the session migration) and never 'settings'", () => {
  const persist = read('src/editor/svelte/persist.js');
  const content = read('src/editor/svelte/ContentPanel.svelte');
  const seo = read('src/editor/svelte/SeoSection.svelte');
  const ui = read('src/editor/svelte/ui.svelte.js');

  assert.match(content, /\['page-settings', 'Settings'\],/);
  assert.doesNotMatch(content, /\['seo', 'SEO'\]/);
  assert.doesNotMatch(content, /\['settings'/);
  assert.match(content, /shownTab === 'page-settings'/);
  assert.doesNotMatch(content, /shownTab === 'seo'/);

  assert.match(persist, /PAGE_TABS = \['sections', 'page-motion', 'style', 'page-settings'\]/);
  assert.doesNotMatch(persist, /PAGE_TABS = \[[^\]]*'seo'/);
  assert.doesNotMatch(persist, /PAGE_TABS = \[[^\]]*'settings'/);
  // the only 'seo' tab id in persist is the migration (a saved value becomes Settings)
  assert.match(persist, /function pageTabOf\(tab\) \{/);
  assert.match(persist, /if \(tab === 'seo'\) return 'page-settings';/);
  assert.match(persist, /if \(tab === 'element-motion'\) return 'sections';/);
  assert.match(persist, /PAGE_TABS\.includes\(pageTabOf\(saved\.pageTab\)\)/);
  assert.match(persist, /key\.startsWith\('pagetab:'\) \? pageTabOf\(v\) : v/);
  const persistSeo = [...persist.matchAll(/'seo'/g)];
  assert.equal(persistSeo.length, 1, "persist.js mentions the old 'seo' tab id only in pageTabOf");

  assert.match(ui, /'page-settings'/);
  assert.doesNotMatch(ui, /\| 'seo'/);
  assert.doesNotMatch(ui, /\| 'settings'/);

  assert.match(seo, /key=\{`page-settings:\$\{file\}:seo`\}/);
  assert.match(seo, /key=\{`page-settings:\$\{file\}:custom-code`\}/);
  assert.match(seo, /title="SEO"/);
  assert.match(seo, /title="Custom code"/);
  assert.match(seo, /<Collapsible[\s\S]*<Collapsible/);
  assert.match(seo, /<Hint flush>/);
  assert.doesNotMatch(seo, /pane__head/);
  assert.doesNotMatch(seo, /class="seo fields"/);
  // the old flat-pane stacked margins (heading + preview + Hint) are gone; the card's gap is the rhythm
  assert.doesNotMatch(seo, /\.seo__head\s*\{[^}]*margin:\s*var\(--space-4\)/);
  assert.doesNotMatch(seo, /\.seo__serp,\s*\.seo__card\s*\{[^}]*margin-bottom:/);

  const tabId = /\[\s*'seo',\s*'SEO'\s*\]|shownTab === 'seo'|PAGE_TABS = \[[^\]]*'seo'|ui\.pageTab = 'seo'/;
  const hits = [];
  const walk = (dir, rel) => {
    for (const n of readdirSync(dir, { withFileTypes: true })) {
      if (n.name === 'node_modules' || n.name === '.generated') continue;
      const p = `${dir}/${n.name}`;
      const r = rel ? `${rel}/${n.name}` : n.name;
      if (n.isDirectory()) walk(p, r);
      else if (/\.(js|mjs|svelte)$/.test(n.name)) {
        const text = readFileSync(p, 'utf8');
        if (tabId.test(text)) hits.push(r);
      }
    }
  };
  walk(`${root}/src`, 'src');
  assert.deepEqual(hits, [], hits.join(', '));
});
