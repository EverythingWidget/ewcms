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
import curtainStepsSchema from './entrance-curtain-steps.form.schema.json';
import entranceFadeSchema from './entrance-fade.form.schema.json';
import entrancePageCurtainSchema from './entrance-page-curtain.form.schema.json';
import motionDefaultsSchema from './motion-defaults.form.schema.json';
import motionSchema from './motion.form.schema.json';
import scrollBackdropSchema from './scroll-backdrop.form.schema.json';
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
  sourceFile,
  sourceIds as sourceIdsOf,
  templateIdOf,
} from '../../render/content/files.js';
import { schemaOf } from '../../render/content/schemas.js';
import { sampleSource } from '../../widgets/list/template-preview.js';
import { templateFields, widgetType } from '../../widgets/index.js';
import { innerChoice, innerTemplates } from '../../widgets/list/nested.js';
import { templatePickerGroups } from '../../widgets/list/presets.js';
import {
  ITEMS_FROM,
  TEMPLATE_MISSING,
  templateProperties,
} from '../lib/item-template.js';
import { ITEM_LINK, itemSubPages } from '../../widgets/list/item-link.js';
import { itemSection } from '../../widgets/list/item-grid.js';
import { sourceOf, widgetFromOf } from '../../render/layout/source.js';
import { showOnlyFields, showOnlyItems, showOnlyValues } from '../../widgets/list/show-only.js';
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
import {
  BACKDROP_DEFAULTS,
  DIRECTIONS,
  EFFECTS,
  SHADE_MAX,
  THROUGH,
} from '../../render/backdrop.js';
import { isObject } from '../../render/is.js';
import { curtainMode } from '../../render/content/transitions.js';
import { CURTAIN_ROWS } from '../svelte/animations/entrance-curtain.js';
import {
  GROUPS,
  PROPS,
  TIMING,
  dig,
  inherited,
  isTiming,
  keepFor,
  missingProps,
  propFields,
} from '../svelte/animations/motion.js';
import { compile } from '../lib/pointer.js';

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
const CURTAIN_STEPS = readFormSchema(curtainStepsSchema);
const ENTRANCE_FADE = readFormSchema(entranceFadeSchema);
const ENTRANCE_PAGE_CURTAIN = readFormSchema(entrancePageCurtainSchema);
const MOTION_DEFAULTS = readFormSchema(motionDefaultsSchema);
const MOTION = readFormSchema(motionSchema);
const SCROLL_BACKDROP = readFormSchema(scrollBackdropSchema);
const MOTION_BY_PTR = Object.fromEntries(MOTION.fields.map((f) => [f.pointer, f]));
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

const atPath = (obj, path) => path.split('/').reduce((o, k) => o?.[k], obj);

function templateOptionsOf(name, empty, ctx) {
  const blank = empty != null ? [['', empty]] : [];
  if (Array.isArray(name)) return [...blank, ...name];
  if (name === 'itemsFrom') return ITEMS_FROM;
  if (name === 'listProps')
    return ctx.listProps.length ? ctx.listProps : [['', 'No list property in the sample']];
  if (name === 'sources') return ctx.sourceIds.map((n) => [n, schemaOf(ctx.live.content, n)?.label || n]);
  if (name === 'innerTemplates') return ctx.innerOptions;
  if (name === 'detailsTemplates') return [...blank, ...ctx.detailsOptions];
  if (name === 'propertiesOrSummary')
    return [['', 'What the summary shows'], ...ctx.properties.map((x) => [x.value, x.label])];
  return blank;
}

function templateFieldValue(f, w) {
  if (f.itemLinkChoice && w.itemLink === true) return [{ property: ITEM_LINK }];
  if (typeof f.value === 'function') return f.value(w);
  return atPath(w, f.key);
}

export function templateWidgetFormSchema(file, base, widget, extra = {}) {
  const { join = false, live = null } = extra;
  const w = widget || {};
  const fields = [];
  for (const f of TEMPLATE_WIDGET.fields) {
    if (f.pointer === '/join' && !join) continue;
    if (f.pointer === '/config/missing' && !(live && widgetType(w.type)?.inTemplate?.missing)) continue;
    if (f.pointer === '/sub') continue;
    if (f.pointer === '/role') {
      fields.push({ ...f, file, ptr: base + f.pointer, value: w.role || '' });
      continue;
    }
    if (f.pointer === '/join') {
      fields.push({ ...f, file, ptr: base + f.pointer, value: w.join });
      continue;
    }
    if (f.pointer === '/config/missing') {
      fields.push({
        ...f,
        file,
        ptr: base + f.pointer,
        value: w.config?.missing || '',
        options: TEMPLATE_MISSING,
      });
      continue;
    }
  }
  if (live) fields.push(...templateWidgetFields(file, base, w, live));
  return { ...TEMPLATE_WIDGET, save: file + '#' + base, fields };
}

function templateSubField(file, base, w, live) {
  const sub = TEMPLATE_WIDGET.fields.find((x) => x.pointer === '/sub');
  const from = sampleSource(live.content, live.current(file));
  const subPages = itemSubPages(live.content, from);
  const options = [['', 'None (item page)'], ...subPages.map((p) => [p.pid, p.title])];
  if (w.sub && !subPages.some((p) => p.pid === w.sub)) options.push([w.sub, `Missing page (${w.sub})`]);
  return {
    ...sub,
    file,
    ptr: base + sub.pointer,
    value: w.sub || '',
    options,
    hint:
      w.sub && !subPages.some((p) => p.pid === w.sub)
        ? 'This sub-page was deleted or is not under this source’s item page'
        : subPages.length
          ? 'Opens a fixed page under each item’s page'
          : 'Add a sub-page under this source’s [param] page to link to it',
  };
}

function templateWidgetFields(file, base, w, live) {
  const tpl = live.current(file) || {};
  const id = templateIdOf(file) || '';
  const from = sampleSource(live.content, tpl);
  const schema = from ? schemaOf(live.content, from) : null;
  const own = (schema?.properties || []).map((p) => p.key);
  const widgets = Array.isArray(itemSection(tpl)?.widgets) ? itemSection(tpl).widgets : [];
  const used = templateProperties(widgets);
  const EXTRA = [
    { value: 'number', label: 'Number (01, 02 …)' },
    { value: 'back', label: 'Back (the page around it)' },
  ];
  const properties = [
    ...[...new Set([...own, ...used])]
      .filter((k) => !EXTRA.some((x) => x.value === k) || own.includes(k))
      .map((k) => ({ value: k, label: k })),
    ...EXTRA.filter((x) => !own.includes(x.value)),
  ];
  const names = new Set(properties.map((x) => x.value));
  const templates = live.content?.templates || {};
  const outer = Object.entries(templates).find(([, t]) => innerTemplates(t).includes(id))?.[0] || '';
  const parentFrom = outer ? sampleSource(live.content, templates[outer]) : '';
  const parentKeys = parentFrom
    ? (schemaOf(live.content, parentFrom)?.properties || []).map((p) => p.key)
    : [];
  const allProperties = [
    ...properties,
    ...parentKeys.map((k) => ({ value: `parent:${k}`, label: `parent: ${k}` })),
  ];
  const listProps = (schema?.properties || [])
    .filter((p) => p.type === 'images' || (from && Array.isArray(live.content.sources[from]?.[0]?.[p.key])))
    .map((p) => [p.key, p.label || p.key]);
  const sourceIds = sourceIdsOf(live.store.current);
  const propsOf = (src) =>
    (schemaOf(live.content, src)?.properties || []).map((p) => [p.key, p.label || p.key]);
  const innerOptions = templatePickerGroups(
    Object.entries(templates)
      .filter(([t]) => t !== id && innerChoice(templates, id, t) !== 'loop')
      .map(([t, tp]) => {
        const choice = innerChoice(templates, id, t);
        const o = { value: t, label: tp.name || t };
        if (choice === 'deep') return { ...o, disabled: true, hint: 'It holds a list: a third level' };
        if (choice === 'opens') return { ...o, disabled: true, hint: 'Its items open: not inside a List' };
        return o;
      }),
  );
  const detailsOptions = Object.entries(templates)
    .filter(([t]) => t !== id)
    .map(([t, tp]) =>
      itemSection(tp)?.widgets?.some?.((x) => widgetType(x?.type)?.templateOnly)
        ? [t, tp.name || t, { disabled: true, hint: 'It has Summary and details of its own' }]
        : [t, tp.name || t],
    );
  const ctx = { live, listProps, sourceIds, innerOptions, detailsOptions, properties };
  const linkProperties = [{ value: ITEM_LINK, label: 'Item’s link', choice: true }, ...allProperties];
  const out = [];
  for (const f of templateFields(widgetType(w.type))) {
    if (f.type === 'match') {
      const src = w.source || {};
      const mode = src.mode === 'item' ? 'all' : src.mode;
      const disabled = mode !== 'match';
      out.push({
        pointer: '/source/where',
        type: 'match',
        between: f.between,
        align: 'end',
        disabled,
        file,
        left: {
          pointer: '/source/where/rules/0/property',
          label: f.theirs,
          type: 'select',
          value: src.where?.rules?.[0]?.property || '',
          options: propsOf(src.from),
          disabled,
          write: 'template-match',
          matchKey: 'property',
          file,
        },
        right: {
          pointer: '/source/where/rules/0/parent',
          label: f.ours,
          type: 'select',
          value: src.where?.rules?.[0]?.parent || '',
          options: propsOf(from),
          disabled,
          write: 'template-match',
          matchKey: 'parent',
          file,
        },
      });
      continue;
    }
    const pointer = '/' + f.key;
    const disabled = typeof f.disabled === 'function' ? f.disabled(w) : !!f.disabled;
    const hint = typeof f.help === 'function' ? f.help(w) : f.help;
    const field = {
      pointer,
      label: f.label,
      type: f.type || 'text',
      file,
      value: templateFieldValue(f, w),
      options: templateOptionsOf(f.options, f.empty, ctx),
      disabled,
      hint,
      structure: !!f.structure,
      writeValue: f.write,
      write: f.itemLinkChoice ? 'template-item-link' : f.replace === 'source' ? 'template-inner-source' : 'template-value',
    };
    if (f.properties) {
      field.properties = f.itemLinkChoice ? linkProperties : allProperties;
      field.names = names;
      field.formats = true;
      field.itemLabel = from || '';
    }
    if (f.editTemplate) field.nest = 'templateActions';
    out.push(field);
    if (f.itemLinkChoice && w.itemLink === true) out.push(templateSubField(file, base, w, live));
  }
  return out;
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

export function widgetSourceFormSchema({
  file,
  base,
  mode,
  options,
  main,
  showMain,
  helpContent,
  hint,
}) {
  const fields = [];
  for (const f of WIDGET_SOURCE.fields) {
    if (f.slot === 'rest') {
      fields.push({ slot: 'rest' });
      continue;
    }
    if (f.pointer === '/source') {
      fields.push({
        ...f,
        file,
        ptr: base + '/source',
        value: mode,
        options,
        helpContent,
      });
      continue;
    }
    if (f.pointer === '/main') {
      if (showMain) fields.push({ ...f, file, ptr: '/main', value: main });
      continue;
    }
    if (f.type === 'hint') {
      if (showMain && hint?.text)
        fields.push({
          type: 'hint',
          text: hint.text,
          class: ['widget-source__hint', hint.warn && 'is-warn'],
          hintMargin: 'calc(-1 * var(--space-2)) 0 0',
        });
    }
  }
  return { ...WIDGET_SOURCE, save: file + '#' + base, fields };
}

export function listLeadFormSchema(file, base, templateId, options, live = null) {
  const fields = [];
  for (const f of LIST_LEAD.fields) {
    if (f.slot) {
      fields.push({ slot: f.slot });
      continue;
    }
    if (f.pointer === '/config/template') {
      fields.push({
        ...f,
        file,
        ptr: base + f.pointer,
        value: templateId,
        options,
      });
      continue;
    }
    if (f.pointer === '/config/showOnly') {
      fields.push(listShowOnlyField(file, base, f, live));
    }
  }
  return { ...LIST_LEAD, save: file + '#' + base, fields };
}

function listShowOnlyField(file, base, f, live) {
  const source = live ? live.get(file, `${base}/source`) : null;
  const listSource = sourceOf({ source }) ? source : null;
  const listFrom = live ? widgetFromOf(live.content, file, { source: listSource }) : '';
  const schema = listFrom && live ? live.schema(sourceFile(listFrom)) : null;
  const items = listFrom && live ? live.get(sourceFile(listFrom), '/items') : [];
  const list = Array.isArray(items) ? items : [];
  const showOnly = live ? live.get(file, `${base}/config/showOnly`) : null;
  const property = typeof showOnly?.property === 'string' ? showOnly.property : '';
  const value = showOnly?.value ?? '';
  const soFields = showOnlyFields(schema, list);
  const soValues = property ? showOnlyValues(schema, list, property) : [];
  const count = (p, v) => showOnlyItems(list, { property: p, value: v }).length;
  return {
    ...f,
    file,
    left: {
      pointer: '/config/showOnly/property',
      label: 'Show only: property',
      hideLabel: true,
      type: 'select',
      value: property,
      options: [{ value: '', label: 'All items' }, ...soFields.map((x) => ({ value: x.key, label: x.label }))],
      write: 'list-show-only-property',
      file,
    },
    right: {
      pointer: '/config/showOnly/value',
      label: 'Show only: value',
      hideLabel: true,
      type: 'select',
      value: String(value),
      placeholder: property ? 'Pick a value' : '—',
      disabled: !property,
      options: soValues.map((v) => ({ value: v, label: v, hint: `${count(property, v)}` })),
      write: 'list-show-only-value',
      file,
    },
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

export function curtainStepsFormSchema(file, base, edit, { individual, shared }) {
  return {
    ...CURTAIN_STEPS,
    save: file + '#' + base,
    fields: CURTAIN_STEPS.fields.map((f) => {
      const rel = f.pointer;
      const pair = CURTAIN_ROWS.find((r) => r.pair && rel === r.pair + '/ease');
      return {
        ...f,
        file,
        ptr: base + rel,
        value:
          f.type === 'ease'
            ? individual
              ? edit.get(base + rel) || shared
              : shared
            : edit.shown(rel),
        ...(pair && !individual
          ? { hint: 'Not in effect: shared ease is active. Pick an ease to switch to per-step.' }
          : {}),
      };
    }),
  };
}

export function entranceFadeFormSchema() {
  return ENTRANCE_FADE;
}

export function motionDefaultsFormSchema({ gsap } = {}) {
  if (gsap) return MOTION_DEFAULTS;
  return {
    ...MOTION_DEFAULTS,
    fields: MOTION_DEFAULTS.fields.map((f) =>
      f.pointer === '/defaults/ease' ? { ...f, type: 'text', placeholder: 'power1.out' } : f,
    ),
  };
}

const backdropValue = (b, key, list) => (list.includes(b[key]) ? b[key] : BACKDROP_DEFAULTS[key]);

export function scrollBackdropFormSchema(live, file) {
  const raw = live.get(file, '/backdrop');
  const b = isObject(raw) ? raw : {};
  const images = Array.isArray(b.images) ? b.images : [];
  const has = images.some(Boolean);
  const effect = backdropValue(b, 'effect', EFFECTS);
  const items = images.map((_, i) => [
    {
      pointer: '/',
      label: `Image ${i + 1}`,
      type: 'image',
      write: 'backdrop-image',
      file,
      ptr: `/backdrop/images/${i}`,
    },
  ]);
  const fields = SCROLL_BACKDROP.fields
    .filter((f) => {
      if (f.type === 'hint' && String(f.text || '').startsWith('Images behind')) return !has;
      if (f.pointer === '/backdrop/images') return true;
      if (!has) return false;
      if (f.pointer === '/backdrop/through' || f.pointer === '/backdrop/parallax' || f.pointer === '/backdrop/scrub')
        return effect === 'fade';
      if (f.pointer === '/backdrop/direction') return effect !== 'fade';
      if (f.type === 'hint') return effect !== 'fade';
      return true;
    })
    .map((f) => {
      if (f.slot || f.type === 'heading' || f.type === 'hint') return f;
      if (f.pointer === '/backdrop/images')
        return {
          ...f,
          file,
          ptr: '/backdrop/images',
          items,
          item: '',
          image: '',
        };
      const key = f.pointer.slice('/backdrop/'.length);
      if (key === 'shade')
        return {
          ...f,
          file,
          ptr: f.pointer,
          max: Math.round(SHADE_MAX * 100),
          value: Math.round((typeof b.shade === 'number' ? b.shade : BACKDROP_DEFAULTS.shade) * 100),
        };
      if (key === 'effect') return { ...f, file, ptr: f.pointer, value: effect };
      if (key === 'through')
        return { ...f, file, ptr: f.pointer, value: backdropValue(b, 'through', THROUGH) };
      if (key === 'direction')
        return { ...f, file, ptr: f.pointer, value: backdropValue(b, 'direction', DIRECTIONS) };
      if (key === 'parallax' || key === 'scrub')
        return { ...f, file, ptr: f.pointer, value: b[key] === true };
      return { ...f, file, ptr: f.pointer };
    });
  return { ...SCROLL_BACKDROP, save: file, fields };
}

export function entrancePageCurtainFormSchema(live, route, page, text) {
  const stored = text ? live.get(text.file, text.ptr) : undefined;
  const mode = page ? curtainMode(live.get(page.file, page.ptr)) : 'global';
  const title = String(route?.title || '')
    .split('|')[0]
    .trim();
  const fields = ENTRANCE_PAGE_CURTAIN.fields
    .filter((f) => {
      if (f.pointer === '/curtain') return stored !== '';
      return true;
    })
    .map((f) => {
      if (f.type === 'hint')
        return {
          ...f,
          text:
            mode === 'off'
              ? 'No curtain when you navigate here: a page fade.'
              : 'The site’s curtain; its timing is one setting for every page.',
        };
      if (f.pointer === '/transition')
        return {
          ...f,
          file: page.file,
          ptr: page.ptr,
          label: route?.template ? 'On every item page' : 'On this page',
          value: mode,
        };
      if (f.pointer === '/curtain')
        return {
          ...f,
          file: text.file,
          ptr: text.ptr,
          edit: route.curtainEdit,
          label: route?.template ? 'Curtain text (this item)' : 'Curtain text',
          placeholder: title,
          value: stored,
        };
      return f;
    });
  return {
    ...ENTRANCE_PAGE_CURTAIN,
    save: page ? page.file + '#' + page.ptr : '',
    fields,
  };
}

const pathPtr = (path) => compile(path);

function motionTemplate(path) {
  const key = '/' + path.at(-1);
  if (path[0] === 'from' || path[0] === 'to') return null;
  return MOTION_BY_PTR[key] || MOTION_BY_PTR['/' + path.join('/')];
}

function motionFieldFromDef(def, ctx) {
  const { file, ptr, live, m, scope, library, widget } = ctx;
  const paths = def.paths || [def.path];
  const tmpl = motionTemplate(def.path || paths[0]) || {};
  const type =
    def.kind === 'ease'
      ? 'ease'
      : def.kind === 'segment'
        ? 'seg'
        : def.kind === 'text'
          ? 'text'
          : 'number';
  const own = paths.some((p) => dig(m.layers[scope], p) !== undefined);
  const value = library
    ? def.kind === 'pair'
      ? undefined
      : dig(m.spec, def.path)
    : widget
      ? (dig(m.layers.widget, def.path) ?? inherited(m, 'widget', def.path)[0])
      : own
        ? (dig(m.layers[scope], def.path) ?? inherited(m, scope, def.path)[0])
        : inherited(m, scope, def.path)[0];
  const field = {
    ...tmpl,
    pointer: pathPtr(def.path),
    label: def.label,
    type: def.kind === 'segment' ? 'seg' : type,
    file,
    ptr: ptr + pathPtr(def.path),
    write: 'motion',
    keep: keepFor(scope),
    value: value ?? (def.kind === 'ease' ? 'none' : def.kind === 'segment' ? def.options[0][0] : value),
    ...(def.min !== undefined ? { min: def.min } : {}),
    ...(def.max !== undefined ? { max: def.max } : {}),
    ...(def.step !== undefined ? { step: def.step } : {}),
    ...(def.unit ? { unit: def.unit } : {}),
    ...(def.suggestions ? { suggestions: def.suggestions } : {}),
    ...(def.options ? { options: def.options } : {}),
    ...(def.hint ? { hint: def.hint } : {}),
  };
  const resetPaths = (source = 'motion') =>
    live.store.batch(
      () =>
        paths.forEach((p) =>
          live.store.remove(file, ptr + pathPtr(p), { keep: keepFor(scope), source }),
        ),
      { source },
    );
  if (!library && !widget && isTiming(def)) {
    field.view = own ? 'edit' : 'inherit';
    field.inherit = {
      custom: own,
      set: (on) => {
        if (!on) return resetPaths();
        live.store.batch(
          () =>
            paths.forEach((p) => {
              if (dig(m.layers[scope], p) !== undefined) return;
              const blank = def.kind === 'segment' ? def.options[0][0] : def.kind === 'text' ? '' : 0;
              live.store.set(file, ptr + pathPtr(p), inherited(m, scope, p)[0] ?? blank, {
                keep: keepFor(scope),
              });
            }),
          { source: 'motion' },
        );
      },
    };
  } else if (!library && !widget && !isTiming(def)) {
    field.view = 'read';
  } else if (widget && isTiming(def)) {
    field.view = own ? 'edit' : 'dim';
    field.reset = {
      on: own,
      title: 'Use the animation’s value',
      label: `${def.label}: use the animation’s value`,
      run: () => resetPaths(),
    };
  }
  if (library && (def.path?.[0] === 'from' || def.path?.[0] === 'to'))
    field.drop = () =>
      live.store.batch(
        () =>
          ['from', 'to'].forEach((w) => {
            if (dig(m.layers[scope], [w, def.path[1]]) !== undefined)
              live.store.remove(file, ptr + pathPtr([w, def.path[1]]), {
                keep: keepFor(scope),
                source: 'motion',
              });
          }),
        { source: 'motion-structure' },
      );
  return field;
}

export function addMotionProp(live, { file, ptr, m, scope, which, prop }) {
  const other = which === 'from' ? 'to' : 'from';
  const { init, neutral } = PROPS[prop];
  live.store.batch(
    () => {
      live.store.set(file, ptr + pathPtr([which, prop]), which === 'from' ? init : neutral, {
        keep: keepFor(scope),
        source: 'motion',
      });
      if (dig(m.spec, [other, prop]) === undefined)
        live.store.set(file, ptr + pathPtr([other, prop]), which === 'from' ? neutral : init, {
          keep: keepFor(scope),
          source: 'motion',
        });
    },
    { source: 'motion-structure' },
  );
}

export function motionGroupsFormSchema(live, { file, ptr, m, scope, widget = false, several = true, timingOpen = true }) {
  const library = scope === 'animation';
  const groups = (GROUPS[m.type] || [TIMING])
    .map((g) => {
      if (g === 'from' || g === 'to')
        return m.spec[g]
          ? [g === 'from' ? 'From (start state)' : 'To (end state)', propFields(g, m.spec[g]), g]
          : library
            ? [g === 'from' ? 'From (start state)' : 'To (end state)', [], g]
            : null;
      const [title, defs] = g;
      return [title, defs.filter((d) => !d.when || d.when(m.spec)), null];
    })
    .filter((g) => g && (g[1].length || (g[2] && library)));
  const fields = [];
  for (const [title, defs, props] of groups) {
    const nested = [];
    for (const def of defs) {
      if (def.kind === 'pair') {
        nested.push(
          motionFieldFromDef(
            { ...def, kind: 'number', path: def.paths[0], label: 'Duration (s)' },
            { file, ptr, live, m, scope, library, widget },
          ),
        );
        nested.push(
          motionFieldFromDef(
            { kind: 'ease', path: def.paths[1], label: 'Ease' },
            { file, ptr, live, m, scope, library, widget },
          ),
        );
        continue;
      }
      if (widget) {
        if (def.when && !def.when(m.spec)) continue;
        const own = (def.paths || [def.path]).some((p) => dig(m.layers.widget, p) !== undefined);
        if (def.path?.[0] === 'stagger' && !several && !own) continue;
        if (!timingOpen && !own) continue;
        if (!isTiming(def)) continue;
      }
      nested.push(motionFieldFromDef(def, { file, ptr, live, m, scope, library, widget }));
    }
    if (props && library) nested.push({ slot: props + 'Add' });
    if (widget) fields.push(...nested);
    else
      fields.push({
        type: 'collapsible',
        label: title,
        key: scope + ':' + title,
        open: true,
        fields: nested,
      });
  }
  return {
    ...MOTION,
    id: widget ? 'widget-motion-timing' : 'motion-groups',
    title: widget ? 'Timing' : 'Motion',
    save: file + '#' + ptr,
    fields,
  };
}

export function motionAddOptions(m, which) {
  return missingProps(m.spec[which] || {}).map((k) => [k, PROPS[k].label]);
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
