import { isSlug } from '../../render/content/files.js';
import { isId } from '../../render/layout/ids.js';

export function idSeed(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function makeId(kind, seed, taken) {
  let base = idSeed(seed).slice(0, 12);
  if (base.length < 4) base = `${base}0000`.slice(0, 4);
  let rest = base;
  let n = 2;
  while (!isId(`${kind}-${rest}`, kind) || taken.has(`${kind}-${rest}`)) {
    const suffix = String(n);
    rest = `${base.slice(0, Math.max(1, 12 - suffix.length))}${suffix}`.slice(0, 12);
    if (rest.length < 4) rest = `${rest}0000`.slice(0, 4);
    n += 1;
  }
  const id = `${kind}-${rest}`;
  taken.add(id);
  return id;
}

export function itemSlug(text, taken) {
  let base = String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base || !isSlug(base)) base = 'item';
  let id = base;
  let n = 2;
  while (taken.has(id) || !isSlug(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  taken.add(id);
  return id;
}

export function sourceName(text, taken) {
  return itemSlug(text, taken);
}
