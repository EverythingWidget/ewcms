import { createStore } from '../../store.js';
import { createLive } from '../../svelte/state/live.svelte.js';
import { selectWidgets, setMode, ui } from '../../svelte/state/ui.svelte.js';
import { upd } from '../../svelte/state/update.svelte.js';
import { pageMenu } from '../../lib/page-entries.js';
import pkg from '../../../../package.json';

const MADE_UP = [
  'Journal',
  'Workshops',
  'Prints',
  'Exhibitions',
  'Press',
  'Contact',
  'Gear',
  'Clients',
  'Booking',
  'Pricing',
  'FAQ',
  'Legal',
];
export function withPages(files, n = 12) {
  const out = structuredClone(files);
  const header = out['header.json'] || { version: 1, menu: [] };
  const links = [...(header.menu || [])];
  const routing = out['routes.json'] || { version: 1, routes: {} };
  const routes = { ...routing.routes };
  for (let i = 0; i < n; i++) {
    const title =
      MADE_UP[i % MADE_UP.length] +
      (i >= MADE_UP.length ? ` ${1 + Math.floor(i / MADE_UP.length)}` : '');
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const id = `pag-mk${String(i).padStart(2, '0')}`;
    routes[`/${slug}/`] = id;
    out[`pages/${id}.json`] = {
      version: 1,
      kind: 'page',
      id,
      meta: { title },
      sections: [],
    };
    if (i < n / 2) links.push({ label: title, page: id });
  }
  out['header.json'] = { ...header, menu: links };
  out['routes.json'] = { ...routing, routes };
  return out;
}
export async function siteFiles() {
  const res = await fetch('/__editor/content', { cache: 'no-store' });
  if (!res.ok) throw new Error(`/__editor/content: ${res.status}`);
  return (await res.json()).files;
}

const UPDATE = {
  available: () => ({
    current: pkg.version,
    latest: '9.9.9',
    available: true,
    changes: ['A made-up change for the mock', 'Another one'],
    pin: `^${pkg.version}`,
  }),
  'up-to-date': () => ({
    current: pkg.version,
    latest: pkg.version,
    available: false,
    changes: [],
    pin: `^${pkg.version}`,
  }),
};
export function editorState({
  files = {},
  path = '/',
  pages = 0,
  panel = 'pages',
  mode = 'browse',
  widget = null,
  update = null,
} = {}) {
  const n = pages === 'many' ? 12 : Number(pages) || 0;
  const store = createStore();
  store.load(structuredClone(n ? withPages(files, n) : files));
  const live = createLive(store);
  ui.panel = panel;
  setMode(mode);
  ui.path = path;
  ui.pages = pageMenu(store.current, live.routes);
  const shown = ui.pages.find((p) => p.kind === 'page' && p.path === path);
  if (shown) ui.target = shown;
  selectWidgets(widget ? [widget] : []);
  if (update && !UPDATE[update]) throw new Error(`update: 'available' | 'up-to-date' | null`);
  upd.info = update ? UPDATE[update]() : null;
  upd.phase = 'offer';
  upd.later = false;
  return live;
}
