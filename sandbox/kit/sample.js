/**
 * Sample data for mocks: a page with six sections of real widget types, the page menu's items,
 * and a live editor state (the real store and live.svelte.js) holding the page, for the real
 * components that read it (SectionSettings, …).
 */
import { createStore } from '../../src/editor/store.js';
import { createLive } from '../../src/editor/svelte/state/live.svelte.js';
import { WIDGET_TYPES } from '../../src/widgets/index.js';

export const FILE = 'pages/pag-smph.json';

/** A widget: widget('wdg-1', 'grid', 'People'), for your own sampleLive([...]) pages. */
export const widget = (id, type, title) => ({ id, type, ...(title && { title }) });
export const SECTIONS = [
  { id: 'sec-1', name: 'Eeliya Rasta', widgets: [widget('wdg-1', 'hero')] },
  { id: 'sec-2', widgets: [widget('wdg-2', 'text')] },
  { id: 'sec-3', name: 'Work', widgets: [widget('wdg-3', 'grid', 'People'), widget('wdg-4', 'button')] },
  { id: 'sec-4', widgets: [widget('wdg-5', 'list', 'Albums')] },
  { id: 'sec-5', widgets: [widget('wdg-6', 'projects', 'Things I build')] },
  {
    id: 'sec-6',
    widgets: [widget('wdg-7', 'projects', 'Things I build'), widget('wdg-8', 'grid', 'Places')],
  },
];

/**
 * Fixed site content for `<EditorState files={SAMPLE_FILES}>`: a mock that needs no real site
 * data passes it, so it never fetches the dev server's /__editor/content (which can fail with
 * "Failed to fetch" and leave the error in the shot).
 */
export const SAMPLE_FILES = {
  'site.json': { version: 1, name: 'Eeliya Rasta' },
  'header.json': { version: 1, header: [{ label: 'Home', page: 'pag-smph' }] },
  'routes.json': { version: 1, routes: { '/': 'pag-smph' } },
  [FILE]: { version: 1, kind: 'page', id: 'pag-smph', meta: { title: 'Home' }, sections: SECTIONS },
};

/** Page menu entries (main.js pageEntries: ui.pages). */
export const PAGES = [
  { kind: 'page', path: '/', title: 'Eeliya Rasta: Photography & Projects', group: 'Pages' },
  { kind: 'page', path: '/about/', title: 'About', group: 'Pages' },
  { kind: 'page', path: '/projects/', title: 'Projects', group: 'Pages' },
  { kind: 'part', id: 'footer', title: 'Footer' },
];

/** A widget's name in the editor (the registry's label). */
export const labelOf = (b) => WIDGET_TYPES[b.type]?.label || b.type;

/**
 * Ready-made pages for section-card mocks (pass the name to sampleLive). `at` is the index:
 *   short   0 unnamed (text) · 1 "Work" (grid People, button)
 *   full    0 unnamed (text) · 1 "Work" (grid People, button) · 2 "Albums" (list) ·
 *           3 a very long name (projects, grid Places) · 4 unnamed (projects, button)
 *   states  0 "Work" (grid People, button) · 1 "Contact", switched off (button) · 2 unnamed, no widgets
 */
const LONG = 'Selected portrait and editorial work from the last three years';
export const samplePage = {
  short: [
    { id: 'sec-1', widgets: [widget('wdg-1', 'text')] },
    {
      id: 'sec-2',
      name: 'Work',
      widgets: [widget('wdg-2', 'grid', 'People'), widget('wdg-3', 'button')],
    },
  ],
  full: [
    { id: 'sec-1', widgets: [widget('wdg-1', 'text')] },
    {
      id: 'sec-2',
      name: 'Work',
      widgets: [widget('wdg-2', 'grid', 'People'), widget('wdg-3', 'button')],
    },
    { id: 'sec-3', name: 'Albums', widgets: [widget('wdg-4', 'list', 'Albums')] },
    {
      id: 'sec-4',
      name: LONG,
      widgets: [widget('wdg-5', 'projects', 'Things I build'), widget('wdg-6', 'grid', 'Places')],
    },
    { id: 'sec-5', widgets: [widget('wdg-7', 'projects', 'Side projects'), widget('wdg-8', 'button')] },
  ],
  states: [
    {
      id: 'sec-1',
      name: 'Work',
      widgets: [widget('wdg-1', 'grid', 'People'), widget('wdg-2', 'button')],
    },
    { id: 'sec-2', name: 'Contact', enabled: false, widgets: [widget('wdg-3', 'button')] },
    { id: 'sec-3', widgets: [] },
  ],
};

/**
 * A live editor state with a sample page loaded (a fresh one each call): sampleLive() the
 * six-section SECTIONS, sampleLive('short' | 'full' | 'states') a samplePage, or
 * sampleLive([...sections]) your own.
 */
export function sampleLive(sections = SECTIONS) {
  if (typeof sections === 'string') {
    if (!samplePage[sections]) throw new Error(`No samplePage "${sections}"`);
    sections = samplePage[sections];
  }
  const store = createStore();
  store.load({ [FILE]: { title: 'Home', sections: structuredClone(sections) } });
  return createLive(store);
}
