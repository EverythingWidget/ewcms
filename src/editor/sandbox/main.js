import { mount } from 'svelte';
import { settled } from './kit/ready.js';
import { readyFlag } from '../lib/page-ready.js';
import { pickVariants } from './kit/variants.js';
import './viewer.css';

// this machine's mocks (src/editor/sandbox/mocks/: git-ignored), and the kit's demo (tracked) as "kit-demo"
const svelteMocks = {
  ...import.meta.glob('./mocks/*.svelte'),
  './mocks/kit-demo.svelte': () => import('./kit/demo.svelte'),
};
const htmlMocks = import.meta.glob('./mocks/*.html', { query: '?raw', import: 'default' });

const params = new URLSearchParams(location.search);
const names = (params.get('mock') || '').split(',').filter(Boolean);
const root = document.getElementById('sandbox');
if (names.length) document.documentElement.classList.add('is-mock');
async function load(name) {
  const svelte = svelteMocks[`./mocks/${name}.svelte`];
  const html = htmlMocks[`./mocks/${name}.html`];
  if (svelte) return svelte();
  if (html) return { html: await html() };
  return null;
}
function render(name, mod, into, props = {}) {
  if (mod?.default) mount(mod.default, { target: into, props });
  else if (mod?.html) into.innerHTML = mod.html;
  else into.innerHTML = `<p>No mock "${name}".</p>`;
}
function bar() {
  const nav = document.createElement('nav');
  nav.className = 'vw-bar';
  const back = document.createElement('a');
  back.href = location.pathname;
  back.textContent = '← Mocks';
  const name = document.createElement('span');
  name.textContent = names.join(', ');
  nav.append(back, name);
  document.body.prepend(nav);
}

async function mocks() {
  // the editor's styles, icons and the panel: only here, never on the viewer
  await Promise.all([
    import('../styles/editor.scss'),
    import('@fortawesome/fontawesome-free/css/fontawesome.css'),
    import('@fortawesome/fontawesome-free/css/solid.css'),
    import('./sandbox.scss'),
  ]);
  if (!params.get('shot')) bar();
  if (params.get('width'))
    root.style.setProperty('--mock-w', `${parseInt(params.get('width'), 10)}px`);
  if (params.get('bare')) root.classList.add('is-bare');
  // a shot hides the scrollbars (sandbox.scss .sb-no-scrollbars: they take no room, as before),
  // unless ?scrollbars=1 or a mock exports scrollbars = true (a mock about scrolling)
  let scrollbars = !!params.get('scrollbars');
  // every mock's variants, for scripts/mock.mjs: { name: ['few', 'many'] } (one shot each)
  window.__mockVariants = {};
  const drawn = [];
  for (const name of names) {
    const mod = await load(name);
    if (mod?.scrollbars === true) scrollbars = true;
    if (Array.isArray(mod?.variants)) window.__mockVariants[name] = mod.variants.map((v) => v.name);
    for (const v of pickVariants(mod?.variants, params.get('variant'), name))
      drawn.push({ name, mod, v });
  }
  for (const { name, mod, v } of drawn) {
    const item = document.createElement('section');
    item.className = 'sb-item';
    if (drawn.length > 1) {
      const label = document.createElement('p');
      label.className = 'sb-label';
      label.textContent = v.name ? `${name} · ${v.name}` : name;
      item.append(label);
    }
    const panel = document.createElement('div');
    panel.className = 'sb-panel';
    item.append(panel);
    root.append(item);
    render(name, mod, panel, v.props);
  }
  if (params.get('shot') && !scrollbars) document.documentElement.classList.add('sb-no-scrollbars');
}

async function main() {
  if (names.length) await mocks();
  else mount((await import('./Viewer.svelte')).default, { target: root });
  await settled(); // what a mock loads first (kit/ready.js hold)
  // fonts settled (a face whose request headless Chrome cancelled loaded again from its
  // bytes), then data-ready="ok" (lib/page-ready.js)
  ready.drawn();
}

const ready = readyFlag(root);

main().catch((err) => {
  root.textContent = String(err?.stack || err);
  // scripts/mock.mjs loads the page again on this (a cold dev server's first load can fail
  // with "Failed to fetch dynamically imported module" while Vite optimizes dependencies)
  ready.failed(String(err?.message || err));
});
