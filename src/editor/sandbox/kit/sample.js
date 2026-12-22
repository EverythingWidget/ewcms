import { createStore } from '../../store.js';
import { createLive } from '../../svelte/state/live.svelte.js';
import { WIDGET_TYPES } from '../../../widgets/index.js';

export const FILE = 'pages/pag-smph.json';
export const widget = (id, type, title) => ({ id, type, ...(title && { title }) });
export const SECTIONS = [
  { id: 'sec-1', name: 'Eeliya Rasta', widgets: [widget('wdg-1', 'text')] },
  { id: 'sec-2', widgets: [widget('wdg-2', 'text')] },
  {
    id: 'sec-3',
    name: 'Work',
    widgets: [widget('wdg-3', 'grid', 'People'), widget('wdg-4', 'button')],
  },
  { id: 'sec-4', widgets: [widget('wdg-5', 'list', 'Albums')] },
  { id: 'sec-5', widgets: [widget('wdg-6', 'projects', 'Things I build')] },
  {
    id: 'sec-6',
    widgets: [widget('wdg-7', 'projects', 'Things I build'), widget('wdg-8', 'grid', 'Places')],
  },
];
export const SAMPLE_FILES = {
  'site.json': { version: 1, name: 'Eeliya Rasta' },
  'header.json': { version: 1, menu: [{ label: 'Home', page: 'pag-smph' }] },
  'routes.json': { version: 1, routes: { '/': 'pag-smph' } },
  [FILE]: { version: 1, kind: 'page', id: 'pag-smph', meta: { title: 'Home' }, sections: SECTIONS },
};
export const PAGES = [
  { kind: 'page', path: '/', title: 'Eeliya Rasta: Photography & Projects', group: 'Pages' },
  { kind: 'page', path: '/about/', title: 'About', group: 'Pages' },
  { kind: 'page', path: '/projects/', title: 'Projects', group: 'Pages' },
  { kind: 'part', id: 'footer', title: 'Footer' },
];
export const labelOf = (b) => WIDGET_TYPES[b.type]?.label || b.type;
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
    {
      id: 'sec-5',
      widgets: [widget('wdg-7', 'projects', 'Side projects'), widget('wdg-8', 'button')],
    },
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
export function sampleLive(sections = SECTIONS) {
  if (typeof sections === 'string') {
    if (!samplePage[sections]) throw new Error(`No samplePage "${sections}"`);
    sections = samplePage[sections];
  }
  const store = createStore();
  store.load({ [FILE]: { title: 'Home', sections: structuredClone(sections) } });
  return createLive(store);
}
