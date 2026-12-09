import { plural } from './lib/format.js';

export const COMING_SOON = 'Coming soon';

export const AREAS = [
  {
    id: 'pages',
    label: 'Pages',
    icon: 'file-lines',
    subtitle: (n) => plural(n.pages ?? 0, 'page'),
    status: 'ready',
    opens: { panel: () => import('./svelte/ContentPanel.svelte') },
  },
  {
    id: 'header',
    label: 'Header',
    icon: 'window-maximize',
    subtitle: () => 'The menu, logo and button',
    status: 'ready',
    part: 'header',
    opens: { panel: () => import('./svelte/ContentPanel.svelte') },
  },
  {
    id: 'footer',
    label: 'Footer',
    icon: 'window-minimize',
    subtitle: () => 'Its sections and widgets',
    status: 'ready',
    part: 'footer',
    opens: { panel: () => import('./svelte/ContentPanel.svelte') },
  },
  {
    id: 'media',
    label: 'Media',
    icon: 'images',
    subtitle: (n) => plural(n.images ?? 0, 'image'),
    status: 'ready',
    opens: {
      window: async () => {
        const [{ openMedia }, { ui }] = await Promise.all([
          import('./svelte/media.svelte.js'),
          import('./svelte/ui.svelte.js'),
        ]);
        openMedia({ key: ui.media.key });
      },
    },
  },
  {
    id: 'sources',
    label: 'Sources',
    icon: 'database',
    subtitle: (n) => `${plural(n.sources ?? 0, 'source')}, ${plural(n.items ?? 0, 'item')}`,
    status: 'ready',
    opens: { window: async () => (await import('./svelte/modals.svelte.js')).openSources() },
  },
  {
    id: 'theme',
    label: 'Theme',
    icon: 'palette',
    subtitle: () => 'Color, typography and layout',
    status: 'ready',
    opens: { panel: () => import('./svelte/ThemePanel.svelte') },
  },
  {
    id: 'templates',
    label: 'Templates',
    icon: 'table-cells-large',
    subtitle: (n) => plural(n.templates ?? 0, 'template'),
    status: 'ready',
    opens: { panel: () => import('./svelte/TemplatesPanel.svelte') },
  },
  {
    id: 'animations',
    label: 'Animations',
    icon: 'play',
    subtitle: () => 'Timing, library and page entrance',
    status: 'ready',
    opens: { panel: () => import('./svelte/AnimationsPanel.svelte') },
  },
  {
    id: 'site-settings',
    label: 'Site settings',
    icon: 'gear',
    subtitle: () => 'Name, SEO, forms and redirects',
    status: 'ready',
    opens: { panel: () => import('./svelte/SiteSettingsPanel.svelte') },
  },
  {
    id: 'history',
    label: 'History',
    icon: 'clock-rotate-left',
    subtitle: () => 'Past publishes',
    status: 'soon',
    opens: null,
  },
  {
    id: 'about',
    label: 'About',
    icon: 'circle-info',
    subtitle: ({ update: u } = {}) =>
      u?.available ? `Update to ${u.latest}` : u?.current ? `ewcms ${u.current}` : 'ewcms',
    highlight: (n) => !!n.update?.highlighted,
    status: 'ready',
    opens: { window: async () => (await import('./svelte/modals.svelte.js')).openAbout() },
  },
];

export const opensIn = (a) => (a?.opens?.panel ? 'panel' : a?.opens?.window ? 'window' : null);

export const PANELS = ['areas', ...AREAS.filter((a) => opensIn(a) === 'panel').map((a) => a.id)];

export const EDIT_PANEL = 'pages';
// a site part (Header, Footer) is an area of its own: its panel is the editor of that part
export const partOf = (panel) => AREAS.find((a) => a.id === panel)?.part ?? null;
export const EDIT_PANELS = [EDIT_PANEL, ...AREAS.filter((a) => a.part).map((a) => a.id)];
export const panelForTarget = (t) => (t?.kind === 'part' ? t.id : EDIT_PANEL);
export const TEMPLATES_PANEL = 'templates';

export const PANEL_ALIASES = { settings: 'site-settings' };

export const MOVED_OUT = { settings: { animation: 'animations' } };

export const SECTION_ALIASES = {
  'site-settings:type': 'theme:typography',
  'theme:type': 'theme:typography',
  'site-settings:layout': 'theme:layout',
};

export const panelOf = (value) => PANEL_ALIASES[value] ?? value;

export const sectionKeyOf = (key) => {
  const at = key.indexOf(':');
  const area = at > 0 && PANEL_ALIASES[key.slice(0, at)];
  const next = area ? area + key.slice(at) : key;
  return SECTION_ALIASES[next] ?? next;
};

export const areaOf = (id) => AREAS.find((a) => a.id === id);
