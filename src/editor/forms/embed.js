import { FORM_CATALOG } from './catalog.js';
import { normalizeFormSchema } from './schema.js';
import { listLeadLiveSchema, widgetSourceLiveSchema } from './source.js';
import { customCodeEmbedSchema, redirectsFormSchema } from './site.js';

export function embeddedFormSchema(f, live, { sourceIds = [] } = {}) {
  const file = f.file || '';
  const ptr = f.ptr || f.pointer || '';
  if (f.form === 'custom-code') return customCodeEmbedSchema();
  if (f.form === 'redirects') return redirectsFormSchema(live);
  if (f.form === 'widget-source') {
    const base = ptr.endsWith('/source') ? ptr.slice(0, -7) : ptr;
    return widgetSourceLiveSchema(live, file, base, sourceIds);
  }
  if (f.form === 'list-lead') {
    const base = ptr === '/' ? '' : ptr;
    return listLeadLiveSchema(live, file, base);
  }
  const raw = FORM_CATALOG[f.form];
  if (!raw) return null;
  const next = normalizeFormSchema(raw);
  return {
    ...next,
    save: file ? file + (ptr && ptr !== '/' ? '#' + ptr : '') : next.save,
  };
}
