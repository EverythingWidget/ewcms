// The page Settings tab: id 'page-settings' (never 'settings' or 'seo'), the SEO Collapsible card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test("the page tab id is 'page-settings', not 'seo' and never 'settings'", () => {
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
  assert.match(persist, /function pageTabOf\(tab\) \{/);
  assert.match(persist, /if \(tab === 'element-motion'\) return 'sections';/);
  assert.match(persist, /PAGE_TABS\.includes\(pageTabOf\(saved\.pageTab\)\)/);
  assert.match(persist, /key\.startsWith\('pagetab:'\) \? pageTabOf\(v\) : v/);

  assert.match(ui, /'page-settings'/);
  assert.doesNotMatch(ui, /\| 'seo'/);
  assert.doesNotMatch(ui, /\| 'settings'/);

  assert.match(seo, /key=\{`page-settings:\$\{file\}:seo`\}/);
  assert.match(seo, /title="SEO"/);
  assert.match(seo, /<Hint flush>/);
  assert.doesNotMatch(seo, /pane__head/);
  assert.doesNotMatch(seo, /class="seo fields"/);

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
