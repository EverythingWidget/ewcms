import { plural } from './lib/format.js';

export const COMING_SOON = 'Coming soon';

export const GROUPS = [
  { id: 'theme', label: 'Theme' },
  { id: 'structure', label: 'Structure' },
  { id: 'site', label: 'Site' },
];

export const AREAS = [
  {
    id: 'color',
    label: 'Color',
    icon: 'droplet',
    subtitle: () => 'Palette and role colors',
    group: 'theme',
    status: 'ready',
    opens: { at: 'theme/color' },
  },
  {
    id: 'typography',
    label: 'Typography',
    icon: 'font',
    subtitle: () => 'Fonts and text styles',
    group: 'theme',
    status: 'ready',
    opens: { at: 'theme/typography' },
  },
  {
    id: 'layout',
    label: 'Layout',
    icon: 'table-columns',
    subtitle: () => 'Contained width and section space',
    group: 'theme',
    status: 'ready',
    opens: { at: 'theme/layout' },
  },
  {
    id: 'custom-css',
    label: 'Custom CSS',
    icon: 'code',
    subtitle: () => 'Rules loaded last',
    group: 'theme',
    status: 'ready',
    opens: { popup: true },
  },
  {
    id: 'animations',
    label: 'Animations',
    icon: 'play',
    subtitle: () => 'Timing, library and page entrance',
    at: {
      name: 'animations',
      field: 'library.name',
      free: true,
      forms: { animations: '', animation: (form) => form.target.name },
      form: (sub) => (sub ? 'animation/' + encodeURIComponent(sub) : ''),
    },
    group: 'theme',
    status: 'ready',
    opens: { panel: () => import('./svelte/animations/AnimationsPanel.svelte') },
  },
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
      forms: { 'page-style': 'style', 'page-motion': 'motion' },
      form: (sub, { target }) =>
        (sub === 'style' || sub === 'motion') && target?.kind === 'page' && target.pid
          ? [target.pid, sub].join('/')
          : '',
    },
    group: 'structure',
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
      forms: { header: '' },
      // the tab is always in the form, the start one too (header/menu)
      form: (sub) => ['header', sub || 'menu'].join('/'),
    },
    group: 'structure',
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
    group: 'structure',
    status: 'ready',
    part: 'footer',
    opens: { panel: () => import('./svelte/content/ContentPanel.svelte') },
  },
  {
    id: 'templates',
    label: 'Templates',
    icon: 'table-cells-large',
    subtitle: (n) => plural(n.templates ?? 0, 'template'),
    at: { name: 'templates' },
    group: 'structure',
    status: 'ready',
    opens: { panel: () => import('./svelte/templates/TemplatesPanel.svelte') },
  },
  {
    id: 'site-settings',
    label: 'Site settings',
    icon: 'gear',
    subtitle: () => 'Name, SEO, forms and redirects',
    // a dialog over the place (form=site-settings/<tab>); old at=site-settings links open it
    at: { name: 'site-settings', dialog: 'siteSettings' },
    group: 'site',
    status: 'ready',
    opens: {
      dialog: async () => (await import('./svelte/dialogs/dialogs.svelte.js')).openSiteSettings(),
    },
  },
  {
    id: 'media',
    label: 'Media',
    icon: 'images',
    subtitle: (n) => plural(n.images ?? 0, 'image'),
    at: { name: 'media', dialog: 'media', forms: { media: '' } },
    group: 'site',
    status: 'ready',
    opens: {
      dialog: async () => {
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
    at: {
      name: 'sources',
      dialog: 'sources',
      free: true,
      forms: { 'source-item': '', 'source-properties': '' },
    },
    group: 'site',
    status: 'ready',
    opens: {
      dialog: async () => (await import('./svelte/dialogs/dialogs.svelte.js')).openSources(),
    },
  },
  {
    id: 'history',
    label: 'History',
    icon: 'clock-rotate-left',
    subtitle: () => 'Past publishes',
    group: null,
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
    group: null,
    status: 'ready',
    opens: { dialog: async () => (await import('./svelte/dialogs/dialogs.svelte.js')).openAbout() },
  },
  {
    id: 'theme',
    label: 'Theme',
    group: 'theme',
    menu: false,
    status: 'ready',
    at: {
      name: 'theme',
      field: 'themeElement',
      subs: ['color', 'typography', 'layout'],
      subOnly: true,
      forms: { color: 'color', typography: 'typography', layout: 'layout' },
      form: (sub) => sub,
    },
    opens: { panel: () => import('./svelte/theme/ThemePanel.svelte') },
  },
];

export const opensIn = (a) =>
  a?.opens?.panel
    ? 'panel'
    : a?.opens?.dialog
      ? 'dialog'
      : a?.opens?.popup
        ? 'popup'
        : a?.opens?.at
          ? 'place'
          : null;

export const menuOf = (group) => AREAS.filter((a) => a.group === group && a.menu !== false);

export const EDIT_PANEL = 'pages';
export const partOf = (panel) => AREAS.find((a) => a.id === panel)?.part ?? null;
export const EDIT_PANELS = [EDIT_PANEL, ...AREAS.filter((a) => a.part).map((a) => a.id)];
export const panelForTarget = (t) => (t?.kind === 'part' ? t.id : EDIT_PANEL);
export const TEMPLATES_PANEL = 'templates';

export const areaOf = (id) => AREAS.find((a) => a.id === id);
