import { formTypeFlags } from '../../../render/content/property-types.js';
import { omit } from './shared.js';
import { WRITE_HOOKS } from './table.js';

export { WRITE_NAMES } from './table.js';

export function writeFormField(live, f, value, ctx = {}) {
  if (f.write) {
    const hook = WRITE_HOOKS[f.write];
    if (hook) return hook(live, f, value, ctx);
    return;
  }
  const flags = formTypeFlags(f.type);
  const next = f.omitEmpty && (value === '' || value === false) ? undefined : omit(value, f.unset);
  live.store.set(f.file, f.ptr, next, {
    source: 'panel',
    structure: flags.structure,
    ...(typeof next !== 'object' && flags.textKey ? { key: `text:${f.edit}` } : {}),
  });
}
