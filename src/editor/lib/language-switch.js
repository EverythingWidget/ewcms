import { SITE, pageFileOf } from '../../render/content/files.js';
import { languageOfPath, pathInLanguage } from './languages.js';
import { ui } from '../svelte/state/ui.svelte.js';

export function languagesOfFiles(files) {
  const site = files?.[SITE] || {};
  const lang = String(site.lang || 'en');
  const listed = Array.isArray(site.languages) ? site.languages.map(String) : [];
  return listed.length > 1 ? listed : [lang];
}

export function createLanguageSwitch({ store, live, bridge, data, save, loadSite }) {
  async function apply(lang, files) {
    store.replace(files);
    ui.lang = lang;
    const languages = languagesOfFiles(files);
    const path = pathInLanguage(bridge.path() || ui.path || '/', lang, languages);
    if (path !== (bridge.path() || ui.path)) bridge.navigate(path);
    else if (bridge.path()) bridge.reload();
  }

  async function switchLanguage(to, { askUnsaved, askCreate } = {}) {
    const languages = languagesOfFiles(live.files);
    const from = ui.lang || languageOfPath(bridge.path() || ui.path || '/', languages) || languages[0];
    if (!to || to === from) return true;
    if (store.dirtyFiles().length) {
      const choice = askUnsaved ? await askUnsaved() : 'cancel';
      if (choice !== 'save' && choice !== 'discard') return false;
      if (choice === 'save' && !(await save({ quiet: true }))) return false;
      if (choice === 'discard') {
        const loaded = await loadSite(from);
        store.replace(loaded.files);
      }
    }
    let loaded = await data.load(to);
    const pid = ui.target?.kind === 'page' ? ui.target.pid : live.routeOf(bridge.path() || ui.path)?.pid;
    const file = pid && pageFileOf(pid);
    if (file && !loaded.files[file]) {
      const create = askCreate ? await askCreate(to) : false;
      if (!create) return false;
      await data.pagesOp({ op: 'translate', id: pid, lang: to, from });
      loaded = await data.load(to);
    }
    const next = loadSite ? await loadSite(to) : loaded;
    await apply(to, next.files || loaded.files);
    return true;
  }

  return { switchLanguage };
}
