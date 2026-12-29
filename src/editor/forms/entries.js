import { FORM_FIELD_TYPES } from '../../render/content/property-types.js';
import { FORM_CATALOG } from './catalog.js';
import { WRITE_NAMES } from './write/names.js';

export const FORM_INFO = Object.freeze([
  'seo-previews',
  'layout-widths',
  'header-social-links',
  'widget-link',
  'table-size',
  'source-property',
]);

export const FORM_ACTIONS = Object.freeze([
  'typography-preview',
  'open-social-links',
  'detach-widget',
  'layer',
  'add-table-row',
  'add-table-column',
  'remove-source-property',
  'set-home',
  'entrance-settings',
  'clear-curtain-text',
  'restore-curtain-text',
  'duplicate-template',
  'edit-template',
  'cancel-new-source',
  'create-source',
  'cancel-source-property',
  'add-source-property',
  'add-motion-from',
  'add-motion-to',
]);

export const FORM_GENERATED = Object.freeze(['widget-layout-options']);

const FORM_IDS = Object.freeze([...Object.keys(FORM_CATALOG), ...FORM_GENERATED]);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const noPointerWrite = (kind) => (f, at, where, out) => {
  if (!(kind === 'info' ? FORM_INFO : FORM_ACTIONS).includes(f[kind]))
    out.push(where + ': ' + at + ' has an unknown ' + kind + ' "' + f[kind] + '"');
  if (f.pointer !== undefined || f.file !== undefined || f.write !== undefined)
    out.push(where + ': ' + at + ' ' + kind + ' must not have pointer, file or write');
};

const FORM_KIND_CHECKS = Object.freeze({
  info: noPointerWrite('info'),
  action: noPointerWrite('action'),
});

const FORM_LAYOUT_CHECKS = Object.freeze({
  heading(f, at, where, out) {
    if (typeof f.label !== 'string' || !f.label)
      out.push(where + ': ' + at + ' heading needs a "label"');
  },
  hint(f, at, where, out) {
    if (typeof f.text !== 'string' || !f.text) out.push(where + ': ' + at + ' hint needs a "text"');
  },
  collapsible(f, at, where, out, ctx) {
    if (typeof f.label !== 'string' || !f.label)
      out.push(where + ': ' + at + ' collapsible needs a "label"');
    if (!Array.isArray(f.fields)) out.push(where + ': ' + at + ' collapsible needs "fields"');
    else f.fields.forEach((s, i) => ctx.walk(s, at + ' field ' + (i + 1)));
  },
});

const FORM_LAYOUT_TYPES = Object.freeze(Object.keys(FORM_LAYOUT_CHECKS));

const FORM_FIELD_CHECKS = Object.freeze({
  form(f, at, where, out, ctx) {
    if (typeof f.form !== 'string' || !f.form)
      out.push(where + ': ' + at + ' form needs a "form" id');
    else if (!FORM_IDS.includes(f.form))
      out.push(where + ': ' + at + ' has an unknown form "' + f.form + '"');
    else if (ctx.embedCycle(f.form, ctx.schema.id ? [ctx.schema.id] : []))
      out.push(where + ': ' + at + ' embeds a form cycle');
  },
  match(f, at, _where, _out, ctx) {
    if (f.left) ctx.walk(f.left, at + ' left');
    if (f.right) ctx.walk(f.right, at + ' right');
  },
});

const FORM_ENTRY_CHECKS = Object.freeze({
  ...FORM_KIND_CHECKS,
  ...FORM_LAYOUT_CHECKS,
  ...FORM_FIELD_CHECKS,
});

function formEntryKind(f) {
  if (typeof f.info === 'string' && f.info) return 'info';
  if (typeof f.action === 'string' && f.action) return 'action';
  if (FORM_LAYOUT_CHECKS[f.type]) return f.type;
  return f.type ?? 'text';
}

export function formEntryKinds(f) {
  return [
    typeof f.info === 'string' && f.info ? 'info' : '',
    typeof f.action === 'string' && f.action ? 'action' : '',
    FORM_LAYOUT_TYPES.includes(f.type) ? 'layout' : '',
    !FORM_LAYOUT_TYPES.includes(f.type) && (f.type || f.pointer || f.list) ? 'field' : '',
  ].filter(Boolean);
}

export function checkFormEntry(f, at, where, out, ctx) {
  const kind = formEntryKind(f);
  if (FORM_KIND_CHECKS[kind] || FORM_LAYOUT_CHECKS[kind]) {
    FORM_ENTRY_CHECKS[kind](f, at, where, out, ctx);
    return;
  }
  if (typeof f.pointer !== 'string' || !f.pointer.startsWith('/'))
    out.push(where + ': ' + at + ' needs a "pointer" (a JSON pointer, "/...")');
  if (f.list) {
    if (Array.isArray(f.list)) f.list.forEach((s, i) => ctx.walk(s, at + ' list ' + (i + 1)));
    if (kind === 'match') FORM_ENTRY_CHECKS.match(f, at, where, out, ctx);
    return;
  }
  FORM_ENTRY_CHECKS[kind]?.(f, at, where, out, ctx);
  if (!FORM_FIELD_TYPES.includes(kind))
    out.push(where + ': ' + at + ' has an unknown field type "' + kind + '"');
  if (f.write !== undefined && !WRITE_NAMES.includes(f.write))
    out.push(where + ': ' + at + ' has an unknown write "' + f.write + '"');
  if (f.hints !== undefined && !isObj(f.hints))
    out.push(where + ': ' + at + ' "hints" must be an object { min, max }');
  if (Array.isArray(f.options))
    f.options.forEach((o, j) => {
      const drawn = Array.isArray(o) ? o[2]?.drawn : undefined;
      if (drawn !== undefined && (typeof drawn !== 'string' || !drawn))
        out.push(where + ': ' + at + ' option ' + (j + 1) + ' "drawn" must be a text');
    });
}
