import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadSiteConfig } from './site-config.mjs';
import { registerWidgets } from '../widgets/index.js';

export function widgetModulesOf(root) {
  const site = loadSiteConfig(root);
  const list = site.config.widgets || [];
  if (!Array.isArray(list)) throw new Error('ewcms.config.mjs: "widgets" must be a list of paths');
  return list.map((spec) => {
    const at = path.resolve(site.root, String(spec));
    const isFile = /\.m?js$/.test(at);
    const dir = isFile ? path.dirname(at) : at;
    const index = isFile ? at : path.join(dir, 'index.js');
    if (!fs.existsSync(index))
      throw new Error(
        `ewcms.config.mjs widgets: "${spec}" has no ${path.relative(site.root, index)}`,
      );
    const opt = (name) => (fs.existsSync(path.join(dir, name)) ? path.join(dir, name) : null);
    return { spec, dir, index, style: opt('style.scss'), client: opt('client.js') };
  });
}

export async function loadSiteWidgets(root, load = (file) => import(pathToFileURL(file).href)) {
  const defs = [];
  for (const m of widgetModulesOf(root)) {
    const mod = await load(m.index);
    defs.push(mod.default);
  }
  return defs;
}

export async function registerSiteWidgets(root, { load, register = registerWidgets } = {}) {
  const defs = await loadSiteWidgets(root, load);
  register(defs, `${path.basename(loadSiteConfig(root).root)}/ewcms.config.mjs widgets`);
  return defs;
}

const id = (file) => JSON.stringify(file.split(path.sep).join('/'));

export function widgetsModule(root) {
  const mods = widgetModulesOf(root);
  return (
    mods.map((m, i) => `import w${i} from ${id(m.index)};\n`).join('') +
    `export default [${mods.map((_, i) => `w${i}`).join(', ')}];\n`
  );
}

export async function widgetClientsModule(root, load) {
  const mods = await typedWidgetModulesOf(root, load);
  const styles = mods.filter((m) => m.style).map((m) => `import ${id(m.style)};\n`);
  const clients = mods.filter((m) => m.client);
  return (
    styles.join('') +
    clients.map((m, i) => `import c${i} from ${id(m.client)};\n`).join('') +
    `export default [${clients.map((m, i) => `{ type: ${JSON.stringify(m.type)}, init: c${i} }`).join(', ')}];\n`
  );
}

export async function typedWidgetModulesOf(root, load) {
  const mods = widgetModulesOf(root);
  const defs = await loadSiteWidgets(root, load);
  return mods.map((m, i) => ({ ...m, type: defs[i]?.type }));
}
