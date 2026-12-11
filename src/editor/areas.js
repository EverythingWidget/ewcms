import { plural } from './lib/format.js';

export const COMING_SOON = 'Coming soon';

// `at` is how an area is named in the editor's URL (?edit&at=<name>[/<sub>], src/editor/svelte/state/at.js):
//   name   the `at` of the area (the Pages list)
//   edit   a second name for the same panel in edit mode (a page open: `page`)
//   field  the ui state its sub-place lives in (a path into `ui`), subs the names it takes
//   start  the sub-place shown when `at` names none (never written), free: any one name (a library animation)
// Media, Sources and About are windows, not places: the dialogs of dialogs.svelte.js name those.
export const AREAS = [
  {
    id: 'pages',
    label: 'Pages',
    icon: 'file-lines',
    subtitle: (n) => plural(n.pages ?? 0, 'page'),
    at: {
      name: 'pages',
      edit: 'page',
      field: 'pageTab',
      subs: ['sections', 'motion', 'style'],
      start: 'sections',
    },
    status: 'ready',
    opens: { panel: () => import('./svelte/content/ContentPanel.svelte') },
  },
  {
    id: 'header',
    label: 'Header',
    icon: 'window-maximize',
    subtitle: () => 'The menu, logo and button',
    at: {
      name: 'header',
      field: 'sections.headertab',
      subs: ['menu', 'elements', 'style'],
      start: 'menu',
    },
    status: 'ready',
    part: 'header',
    opens: { panel: () => import('./svelte/content/ContentPanel.svelte') },
  },
  {
    id: 'footer',
    label: 'Footer',
    icon: 'window-minimize',
    subtitle: () => 'Its sections and widgets',
    at: { name: 'footer' },
    status: 'ready',
    part: 'footer',
    opens: { panel: () => import('./svelte/content/ContentPanel.svelte') },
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
          import('./svelte/state/media.svelte.js'),
          import('./svelte/state/ui.svelte.js'),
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
    opens: { window: async () => (await import('./svelte/dialogs/dialogs.svelte.js')).openSources() },
  },
  {
    id: 'theme',
    label: 'Theme',
    icon: 'palette',
    subtitle: () => 'Color, typography and layout',
    at: { name: 'theme', field: 'themeElement', subs: ['color', 'typography', 'layout'] },
    status: 'ready',
    opens: { panel: () => import('./svelte/theme/ThemePanel.svelte') },
  },
  {
    id: 'templates',
    label: 'Templates',
    icon: 'table-cells-large',
    subtitle: (n) => plural(n.templates ?? 0, 'template'),
    at: { name: 'templates' },
    status: 'ready',
    opens: { panel: () => import('./svelte/templates/TemplatesPanel.svelte') },
  },
  {
    id: 'animations',
    label: 'Animations',
    icon: 'play',
    subtitle: () => 'Timing, library and page entrance',
    at: { name: 'animations', field: 'library.name', free: true },
    status: 'ready',
    opens: { panel: () => import('./svelte/animations/AnimationsPanel.svelte') },
  },
  {
    id: 'site-settings',
    label: 'Site settings',
    icon: 'gear',
    subtitle: () => 'Name, SEO, forms and redirects',
    at: { name: 'site-settings' },
    status: 'ready',
    opens: { panel: () => import('./svelte/site-settings/SiteSettingsPanel.svelte') },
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
    opens: { window: async () => (await import('./svelte/dialogs/dialogs.svelte.js')).openAbout() },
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

export const areaOf = (id) => AREAS.find((a) => a.id === id);
