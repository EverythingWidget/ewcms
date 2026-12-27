import {
  ANIMATIONS,
  FOOTER,
  HEADER,
  IMAGES,
  ROUTES,
  SITE,
  STRINGS,
  THEME,
  CUSTOM_CSS,
  pageIdOf,
  schemaFile,
  schemaIdOf,
  sourceIdOf,
  templateIdOf,
  LANG_HEADER,
  LANG_SITE,
  LANG_ROUTES,
} from '../../render/content/files.js';
import { itemTitle, labelOf, schemaOf } from '../../render/content/schemas.js';
import { parse } from './pointer.js';
import { widgetType } from '../../widgets/index.js';
import { titleOf } from './pages.js';
import { plural } from './format.js';

let live = null;
export const connectEditorName = (l) => (live = l);
const filesNow = (files) => files || live?.files || {};

const ROOT_NAMES = {
  [SITE]: 'Site settings',
  [THEME]: 'Theme',
  [CUSTOM_CSS]: 'Custom CSS',
  [HEADER]: 'Header',
  [LANG_HEADER]: 'Header',
  [LANG_SITE]: 'Site settings',
  [LANG_ROUTES]: 'URLs',
  [FOOTER]: 'Footer',
  [ANIMATIONS]: 'Animations',
  [IMAGES]: 'Images',
  [ROUTES]: 'URLs',
  [STRINGS]: 'Text',
};

function sourceName(id, files) {
  if (!id) return '';
  files = filesNow(files);
  const schema = schemaOf(
    {
      sources: { [id]: files[`sources/${id}.json`]?.items },
      schemas: { [id]: files[schemaFile(id)] },
    },
    id,
  );
  return schema?.label || labelOf(id);
}

const templateName = (id, files) => files[`templates/${id}.json`]?.name || id;

export function editorName(file, files) {
  files = filesNow(files);
  const f = String(file || '');
  if (ROOT_NAMES[f]) return ROOT_NAMES[f];
  const source = sourceIdOf(f);
  if (source) return sourceName(source, files);
  const schema = schemaIdOf(f);
  if (schema) return `${sourceName(schema, files)} schema`;
  const template = templateIdOf(f);
  if (template) return templateName(template, files);
  const page = pageIdOf(f, files);
  if (page) return titleOf(files, page);
  if (!f.includes('/') && !f.includes('.')) return sourceName(f, files);
  return f.split('/').pop();
}

export const editorNames = (files_, files) =>
  (files_ || []).map((f) => editorName(f, files)).join(', ');

export const itemCount = (n) => plural(n, 'item');

const parts = (key) =>
  String(key || '')
    .split('/')
    .filter(Boolean);

export function imageName(key, keys = []) {
  const { prefix, base } = imageNameParts(key, keys);
  return prefix + base;
}

export function imageNameParts(key, keys = []) {
  const mine = parts(key);
  if (!mine.length) return { prefix: '', base: '' };
  if (/^https?:/i.test(String(key))) return { prefix: '', base: String(key) };
  const base = mine.at(-1);
  const others = (keys || []).filter((k) => k !== key && parts(k).at(-1) === base);
  if (!others.length) return { prefix: '', base };
  for (let n = 2; n <= mine.length; n++) {
    const tail = mine.slice(-n).join('/');
    if (!others.some((k) => parts(k).slice(-n).join('/') === tail))
      return { prefix: `${mine.slice(-n, -1).join('/')}/`, base };
  }
  return { prefix: mine.length > 1 ? `${mine.slice(0, -1).join('/')}/` : '', base };
}

export const imageKeys = (media) => [
  ...new Set([...Object.keys(media?.manifest || {}), ...Object.keys(media?.images || {})]),
];

const SETTING_LABELS = { 'site.json#socialImage': 'Social image' };

const isIndex = (p) => /^\d+$/.test(p ?? '');
const nth = (p) => Number(p) + 1;
const idKey = (p) => typeof p === 'string' && (p.startsWith('sec-') || p.startsWith('wdg-'));
const listAt = (list, key) => {
  if (isIndex(key)) return Number(key);
  if (!Array.isArray(list) || !idKey(key)) return -1;
  return list.findIndex((item) => item?.id === key);
};

function propertyLabel(id, key, files) {
  const schema = schemaOf(
    {
      sources: { [id]: files[`sources/${id}.json`]?.items },
      schemas: { [id]: files[schemaFile(id)] },
    },
    id,
  );
  return { schema, label: schema?.properties?.find((f) => f.key === key)?.label ?? labelOf(key) };
}

export function editorWhere(file, ptr, files) {
  files = filesNow(files);
  const parts = parse(ptr);
  const out = [editorName(file, files)];
  const data = files[file];
  const source = sourceIdOf(file);
  if (parts[0] === 'sections' && listAt(data?.sections, parts[1]) >= 0) {
    const si = listAt(data?.sections, parts[1]);
    out.push(`Section ${nth(si)}`);
    let rest = parts.slice(2);
    const widgets = data?.sections?.[si]?.widgets;
    if (rest[0] === 'widgets' && listAt(widgets, rest[1]) >= 0) {
      const widget = widgets?.[listAt(widgets, rest[1])];
      out.push(widgetType(widget?.type)?.label ?? (widget?.type ? labelOf(widget.type) : 'Widget'));
      rest = rest.slice(2);
    }
    const at = rest.findIndex((p, i) => p === 'images' && isIndex(rest[i + 1]));
    if (at >= 0) out.push(`Image ${nth(rest[at + 1])}`);
    else if (rest[0] === 'config' && rest[1] === 'items' && isIndex(rest[2]))
      out.push(`${rest[3] === 'image' ? 'Image' : 'Item'} ${nth(rest[2])}`);
    return out.filter(Boolean).join(' › ');
  }
  if (source && parts[0] === 'items' && isIndex(parts[1])) {
    const item = data?.items?.[parts[1]];
    const { schema } = propertyLabel(source, parts[2], files);
    out.push(itemTitle(item, schema) || `Item ${nth(parts[1])}`);
    if (parts[2]) {
      if (parts[2] === 'images' && isIndex(parts[3])) out.push(`Image ${nth(parts[3])}`);
      else out.push(propertyLabel(source, parts[2], files).label);
    }
    return out.filter(Boolean).join(' › ');
  }
  if (
    (file === HEADER && parts[0] === 'header' && isIndex(parts[1])) ||
    (file === LANG_HEADER && parts[0] === 'labels')
  ) {
    out.push('Menu');
    return out.filter(Boolean).join(' › ');
  }
  const last = [...parts].reverse().find((p) => !isIndex(p));
  if (last) out.push(SETTING_LABELS[`${file}#${last}`] ?? labelOf(last));
  return out.filter(Boolean).join(' › ');
}
