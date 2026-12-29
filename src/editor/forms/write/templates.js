import { previewWithColumns, sampleSource } from '../../../widgets/list/template-preview.js';
import { schemaOf } from '../../../render/content/schemas.js';
import { sourceIds } from '../../../render/content/files.js';
import { innerSourceFor } from '../../lib/item-template.js';
import { ITEM_LINK } from '../../../widgets/list/item-link.js';
import { pickWidgetSourceMode, setWidgetMain } from '../../lib/widget-source.js';
import { widgetPtr, showOnlyPtr } from './shared.js';

export function writeTemplateColumns(live, f, value) {
  const tpl = live.current(f.file) || {};
  live.store.set(f.file, '/preview', previewWithColumns(tpl.preview, Number(value)), {
    source: 'panel',
    structure: true,
  });
}

export function writeWidgetRole(live, f, value) {
  const role = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  live.store.set(f.file, f.ptr, role || undefined, { source: 'panel' });
}

export function writeWidgetSourceMode(live, f, value, ctx) {
  pickWidgetSourceMode(live, f, value, ctx.sourceIds || []);
}

export function writeWidgetMain(live, f, value) {
  setWidgetMain(live, f, !!value);
}

export function writeListTemplate(live, f, value) {
  live.store.set(f.file, f.ptr, value, {
    key: `config:${f.file}${f.ptr}`,
    source: 'panel',
    structure: true,
  });
}

export function writeTemplateJoin(live, f, value) {
  live.store.set(f.file, f.ptr, value, { source: 'panel' });
}

export function writeTemplateMissing(live, f, value) {
  live.store.set(f.file, f.ptr, value || undefined, { source: 'panel', structure: true });
}

export function writeTemplateSub(live, f, value) {
  live.store.set(f.file, f.ptr, value || undefined, { source: 'panel', structure: true });
}

export function writeTemplateValue(live, f, value) {
  const next = typeof f.writeValue === 'function' ? f.writeValue(value) : value;
  live.store.set(f.file, f.ptr, next, { source: 'panel', structure: !!f.structure });
}

export function writeTemplateItemLink(live, f, value) {
  const base = widgetPtr(f);
  const itemLink = Array.isArray(value) && value.length === 1 && value[0]?.property === ITEM_LINK;
  live.store.batch(
    () => {
      live.store.set(f.file, `${base}/itemLink`, itemLink ? true : undefined, {
        source: 'panel',
        structure: true,
      });
      if (!itemLink)
        live.store.set(f.file, `${base}/sub`, undefined, { source: 'panel', structure: true });
      live.store.set(
        f.file,
        f.ptr,
        itemLink ? undefined : typeof f.writeValue === 'function' ? f.writeValue(value) : value,
        { source: 'panel', structure: true },
      );
    },
    { source: 'panel' },
  );
}

export function writeTemplateInnerSource(live, f, value) {
  const base = String(f.ptr || '').replace(/\/source\/mode$/, '');
  const prev = live.get(f.file, `${base}/source`) || {};
  const from = sampleSource(live.content, live.current(f.file));
  const schema = from ? schemaOf(live.content, from) : null;
  const listProperty =
    (schema?.properties || []).find(
      (p) =>
        p.type === 'images' || (from && Array.isArray(live.content.sources[from]?.[0]?.[p.key])),
    )?.key || 'images';
  const ids = sourceIds(live.store.current);
  live.store.set(
    f.file,
    `${base}/source`,
    innerSourceFor(value, prev, {
      listProperty,
      source: from || ids[0] || '',
      own: 'id',
    }),
    { source: 'panel', structure: true },
  );
}

export function writeTemplateMatch(live, f, value) {
  const base = String(f.ptr || '').replace(/\/source\/where\/rules\/0\/(property|parent)$/, '');
  const where = structuredClone(
    live.get(f.file, `${base}/source/where`) || { op: 'and', rules: [{}] },
  );
  where.rules[0] = { ...where.rules[0], [f.matchKey]: value };
  live.store.set(f.file, `${base}/source/where`, where, { source: 'panel', structure: true });
}

export function writeListShowOnlyProperty(live, f, value) {
  live.store.set(f.file, showOnlyPtr(f), value ? { property: value } : undefined, {
    key: `config:${f.file}${showOnlyPtr(f)}`,
    source: 'panel',
    structure: true,
  });
}

export function writeListShowOnlyValue(live, f, value) {
  const ptr = showOnlyPtr(f);
  const property = live.get(f.file, `${ptr}/property`);
  if (!property) return;
  live.store.set(
    f.file,
    ptr,
    { property, value: String(value) },
    { key: `config:${f.file}${ptr}`, source: 'panel', structure: true },
  );
}
