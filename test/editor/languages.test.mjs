import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { languageOptions, langHint, pathInLanguage } from '../../src/editor/lib/languages.js';
import { setContentDir } from '../../src/render/content/files.js';
import { languagesOp, createLocalDataLayer, save } from '../../src/editor/server/local-data-layer.mjs';
import { pagesOp } from '../../src/editor/server/pages-ops.mjs';
import { createStore } from '../../src/editor/store.js';
import { createLanguageSwitch } from '../../src/editor/lib/language-switch.js';
import { ui } from '../../src/editor/svelte/state/ui.svelte.js';
import { tempDir } from '../helpers/temp-dir.mjs';
import { fakeBridge } from '../helpers/editor-fakes.mjs';

const TWO = fileURLToPath(new URL('../fixtures/two-languages', import.meta.url));
const copyTwo = () => {
  const root = tempDir('lang-edit-');
  fs.cpSync(TWO, root, { recursive: true });
  return root;
};
const readJson = (root, file) => JSON.parse(fs.readFileSync(path.join(root, 'content', file), 'utf8'));

test('languages: one list (with a site own lang), a hint when its folder is not the one in use', () => {
  setContentDir('content/en');
  assert.equal(languageOptions()[0].value, 'en');
  assert.equal(languageOptions('nl').length, languageOptions().length);
  assert.equal(languageOptions('nl-BE').at(-1).value, 'nl-BE');
  assert.equal(langHint('en'), '');
  assert.equal(langHint('en-GB'), '');
  assert.match(
    langHint('de'),
    /^Uses content\/en\/ until content\/de\/ exists; the running ewcms dev then picks it up\.$/,
  );
});

test('preview path maps /about/ to /nl/about/ and back', () => {
  const languages = ['en', 'nl'];
  assert.equal(pathInLanguage('/about/', 'nl', languages), '/nl/about/');
  assert.equal(pathInLanguage('/nl/about/', 'en', languages), '/about/');
  assert.equal(pathInLanguage('/', 'nl', languages), '/nl/');
  assert.equal(pathInLanguage('/nl/', 'en', languages), '/');
});

test('adding a language writes /languages and creates its folder; removing updates /languages', () => {
  const root = tempDir('lang-add-');
  fs.mkdirSync(path.join(root, 'content/en/pages'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'content/site.json'),
    JSON.stringify({ version: 1, url: 'https://example.com', lang: 'en' }),
  );
  fs.writeFileSync(
    path.join(root, 'content/en/footer.json'),
    JSON.stringify({ version: 1, sections: [] }),
  );
  fs.writeFileSync(
    path.join(root, 'content/en/pages/pag-home.json'),
    JSON.stringify({ version: 1, kind: 'page', id: 'pag-home', sections: [] }),
  );
  const added = languagesOp(root, { op: 'add', lang: 'nl' });
  assert.equal(added.status, 200, JSON.stringify(added.body));
  assert.deepEqual(readJson(root, 'site.json').languages, ['en', 'nl']);
  assert.ok(fs.existsSync(path.join(root, 'content/nl')));
  const removed = languagesOp(root, { op: 'remove', lang: 'nl' });
  assert.equal(removed.status, 200, JSON.stringify(removed.body));
  assert.equal(readJson(root, 'site.json').languages, undefined);
  assert.ok(fs.existsSync(path.join(root, 'content/nl')));
});

test('switching to a language missing the page offers create; confirming copies it; cancel changes nothing', async () => {
  const root = copyTwo();
  const data = createLocalDataLayer(root);
  const store = createStore();
  const loaded = data.load('en');
  store.load(loaded.files);
  const live = { files: store.current, routeOf: () => ({ pid: 'pag-enly' }) };
  const bridge = fakeBridge({ path: '/en/only-english/' });
  ui.lang = 'en';
  ui.path = '/en/only-english/';
  ui.target = { kind: 'page', pid: 'pag-enly', path: '/en/only-english/', title: 'Only in English' };
  const flow = createLanguageSwitch({
    store,
    live,
    bridge,
    data: {
      load: (lang) => data.load(lang),
      pagesOp: (body) => {
        const r = pagesOp(root, body);
        if (r.status !== 200) throw new Error(r.body.error);
        return r.body;
      },
    },
    save: async () => true,
    loadSite: async (lang) => data.load(lang),
  });
  const cancelled = await flow.switchLanguage('nl', {
    askCreate: async () => false,
  });
  assert.equal(cancelled, false);
  assert.equal(ui.lang, 'en');
  assert.ok(!fs.existsSync(path.join(root, 'content/nl/pages/pag-enly.json')));
  const created = await flow.switchLanguage('nl', {
    askCreate: async () => true,
  });
  assert.equal(created, true);
  assert.equal(ui.lang, 'nl');
  const page = readJson(root, 'nl/pages/pag-enly.json');
  assert.equal(page.id, 'pag-enly');
  assert.equal(page.meta.title, 'Only in English');
  assert.deepEqual(page.sections, readJson(root, 'en/pages/pag-enly.json').sections);
});

test('switching with unsaved edits asks first; discard drops them, save writes them to the old language', async () => {
  const root = copyTwo();
  const data = createLocalDataLayer(root);
  const store = createStore();
  store.load(data.load('nl').files);
  const live = { files: store.current, routeOf: () => ({ pid: 'pag-over' }) };
  const bridge = fakeBridge({ path: '/over-ons/' });
  ui.lang = 'nl';
  ui.path = '/over-ons/';
  ui.target = { kind: 'page', pid: 'pag-over', path: '/over-ons/', title: 'Over ons' };
  store.set('lang/header.json', '/labels/mn-over', 'Wie we zijn');
  let asked = 0;
  const flow = createLanguageSwitch({
    store,
    live,
    bridge,
    data: { load: (lang) => data.load(lang), pagesOp: async () => ({}) },
    save: async () => {
      const r = save(root, { 'lang/header.json': store.current['lang/header.json'] }, () => {}, 'nl');
      if (r.status !== 200) throw new Error(r.body.error);
      store.markSaved(['lang/header.json']);
      return true;
    },
    loadSite: async (lang) => data.load(lang),
  });
  const stayed = await flow.switchLanguage('en', {
    askUnsaved: async () => {
      asked++;
      return 'cancel';
    },
  });
  assert.equal(stayed, false);
  assert.equal(asked, 1);
  assert.equal(store.current['lang/header.json'].labels['mn-over'], 'Wie we zijn');
  const discarded = await flow.switchLanguage('en', {
    askUnsaved: async () => 'discard',
  });
  assert.equal(discarded, true);
  assert.equal(readJson(root, 'nl/header.json').labels['mn-over'], 'Over ons');
  store.replace(data.load('nl').files);
  ui.lang = 'nl';
  store.set('lang/header.json', '/labels/mn-over', 'Wie we zijn');
  const saved = await flow.switchLanguage('en', {
    askUnsaved: async () => 'save',
  });
  assert.equal(saved, true);
  assert.equal(readJson(root, 'nl/header.json').labels['mn-over'], 'Wie we zijn');
});
