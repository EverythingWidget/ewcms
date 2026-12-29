import { readFormSchema } from './schema.js';
import headerSchema from './header.form.schema.json';
import menuItemSchema from './menu-item.form.schema.json';
import {
  HEADER as HEADER_FILE,
  LANG_HEADER,
  LANG_SITE,
  SITE,
  THEME,
} from '../../render/content/files.js';
import { editorName } from '../lib/editor-name.js';
import {
  headerBorderColorOf,
  headerBorderOf,
  headerOverlayOf,
  headerPositionOf,
  headerShadowOf,
  headerSubmenuStyleOf,
} from '../../render/theme/header-look.js';
import { headerRows } from '../../render/shell/header-rows.js';
import { phoneToggleOf } from '../../render/shell/header.js';
import { siteRoleColorsOf } from '../../render/theme/colors.js';

const HEADER_FORM = readFormSchema(headerSchema);
const MENU_ITEM = readFormSchema(menuItemSchema);

const lookValue = (live, key) =>
  live.get(THEME, `/header/${key}`) ?? live.get(HEADER_FILE, `/${key}`);

export function headerFormSchema(live, { tab = 'style', phone = false } = {}) {
  const site = siteRoleColorsOf(live.current(THEME));
  const border = headerBorderOf(lookValue(live, 'border'));
  const rowsKey = phone ? 'rowsPhone' : 'rows';
  const phoneToggle = phoneToggleOf({ phoneToggle: live.get(HEADER_FILE, '/phoneToggle') });
  const tabs = HEADER_FORM.tabs.map((t) => {
    if (t.id === 'style') {
      const fields = t.fields
        .filter((f) => f.pointer !== '/borderColor' || border !== 'none')
        .map((f) => {
          if (f.pointer === '/roleColorsName')
            return {
              ...f,
              file: THEME,
              ptr: '/header/roleColorsName',
              fallback: site,
              oldValue: live.get(HEADER_FILE, '/roleColorsName'),
              clearOld: () => {
                if (live.get(HEADER_FILE, '/roleColorsName') !== undefined)
                  live.store.set(HEADER_FILE, '/roleColorsName', undefined);
              },
            };
          if (f.pointer === '/rows')
            return {
              ...f,
              pointer: '/' + rowsKey,
              file: THEME,
              ptr: `/header/${rowsKey}`,
              value: headerRows(lookValue(live, rowsKey)) ?? undefined,
            };
          if (f.pointer === '/position')
            return { ...f, value: headerPositionOf(live.get(HEADER_FILE, '/position')) };
          if (f.pointer === '/overlay')
            return { ...f, value: headerOverlayOf(live.get(HEADER_FILE, '/overlay')) };
          if (f.write === 'header-look') {
            const key = f.pointer.slice(1);
            const shown =
              key === 'border'
                ? border
                : key === 'borderColor'
                  ? headerBorderColorOf(lookValue(live, 'borderColor'))
                  : key === 'submenuStyle'
                    ? headerSubmenuStyleOf(lookValue(live, 'submenuStyle'))
                    : headerShadowOf(lookValue(live, 'shadow'));
            return { ...f, file: THEME, ptr: `/header/${key}`, value: shown };
          }
          return f;
        });
      return { ...t, fields };
    }
    if (t.id === 'elements') {
      const social = live.get(SITE, '/social');
      const hasSocial = Array.isArray(social) && social.length > 0;
      const mapElements = (list) =>
        (list || [])
          .filter(
            (f) =>
              f.type === 'collapsible' ||
              (f.pointer !== '/phoneToggle/icon' && f.pointer !== '/phoneToggle/style') ||
              phoneToggle.mode === 'icon',
          )
          .filter((f) => f.action !== 'open-social-links' || !hasSocial)
          .map((f) => {
            if (f.type === 'collapsible') return { ...f, fields: mapElements(f.fields) };
            if (f.pointer === '/name') return { ...f, file: LANG_SITE, ptr: '/name' };
            if (f.pointer === '/cta/label') return { ...f, file: LANG_HEADER, ptr: '/cta/label' };
            if (f.pointer === '/cta/link')
              return {
                ...f,
                file: HEADER_FILE,
                ptr: '/cta',
                value: live.get(HEADER_FILE, '/cta'),
              };
            if (f.pointer === '/phoneToggle/mode') return { ...f, value: phoneToggle.mode };
            if (f.pointer === '/phoneToggle/icon') return { ...f, value: phoneToggle.icon };
            if (f.pointer === '/phoneToggle/style') return { ...f, value: phoneToggle.style };
            if (f.pointer === '/cta/style')
              return { ...f, value: live.get(HEADER_FILE, '/cta/style') ?? 'primary' };
            if (f.pointer === '/socialIcons')
              return { ...f, value: live.get(HEADER_FILE, '/socialIcons') === true };
            if (f.pointer === '/cta/show')
              return { ...f, value: !!live.get(HEADER_FILE, '/cta/show') };
            return f;
          });
      return { ...t, fields: mapElements(t.fields) };
    }
    return t;
  });
  const current = tabs.find((t) => t.id === tab) || tabs[0];
  return { ...HEADER_FORM, tabs: [], fields: current?.fields || [] };
}

export function menuItemFormSchema(live, { path, entry, sources }) {
  const base = path.length > 1 ? `/menu/${path[0]}/children/${path[1]}` : `/menu/${path[0]}`;
  const labelKey = (all = false) => (entry?.id ? `${entry.id}${all ? '.all' : ''}` : '');
  const hasSubmenu = path.length === 1 && !!(entry.items || entry.children?.length);
  const hasLink = !!(entry.page || entry.item || entry.href);
  const fields = MENU_ITEM.fields
    .filter((f) => {
      if (f.pointer === '/items') return !entry.children?.length;
      if (f.pointer === '/all') return hasSubmenu && hasLink;
      return true;
    })
    .map((f) => {
      if (f.info || f.action) return f;
      if (f.pointer === '/label' || f.pointer === '/all') {
        const all = f.pointer === '/all';
        const key = labelKey(all);
        return {
          ...f,
          file: LANG_HEADER,
          ptr: key ? `/labels/${key}` : '/labels/',
          value: key ? live.get(LANG_HEADER, `/labels/${key}`) : undefined,
        };
      }
      if (f.type === 'link')
        return {
          ...f,
          file: HEADER_FILE,
          ptr: base,
          value: entry,
          optional: hasSubmenu,
          unsaved: ['page', 'item', 'href', 'newTab'].some((k) =>
            live.changed(HEADER_FILE, `${base}/${k}`),
          ),
        };
      if (f.pointer === '/items')
        return {
          ...f,
          file: HEADER_FILE,
          ptr: `${base}/items`,
          label: path.length === 1 ? 'Dropdown: the items of' : 'Lists the items of',
          options: [['', 'None'], ...sources.map((s) => [s, editorName(s)])],
          value: entry.items ?? '',
        };
      return f;
    });
  return {
    ...MENU_ITEM,
    id: entry.id || MENU_ITEM.id,
    save: HEADER_FILE + '#' + base,
    fields,
  };
}

