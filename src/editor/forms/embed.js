import { FORM_CATALOG } from './catalog.js';
import { normalizeFormSchema } from './schema.js';
import { listLeadLiveSchema, widgetSourceLiveSchema } from './source.js';
import { customCodeEmbedSchema, redirectsFormSchema } from './site.js';

const widgetBaseOf = (f, schema) => {
  const ptr = f.ptr || f.pointer || '';
  const cut = schema.widgetPointer;
  if (!cut || cut === '/') return ptr === '/' ? '' : ptr;
  return ptr.endsWith(cut) ? ptr.slice(0, -cut.length) : ptr;
};

const LIVE_BUILDERS = Object.freeze({
  'custom-code': () => customCodeEmbedSchema(),
  redirects: (_f, live, { otherPaths = [] } = {}) => redirectsFormSchema(live, { otherPaths }),
  'widget-source': (f, live, { sourceIds = [] } = {}) =>
    widgetSourceLiveSchema(live, f.file || '', widgetBaseOf(f, FORM_CATALOG[f.form]), sourceIds),
  'list-lead': (f, live) =>
    listLeadLiveSchema(live, f.file || '', widgetBaseOf(f, FORM_CATALOG[f.form])),
});

export function embeddedFormSchema(f, live, opts = {}) {
  const file = f.file || '';
  const ptr = f.ptr || f.pointer || '';
  const raw = FORM_CATALOG[f.form];
  if (raw?.live) return LIVE_BUILDERS[raw.live](f, live, opts);
  if (!raw) return null;
  const next = normalizeFormSchema(raw);
  return {
    ...next,
    save: file ? file + (ptr && ptr !== '/' ? '#' + ptr : '') : next.save,
  };
}
