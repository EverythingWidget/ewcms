import { compile } from './pointer.js';

export function imageUses(files, key) {
  const out = [];
  const walk = (file, v, parts) => {
    if (v === key) out.push({ file, ptr: compile(parts) });
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) walk(file, x, [...parts, k]);
  };
  if (key) for (const [file, data] of Object.entries(files)) walk(file, data, []);
  return out;
}
