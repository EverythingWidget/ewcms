import { parse } from '../../lib/pointer.js';
import { sourceIdOf, sourceIds } from '../../../render/content/files.js';
import { editorName, editorWhere } from '../../lib/editor-name.js';
import { pointer } from '../../../render/helpers.js';
import { labelOf } from '../../../render/content/schemas.js';
import { widgetType } from '../../../widgets/index.js';
import { propertyTypeOf } from '../../../render/layout/bindings.js';
import { targetFile } from '../../overlay/layout-sync.js';
import { TEXT_TYPES } from '../../../render/content/property-types.js';

export const SITE_SETTINGS = [
  ['name', 'Site name', 'text'],
  ['jobTitle', 'Job title (for search engines)', 'text'],
  ['country', 'Country code (for search engines, e.g. NL)', 'text'],
];

export const SEO_SETTINGS = [
  ['title', 'Home page title (in full)', 'text'],
  ['titleTemplate', 'Title of other pages: {page} is the page, {site} the site name', 'text'],
  ['description', 'Description (pages without their own)', 'multiline'],
  ['socialImage', 'Social image (pages without their own)', 'image'],
  ['url', 'Site URL (canonical links, og:url, sitemap.xml)', 'text'],
];

export const isSource = (file) => sourceIdOf(file) !== null;

const isItemPtr = (file, parts) => isSource(file) && parts[0] === 'items' && /^\d+$/.test(parts[1]);

export function labelFor(store, { file, ptr }) {
  return editorWhere(file, ptr, store.current);
}

function fieldLabel(f) {
  const parts = parse(f.ptr);
  if (f.type === 'image' && parts.at(-1) === 'src' && /^\d+$/.test(parts.at(-2)))
    return `Image ${Number(parts.at(-2)) + 1}`;
  if (f.type === 'image' && parts.at(-2) === 'images' && /^\d+$/.test(parts.at(-1)))
    return `Image ${Number(parts.at(-1)) + 1}`;
  if (parts.at(-3) === 'columns') return `${labelOf(parts.at(-2))} column title`;
  return labelOf(parts.at(-1));
}

const described = (f) => ({ ...f, label: fieldLabel(f) });

function sectionsOf(store, file) {
  const list = store.current[file]?.sections;
  return Array.isArray(list) ? list : [];
}

export function nameOf(s) {
  const text = [s?.label, s?.title, s?.eyebrow, s?.caption].find(
    (v) => typeof v === 'string' && v.trim(),
  );
  const line = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length > 40 ? `${line.slice(0, 39)}…` : line;
}

export function registryFields(file, base, s, t) {
  const field = (path, type, label, whole = false, sub = false) => {
    const ptr = pointer([...base, ...path]);
    const def = type && typeof type === 'object' ? type : { type };
    return {
      edit: `${file}#${ptr}`,
      file,
      ptr,
      type: def.type || 'text',
      label: def.label || label,
      half: def.width === 'half',
      ...(def.options ? { options: def.options } : {}),
      ...(def.unset ? { unset: def.unset } : {}),
      propertyType: whole
        ? propertyTypeOf(def)
        : sub && TEXT_TYPES.includes(def.type || 'text')
          ? def.type || 'text'
          : null,
      textual: TEXT_TYPES.includes(def.type || 'text'),
    };
  };
  return (t.settings || []).map((f) => {
    if (!f.list) {
      const row = field([f.key], f, f.label, true);
      if (typeof f.errorHint === 'function') row.errorHint = f.errorHint;
      if (typeof f.debounce === 'number') row.debounce = f.debounce;
      return row;
    }
    const items = Array.isArray(s[f.key]) ? s[f.key] : [];
    const subs = typeof f.list === 'string' ? null : Object.entries(f.list);
    const ptr = pointer([...base, f.key]);
    return {
      list: true,
      edit: `${file}#${ptr}`,
      file,
      ptr,
      label: f.label,
      item: f.item ?? (subs ? Object.fromEntries(subs.map(([k]) => [k, ''])) : ''),
      image: subs
        ? (subs.find(([, type]) => (type?.type ?? type) === 'image')?.[0] ?? null)
        : f.list === 'image'
          ? ''
          : null,
      items: items.map((_, j) =>
        subs
          ? subs.map(([sub, type]) =>
              field([f.key, j, sub], type, sub === 'src' ? 'Image' : labelOf(sub), false, true),
            )
          : [field([f.key, j], f.list, `${f.label} ${j + 1}`)],
      ),
    };
  });
}

export const contentSettings = (config) =>
  (Array.isArray(config) ? config : []).filter(
    (c) =>
      c.tab !== 'layout' &&
      c.tab !== 'gap' &&
      c.key !== 'custom' &&
      c.key !== 'items' &&
      !c.lead &&
      !c.list &&
      (c.type === 'source' || c.type === 'link' || c.options || c.type === 'boolean'),
  );

export function runsOf(fields) {
  const out = [];
  for (const f of fields) {
    if (f.list) out.push({ list: f });
    else if (out.at(-1)?.fields) out.at(-1).fields.push(f);
    else out.push({ fields: [f] });
  }
  return out;
}

export const allFields = (g) => g.fields.flatMap((f) => (f.list ? f.items.flat() : [f]));

function widgetGroup(store, file, at, j) {
  const section = sectionsOf(store, file)[at];
  const s = section.widgets[j];
  const t = widgetType(s?.type);
  const sources = sourceIds(store.current);
  const base = pointer(['sections', section.id, 'widgets', s.id]);
  return {
    id: s.id,
    type: s?.type,
    widget: { at, j, section: section.id },
    file,
    icon: t?.icon || 'question',
    title: t?.label || `Unknown type "${s?.type}"`,
    name: nameOf(s) || (typeof s?.role === 'string' && s.role.trim()) || '',
    toggle: { file, ptr: `${base}/config/enabled` },
    config: (t?.config || []).map((c) => ({
      ...c,
      ptr: `${base}/config/${c.key}`,
      options:
        c.type === 'source'
          ? [
              ...(c.empty ? [['', c.empty]] : []),
              ...[...new Set([s.config?.[c.key], ...sources])]
                .filter(Boolean)
                .map((id) => [id, `${editorName(id)}${sources.includes(id) ? '' : ' (missing)'}`]),
            ]
          : c.options,
    })),
    fields: t ? registryFields(file, ['sections', section.id, 'widgets', s.id], s, t) : [],
  };
}

export function groupFor(store, { file, ptr }) {
  return isItemPtr(file, parse(ptr))
    ? { id: `source:${sourceIdOf(file)}`, title: editorName(sourceIdOf(file)) }
    : null;
}

function fieldsOf(bridge, file) {
  if (!file) return [];
  return bridge
    .editFields()
    .map(({ edit, file, ptr, type }) => ({ edit, file, ptr, type }))
    .filter((f) => f.file === file && !f.ptr.endsWith('/enabled'));
}

export function contentGroups(store, bridge, target) {
  const file = targetFile(target, bridge.doc);
  const groups = new Map();
  const add = (group) => {
    if (!groups.has(group.id)) groups.set(group.id, { fields: [], ...group });
    return groups.get(group.id);
  };

  const place = {};
  sectionsOf(store, file).forEach((s, i) =>
    (Array.isArray(s?.widgets) ? s.widgets : []).forEach((widget, j) => {
      place[`${s?.id}/${widget?.id}`] = add(widgetGroup(store, file, i, j));
    }),
  );

  for (const f of fieldsOf(bridge, file)) {
    const parts = parse(f.ptr);
    const g =
      parts[0] === 'sections' && parts[2] === 'widgets' ? place[`${parts[1]}/${parts[3]}`] : null;
    if (g && !allFields(g).some((x) => x.edit === f.edit)) g.fields.push(described(f));
  }
  return [...groups.values()];
}
