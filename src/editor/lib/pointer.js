import { isObject } from '../../render/is.js';
export const parse = (ptr) =>
  !ptr
    ? []
    : ptr
        .slice(1)
        .split('/')
        .map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'));

export { pointer as compile } from '../../render/helpers.js';

const idKey = (k) => typeof k === 'string' && (k.startsWith('sec-') || k.startsWith('wdg-'));

const step = (cur, key) => {
  if (cur === null || typeof cur !== 'object') return undefined;
  if (Array.isArray(cur) && idKey(key)) return cur.find((item) => item?.id === key);
  return cur[key];
};

export function get(obj, ptr) {
  let cur = obj;
  for (const k of Array.isArray(ptr) ? ptr : parse(ptr)) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = step(cur, k);
  }
  return cur;
}

export function set(obj, ptr, value) {
  const parts = Array.isArray(ptr) ? ptr : parse(ptr);
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    let next = step(cur, k);
    if (next === null || typeof next !== 'object') {
      if (Array.isArray(cur) && idKey(k)) return;
      cur[k] = {};
      next = cur[k];
    }
    cur = next;
  }
  const last = parts.at(-1);
  if (Array.isArray(cur) && idKey(last)) {
    const i = cur.findIndex((item) => item?.id === last);
    if (i >= 0) cur[i] = value;
    return;
  }
  cur[last] = value;
}

export function remove(obj, ptr, { keep = 0 } = {}) {
  const parts = Array.isArray(ptr) ? ptr : parse(ptr);
  const chain = [obj];
  for (let i = 0; i < parts.length - 1; i++) {
    const next = step(chain.at(-1), parts[i]);
    if (next === null || typeof next !== 'object') return;
    chain.push(next);
  }
  const parent = chain.at(-1);
  const last = parts.at(-1);
  if (parent === null || typeof parent !== 'object') return;
  if (Array.isArray(parent)) {
    const i = idKey(last) ? parent.findIndex((item) => item?.id === last) : Number(last);
    if (i >= 0) parent.splice(i, 1);
  } else delete parent[last];
  for (let i = parts.length - 1; i > keep; i--) {
    const node = chain[i];
    if (isObject(node) && !Object.keys(node).length) delete chain[i - 1][parts[i - 1]];
    else break;
  }
}
