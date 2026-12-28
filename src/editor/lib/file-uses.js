import { compile } from './pointer.js';

const refKey = (item, index) => {
  const id = item?.id;
  return typeof id === 'string' && (id.startsWith('sec-') || id.startsWith('wdg-')) ? id : index;
};

export function fileUses(files, name) {
  const out = [];
  const walk = (file, v, parts) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && v.file === name)
      out.push({ file, ptr: compile(parts) });
    if (Array.isArray(v)) v.forEach((x, i) => walk(file, x, [...parts, refKey(x, i)]));
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) walk(file, x, [...parts, k]);
  };
  if (name) for (const [file, data] of Object.entries(files)) walk(file, data, []);
  return out;
}
