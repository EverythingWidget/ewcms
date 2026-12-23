import { readFormSchema } from './schema.js';
import headerSchema from './header.form.schema.json';
import siteSettingsSchema from './site-settings.form.schema.json';
import menuItemSchema from './menu-item.form.schema.json';
import typographySchema from './typography.form.schema.json';
import colorSchema from './color.form.schema.json';
import sourcePropertiesSchema from './source-properties.form.schema.json';
import newSourceSchema from './new-source.form.schema.json';
import sectionSchema from './section.form.schema.json';
import pageSettings from './page-settings.form.schema.json';
import layoutSchema from './layout.form.schema.json';
import templateWidget from './template-widget.form.schema.json';
import redirectsSchema from './redirects.form.schema.json';
import customCodeSchema from './custom-code.form.schema.json';
import widgetSourceSchema from './widget-source.form.schema.json';
import listLeadSchema from './list-lead.form.schema.json';
import widgetMotionSchema from './widget-motion.form.schema.json';
import animEditorSchema from './anim-editor.form.schema.json';
import curtainSchema from './entrance-curtain.form.schema.json';
import pageSlugSchema from './page-slug.form.schema.json';
import pageStyleSchema from './page-style.form.schema.json';
import templateCols from './template-cols.form.schema.json';
import {
  HEADER as HEADER_FILE,
  LANG_HEADER,
  LANG_SITE,
  ROUTES,
  SITE,
  THEME,
  schemaFile,
} from '../../render/content/files.js';
import { languageLabel, languageOptions, langHint } from '../lib/languages.js';
import { DEFAULT_BANNER_TEXT, bannerLook } from '../../render/consent.js';
import { PROPERTY_TYPE_NAMES } from '../lib/source-edit.js';
import { editorName } from '../lib/editor-name.js';
import { isExternal } from '../../render/helpers.js';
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
import { backgroundFields, SHADE_RANGE, TILE_RANGE } from '../lib/section-style.js';
import { setPhoneHeight } from '../overlay/layout-ops.js';
import {
  heightOf,
  MAX_MIN_ROWS,
  phoneHeightOf,
  phoneMinRowsOf,
  rowsOf,
} from '../../render/layout/index.js';
import { PLACES } from '../../render/layout/place.js';
import { dividerOf } from '../../render/layout/divider.js';
import { containedOf } from '../../render/layout/contain.js';
import { seoFallbacks } from '../lib/seo-fallback.js';
import { anchorOf, nameProblems } from '../../render/layout/index.js';

const HEADER_FORM = readFormSchema(headerSchema);
const SECTION = readFormSchema(sectionSchema);
const PAGE = readFormSchema(pageSettings);
const LAYOUT = readFormSchema(layoutSchema);
const TEMPLATE_WIDGET = readFormSchema(templateWidget);
const REDIRECTS = readFormSchema(redirectsSchema);
const CUSTOM_CODE = readFormSchema(customCodeSchema);
const WIDGET_SOURCE = readFormSchema(widgetSourceSchema);
const LIST_LEAD = readFormSchema(listLeadSchema);
const WIDGET_MOTION = readFormSchema(widgetMotionSchema);
const ANIM_EDITOR = readFormSchema(animEditorSchema);
const CURTAIN = readFormSchema(curtainSchema);
const PAGE_SLUG = readFormSchema(pageSlugSchema);
const PAGE_STYLE = readFormSchema(pageStyleSchema);
const TEMPLATE_COLS = readFormSchema(templateCols);
const SITE_SETTINGS = readFormSchema(siteSettingsSchema);
const MENU_ITEM = readFormSchema(menuItemSchema);
const TYPOGRAPHY = readFormSchema(typographySchema);
const COLOR = readFormSchema(colorSchema);
const SOURCE_PROPERTIES = readFormSchema(sourcePropertiesSchema);
const NEW_SOURCE = readFormSchema(newSourceSchema);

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
      const mapElements = (list) =>
        (list || [])
          .filter(
            (f) =>
              f.type === 'collapsible' ||
              (f.pointer !== '/phoneToggle/icon' && f.pointer !== '/phoneToggle/style') ||
              phoneToggle.mode === 'icon',
          )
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

function sectionNameHint(live, file, at) {
  const sections = live.current(file)?.sections || [];
  const problems = nameProblems(sections);
  const anchors = sections.map((s) => anchorOf(s.name));
  if (problems[at]) return `⚠ ${problems[at]}`;
  const a = anchors[at];
  const twin = a ? anchors.findIndex((b, i) => i !== at && b === a) : -1;
  if (twin >= 0) return `⚠ #${a} is also section ${twin + 1}'s anchor`;
  return a ? `#${a}` : 'Optional: a #link to this section';
}

export function sectionFormSchema(live, { file, at, id, title, phone = false, secRows = null }) {
  const sections = live.current(file)?.sections || [];
  const section = sections[at] || {};
  const bg = backgroundFields(section);
  const divider = dividerOf(section);
  const site = siteRoleColorsOf(live.current(THEME));
  const base = `/sections/${at}`;
  const currentHeight = phone ? phoneHeightOf(section) : heightOf(section);
  const tabs = SECTION.tabs.map((t) => {
    if (t.id === 'layout') {
      const fields = t.fields
        .filter((f) => f.pointer !== '/rows/min' || currentHeight === 'custom')
        .map((f) => {
          if (f.pointer === '/name')
            return { ...f, file, ptr: base + f.pointer, hint: sectionNameHint(live, file, at) };
          if (f.pointer === '/height') {
            const pointer = phone ? '/phone/height' : '/height';
            return {
              ...f,
              pointer,
              file,
              ptr: base + pointer,
              label: phone
                ? section.phone?.height
                  ? 'Phone height'
                  : 'Phone height (desktop)'
                : f.label,
              labelId: `${id}-${phone ? 'phoneHeight' : 'height'}`,
              value: currentHeight,
              ...(phone
                ? {
                    reset: {
                      on: !!section.phone?.height,
                      run: () => setPhoneHeight(live.store, file, at, undefined),
                      title: 'Reset phone height (follow the desktop)',
                      label: 'Reset phone height',
                    },
                  }
                : {}),
            };
          }
          if (f.pointer === '/width')
            return {
              ...f,
              file,
              ptr: base + f.pointer,
              labelId: `${id}-width`,
              value: section.width === 'full' ? 'full' : 'contained',
            };
          if (f.pointer === '/rows/min') {
            const pointer = phone ? '/phone/rows/min' : '/rows/min';
            return {
              ...f,
              pointer,
              file,
              ptr: base + pointer,
              label: phone ? 'Phone rows' : f.label,
              max: MAX_MIN_ROWS,
              value:
                secRows?.id === section.id
                  ? secRows.rows
                  : phone
                    ? phoneMinRowsOf(section)
                    : (section.rows?.min ?? rowsOf(section)),
              hint: phone
                ? 'Phone only; unset: half the desktop rows'
                : 'Rows below the last widget are space (phones: their own, or half)',
            };
          }
          return { ...f, file, ptr: base + f.pointer };
        });
      return { ...t, fields };
    }
    if (t.id === 'style') {
      const fields = t.fields
        .filter((f) => {
          if (f.pointer === '/roleColorsName' || f.pointer === '/background/image') return true;
          if (!bg.showFields) return false;
          if (f.pointer === '/background/tile') return bg.showTile;
          return true;
        })
        .map((f) => {
          const ptr = base + f.pointer;
          if (f.type === 'role-colors') return { ...f, file, ptr, fallback: site };
          if (f.pointer === '/background/image')
            return {
              ...f,
              file,
              ptr,
              value: bg.image,
              hint: bg.image ? '' : "Without one, the role colors' Background shows",
            };
          if (f.pointer === '/background/size') return { ...f, file, ptr, value: bg.size };
          if (f.pointer === '/background/tile')
            return { ...f, file, ptr, value: bg.tile, ...TILE_RANGE };
          if (f.pointer === '/background/shade')
            return { ...f, file, ptr, value: bg.shade, ...SHADE_RANGE };
          if (f.pointer === '/background/place')
            return { ...f, file, ptr, value: bg.place, options: PLACES };
          return { ...f, file, ptr };
        });
      return { ...t, fields };
    }
    const fields = t.fields
      .filter((f) => {
        if (f.pointer === '/divider/shape' && f.type === 'boolean') return true;
        if (!divider) return false;
        if (f.pointer === '/divider/repeats') return divider.shape !== 'corners';
        return true;
      })
      .map((f) => {
        const ptr = base + f.pointer;
        if (f.type === 'boolean')
          return { ...f, file, ptr, edit: file + '#' + base + '/divider', value: !!divider };
        if (f.type === 'divider-shape') return { ...f, file, ptr, value: divider.shape };
        if (f.pointer === '/divider/height') return { ...f, file, ptr, value: divider.height };
        if (f.pointer === '/divider/repeats') return { ...f, file, ptr, value: divider.repeats };
        return { ...f, file, ptr };
      });
    return { ...t, fields };
  });
  return {
    ...SECTION,
    id,
    title,
    save: file + '#' + base,
    element: id,
    tabs,
  };
}

export function pageSettingsFormSchema(file, live) {
  const fallbacks = live ? seoFallbacks(live.files, file) : null;
  return {
    ...PAGE,
    save: file,
    fields: PAGE.fields.map((f) => {
      if (f.pointer === '/meta/title' && fallbacks) return { ...f, placeholder: fallbacks.title };
      if (f.pointer === '/meta/description' && fallbacks)
        return { ...f, placeholder: fallbacks.description };
      if (f.pointer === '/meta/socialImage' && fallbacks)
        return {
          ...f,
          fallbackImage: fallbacks.image.src,
          fallbackNote: fallbacks.image.text,
        };
      return f;
    }),
  };
}

export function layoutFormSchema(live) {
  if (!live) return LAYOUT;
  const contained = live.get(THEME, '/layout/containedCols');
  return {
    ...LAYOUT,
    fields: LAYOUT.fields.map((f) => {
      if (f.pointer === '/layout/containedCols')
        return { ...f, value: containedOf({ layout: { containedCols: contained } }) };
      return f;
    }),
  };
}

export function templateColsFormSchema(file, columns) {
  return {
    ...TEMPLATE_COLS,
    save: file,
    fields: TEMPLATE_COLS.fields.map((f) => ({ ...f, value: String(columns) })),
  };
}

export function templateWidgetFormSchema(file, base, widget, { join = false } = {}) {
  const fields = TEMPLATE_WIDGET.fields
    .filter((f) => f.pointer !== '/join' || join)
    .map((f) => ({
      ...f,
      file,
      ptr: base + f.pointer,
      value: f.pointer === '/role' ? widget?.role || '' : widget?.join,
    }));
  return { ...TEMPLATE_WIDGET, save: file + '#' + base, fields };
}

export function redirectsFormSchema(live, { toOf, toOptions }) {
  const list = live.get(ROUTES, '/redirects');
  const items = (Array.isArray(list) ? list : []).map((r, i) => {
    const fields = [
      {
        pointer: `/redirects/${i}/from`,
        label: 'From (a path on this site)',
        type: 'text',
        write: 'redirect-from',
        file: ROUTES,
        ptr: `/redirects/${i}/from`,
        value: r.from,
      },
      {
        pointer: `/redirects/${i}/to`,
        label: 'To',
        type: 'select',
        write: 'redirect-to',
        file: ROUTES,
        ptr: `/redirects/${i}/to`,
        value: toOf(r),
        options: toOptions(r),
      },
    ];
    if (isExternal(r.to))
      fields.push({
        pointer: `/redirects/${i}/url`,
        label: 'URL',
        type: 'text',
        write: 'redirect-from',
        file: ROUTES,
        ptr: `/redirects/${i}/to`,
        value: r.to,
      });
    fields.push({
      pointer: `/redirects/${i}/status`,
      label: 'Status',
      type: 'select',
      write: 'redirect-status',
      file: ROUTES,
      ptr: `/redirects/${i}/status`,
      value: r.status ?? 301,
      options: [
        [301, 'Moved for good (301)'],
        [302, 'Moved for now (302)'],
      ],
    });
    return fields;
  });
  return {
    ...REDIRECTS,
    save: ROUTES,
    fields: [
      {
        ...REDIRECTS.fields[0],
        file: ROUTES,
        ptr: '/redirects',
        items,
        item: { from: '/old/', to: '/' },
      },
    ],
  };
}

export function customCodeFormSchema(slot, record, title) {
  return {
    ...CUSTOM_CODE,
    title,
    fields: CUSTOM_CODE.fields.map((f) => ({
      ...f,
      value: f.pointer === '/html' ? record.html : record.needsConsent,
      label: f.pointer === '/html' ? title : f.label,
    })),
    slot,
  };
}

export function widgetSourceFormSchema({ file, base, mode, options, main, showMain, helpContent }) {
  const fields = [
    {
      ...WIDGET_SOURCE.fields[0],
      file,
      ptr: base + '/source',
      value: mode,
      options,
      helpContent,
    },
    { slot: 'rest' },
  ];
  if (showMain)
    fields.push({
      ...WIDGET_SOURCE.fields[1],
      file,
      ptr: '/main',
      value: main,
    });
  return { ...WIDGET_SOURCE, save: file + '#' + base, fields };
}

export function listLeadFormSchema(file, base, templateId, options) {
  return {
    ...LIST_LEAD,
    save: file + '#' + base,
    fields: LIST_LEAD.fields.map((f) => ({
      ...f,
      file,
      ptr: base + f.pointer,
      value: templateId,
      options,
    })),
  };
}

export function widgetMotionFormSchema(file, ptr, animation, options) {
  return {
    ...WIDGET_MOTION,
    save: file + '#' + ptr.replace(/\/motion$/, ''),
    fields: WIDGET_MOTION.fields.map((f) => ({
      ...f,
      file,
      ptr,
      value: animation ?? '',
      options,
    })),
  };
}

export function animEditorFormSchema(file, ptr, animation, options) {
  return {
    ...ANIM_EDITOR,
    save: file + '#' + ptr,
    fields: ANIM_EDITOR.fields.map((f) => ({
      ...f,
      file,
      ptr: ptr + '/animation',
      value: animation,
      options,
    })),
  };
}

export function curtainFormSchema(file, base, { total, ease }) {
  return {
    ...CURTAIN,
    save: file + '#' + base,
    fields: [
      {
        ...CURTAIN.fields[0],
        file,
        ptr: base + '/total',
        value: total,
      },
      { slot: 'timeline' },
      {
        ...CURTAIN.fields[1],
        file,
        ptr: base + '/ease',
        value: ease,
      },
    ],
  };
}

export function pageSlugFormSchema(file, { ownPage, hint }) {
  return {
    ...PAGE_SLUG,
    save: file,
    fields: PAGE_SLUG.fields.map((f) => ({ ...f, file, ptr: '/ownPage', value: ownPage, hint })),
  };
}

export function pageStyleFormSchema(file) {
  return { ...PAGE_STYLE, save: file };
}

export function colorFormSchema() {
  return COLOR;
}

export function siteSettingsFormSchema(live, { help = {} } = {}) {
  const languages = live.get(SITE, '/languages');
  const bannerOn = live.get(SITE, '/cookieBanner') === true;
  const site = live.current?.(SITE) || live.get(SITE, '') || {};
  const bannerStyle = bannerLook(site, 'cookieBannerStyle');
  const email = live.get(SITE, '/email') || 'not set';
  const cookieOff = (f) =>
    f.pointer === '/cookieBannerText' ||
    f.pointer === '/cookieBannerPlace' ||
    f.pointer === '/cookieBannerSide' ||
    f.slot === 'cookieStyle';
  const mapField = (f) => {
    if (f.type === 'hint' && String(f.text || '').startsWith('Email link:'))
      return {
        ...f,
        text: `Email link: the visitor’s mail app, to the site email (${email}).`,
      };
    if (f.slot || f.type === 'heading' || f.type === 'hint' || f.type === 'collapsible') return f;
    const file = f.file === 'lang/site.json' ? LANG_SITE : f.file || SITE;
    const next = { ...f, file, ptr: f.pointer };
    if (f.pointer === '/name') return { ...next, helpContent: help.name };
    if (f.pointer === '/title')
      return {
        ...next,
        helpContent: help.title,
        placeholder: live.get(LANG_SITE, '/name') || undefined,
      };
    if (f.pointer === '/lang')
      return {
        ...next,
        label: languageLabel(languages),
        options: languageOptions(live.get(SITE, '/lang'), languages),
        value: live.get(SITE, '/lang') || 'en',
        hint: langHint(live.get(SITE, '/lang') || 'en', languages),
      };
    if (f.pointer === '/robots') return { ...next, value: live.get(SITE, '/robots') || 'index' };
    if (f.pointer === '/forms/target')
      return { ...next, value: live.get(SITE, '/forms/target') || 'function' };
    if (f.pointer === '/cookieBanner') return { ...next, value: bannerOn };
    if (f.pointer === '/cookieBannerText')
      return {
        ...next,
        placeholder: DEFAULT_BANNER_TEXT,
        disabled: !bannerOn,
        view: bannerOn ? 'edit' : 'dim',
        value: live.get(LANG_SITE, '/cookieBannerText') || '',
      };
    if (f.pointer === '/cookieBannerPlace' || f.pointer === '/cookieBannerSide')
      return {
        ...next,
        value: bannerLook(site, f.pointer.slice(1)),
        disabled: !bannerOn,
        view: bannerOn ? 'edit' : 'dim',
      };
    if (cookieOff(f)) return { ...next, disabled: !bannerOn };
    return next;
  };
  return {
    ...SITE_SETTINGS,
    tabs: SITE_SETTINGS.tabs.map((t) => ({
      ...t,
      fields: t.fields
        .filter((f) => f.pointer !== '/cookieBannerSide' || bannerStyle === 'pill')
        .map(mapField),
    })),
  };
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
      if (f.slot) return f;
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

export function typographyFormSchema(live, look) {
  const typeValue = (pointer) => live.get(THEME, pointer);
  return {
    ...TYPOGRAPHY,
    fields: TYPOGRAPHY.fields.map((f) => {
      if (f.slot || f.type === 'heading' || f.type === 'hint') return f;
      const next = { ...f, file: THEME, ptr: f.pointer };
      const parts = f.pointer.replace(/^\/typography\//, '').split('/');
      if (parts[0] === 'fonts') {
        const role = parts[1];
        return {
          ...next,
          options: look.fontOptions,
          placeholder: look.rolePlaceholder(role),
          disabled: !look.fontOptions.length,
          reset: look.roleReset(role),
          value: typeValue(f.pointer),
        };
      }
      const [group, key] = parts;
      const fallback = look.fallback(group, key);
      if (key === 'font')
        return {
          ...next,
          options: look.fontOptions,
          placeholder: look.fontPlaceholder(group),
          disabled: !look.fontOptions.length,
          reset: {
            on: !!typeValue(f.pointer),
            label: group === 'buttons' ? 'Use the theme’s' : 'Use the default font for this style',
            title: group === 'buttons' ? 'Use the theme’s' : look.fontPlaceholder(group),
            run: () => look.clear(group, 'font'),
          },
          value: typeValue(f.pointer),
        };
      return {
        ...next,
        placeholder:
          f.type === 'number'
            ? String(fallback ?? '')
            : key === 'case'
              ? fallback ||
                (group === 'nav' || group === 'buttons' || group === 'label' ? 'Uppercase' : 'None')
              : f.placeholder,
        value: f.type === 'seg' ? (typeValue(f.pointer) ?? fallback) : typeValue(f.pointer),
        reset: look.typeReset(group, key, fallback),
      };
    }),
  };
}

const typeOptions = (current) =>
  Object.entries({
    ...PROPERTY_TYPE_NAMES,
    ...(current && !PROPERTY_TYPE_NAMES[current] ? { [current]: current } : {}),
  });

export function sourcePropertiesFormSchema(sid, index, prop) {
  const file = schemaFile(sid);
  return {
    ...SOURCE_PROPERTIES,
    save: file + '#/properties/' + index,
    fields: SOURCE_PROPERTIES.fields.map((f) => {
      if (f.type === 'hint') return { ...f, text: `Key ${prop.key} · fixed, templates use it` };
      if (f.pointer === '/type') return { ...f, options: typeOptions(prop.type), value: prop.type };
      if (f.pointer === '/label') return { ...f, value: prop.label || '' };
      return f;
    }),
  };
}

export function newSourceFormSchema() {
  return { ...NEW_SOURCE, save: 'new-source.json' };
}

export { HEADER_FORM, SECTION as SECTION_FORM };
