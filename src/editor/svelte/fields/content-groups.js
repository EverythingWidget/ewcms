import { parse } from '../../lib/pointer.js';
import { sourceIdOf } from '../../../render/content/files.js';
import { editorName, editorWhere } from '../../lib/editor-name.js';
import { pointer } from '../../../render/helpers.js';
import { labelOf } from '../../../render/content/schemas.js';
import { widgetType } from '../../../widgets/index.js';
import { targetFile } from '../../overlay/layout-sync.js';
import { fromHost, itemEdit, shownSections } from '../../lib/item-section.js';
import { registryFields, contentSettings } from '../../lib/content-fields.js';

export { contentSettings };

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
  return shownSections(store, file);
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
  const host = fromHost(store, file, at);
  const formFile = host ? host.file : file;
  const formParts = host
    ? [...host.parts, 'widgets', s.id]
    : ['sections', section.id, 'widgets', s.id];
  const base = pointer(formParts);
  return {
    id: s.id,
    type: s?.type,
    widget: { at, j, section: section.id },
    file,
    formFile,
    formParts,
    base,
    icon: t?.icon || 'question',
    title: t?.label || `Unknown type "${s?.type}"`,
    name: nameOf(s) || (typeof s?.role === 'string' && s.role.trim()) || '',
    toggle: { file: formFile, ptr: `${base}/config/enabled` },
    fields: t ? registryFields(formFile, formParts, s, t) : [],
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
    .filter(
      (f) =>
        (f.file === file || (itemEdit().editFrom && isSource(f.file))) &&
        !f.ptr.endsWith('/enabled'),
    );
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
      parts[0] === 'sections' && parts[2] === 'widgets'
        ? place[`${parts[1]}/${parts[3]}`]
        : parts[0] === 'items' && parts[3] === 'widgets'
          ? [...place.values()].find((x) => x.id === parts[4])
          : null;
    if (g && !allFields(g).some((x) => x.edit === f.edit)) g.fields.push(described(f));
  }
  return [...groups.values()];
}
