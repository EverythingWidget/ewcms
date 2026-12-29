import { siteFileOf } from '../../../render/content/files.js';
import { DEFAULT_BANNER_TEXT, BANNER_LOOK } from '../../../render/consent.js';

export function writePageEnabled(live, f, value) {
  live.store.set(f.file, '/enabled', value ? undefined : false, { source: 'panel' });
}

export function writeCustomCode(live, f, value, ctx) {
  const codeLocation = ctx.codeLocation;
  if (!codeLocation) return;
  const html = f.pointer === '/html' ? value : (ctx.html ?? '');
  const needs = f.pointer === '/needsConsent' ? !!value : !!ctx.needsConsent;
  live.store.set(f.file, `/customCode/${codeLocation}`, ctx.codeLocationStored(html, needs), {
    key: `text:${f.file}#/customCode/${codeLocation}`,
    source: 'panel',
  });
}

export function writePageOwn(live, f, value) {
  live.store.set(f.file, '/ownPage', value ? undefined : false, {
    key: `text:${f.file}#/ownPage`,
    source: 'panel',
  });
}

export function writeSiteSetting(live, f, value) {
  const key = String(f.pointer || f.ptr || '').replace(/^\//, '');
  const file = f.file || siteFileOf(key);
  let next = value;
  if (key === 'mediaUrl') next = String(value ?? '').trim();
  else if (key === 'forms/endpoint' || key === 'forms/turnstileSiteKey')
    next = String(value ?? '').trim() || undefined;
  else if (key === 'cookieBannerText') {
    const t = typeof value === 'string' ? value.trim() : '';
    next = !t || t === DEFAULT_BANNER_TEXT ? undefined : value;
  } else if (BANNER_LOOK[key]) next = value === BANNER_LOOK[key][0] ? undefined : value;
  else if (key === 'lang') next = value;
  live.store.set(file, f.ptr || `/${key}`, next, {
    key: `text:${file}#${f.ptr || `/${key}`}`,
    source: 'panel',
  });
}
