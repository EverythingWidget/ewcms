import { readFormSchema } from './schema.js';
import pageSettings from './page-settings.form.schema.json';
import scrollBackdropSchema from './scroll-backdrop.form.schema.json';
import pageSlugSchema from './page-slug.form.schema.json';
import pageStyleSchema from './page-style.form.schema.json';
import { seoFallbacks } from '../lib/seo-fallback.js';
import { LANG_ROUTES, pageIdOf, pidOfFile, ROUTES, slugOfPage } from '../../render/content/files.js';
import { pathOfId } from '../../render/content/routes.js';
import {
  BACKDROP_DEFAULTS,
  DIRECTIONS,
  EFFECTS,
  SHADE_MAX,
  THROUGH,
} from '../../render/backdrop.js';
import { isObject } from '../../render/is.js';

const PAGE = readFormSchema(pageSettings);
const SCROLL_BACKDROP = readFormSchema(scrollBackdropSchema);
const PAGE_SLUG = readFormSchema(pageSlugSchema);
const PAGE_STYLE = readFormSchema(pageStyleSchema);

export function pageSettingsFormSchema(file, live) {
  const fallbacks = live ? seoFallbacks(live.files, file) : null;
  return {
    ...PAGE,
    save: file,
    fields: PAGE.fields.map((f) => {
      if (f.pointer === '/meta/title' && fallbacks) return { ...f, placeholder: fallbacks.title };
      if (f.pointer === '/meta/description' && fallbacks)
        return { ...f, placeholder: fallbacks.description };
      if (f.pointer === '/meta/socialImage' && fallbacks)
        return {
          ...f,
          fallbackImage: fallbacks.image.src,
          fallbackNote: fallbacks.image.text,
        };
      if (f.type === 'page-slug' && live) {
        const pid = pidOfFile(file);
        const own = pid && live.files?.[LANG_ROUTES]?.slugs?.[pid];
        if (own)
          return { ...f, file: LANG_ROUTES, pointer: `/slugs/${pid}`, ptr: `/slugs/${pid}` };
        const path = pathOfId(slugOfPage(live.files, pid) || pageIdOf(file, live.files) || '');
        const esc = String(path).replace(/~/g, '~0').replace(/\//g, '~1');
        return { ...f, file: ROUTES, pointer: `/routes/${esc}`, ptr: `/routes/${esc}` };
      }
      return f;
    }),
  };
}

const backdropValue = (b, key, list) => (list.includes(b[key]) ? b[key] : BACKDROP_DEFAULTS[key]);

export function scrollBackdropFormSchema(live, file) {
  const raw = live.get(file, '/backdrop');
  const b = isObject(raw) ? raw : {};
  const images = Array.isArray(b.images) ? b.images : [];
  const has = images.some(Boolean);
  const effect = backdropValue(b, 'effect', EFFECTS);
  const imageField =
    SCROLL_BACKDROP.fields.find((f) => f.pointer === '/backdrop/images')?.list?.[0] || {};
  const items = images.map((_, i) => [
    {
      ...imageField,
      label: `Image ${i + 1}`,
      file,
      ptr: `/backdrop/images/${i}`,
    },
  ]);
  const fields = SCROLL_BACKDROP.fields
    .filter((f) => {
      if (f.type === 'hint' && String(f.text || '').startsWith('Images behind')) return !has;
      if (f.pointer === '/backdrop/images') return true;
      if (!has) return false;
      if (
        f.pointer === '/backdrop/through' ||
        f.pointer === '/backdrop/parallax' ||
        f.pointer === '/backdrop/scrub'
      )
        return effect === 'fade';
      if (f.pointer === '/backdrop/direction') return effect !== 'fade';
      if (f.type === 'hint') return effect !== 'fade';
      return true;
    })
    .map((f) => {
      if (f.info || f.action || f.type === 'heading' || f.type === 'hint') return f;
      if (f.pointer === '/backdrop/images')
        return {
          ...f,
          file,
          ptr: '/backdrop/images',
          items,
          item: '',
          image: '',
        };
      const key = f.pointer.slice('/backdrop/'.length);
      if (key === 'shade')
        return {
          ...f,
          file,
          ptr: f.pointer,
          max: Math.round(SHADE_MAX * 100),
          value: Math.round(
            (typeof b.shade === 'number' ? b.shade : BACKDROP_DEFAULTS.shade) * 100,
          ),
        };
      if (key === 'effect') return { ...f, file, ptr: f.pointer, value: effect };
      if (key === 'through')
        return { ...f, file, ptr: f.pointer, value: backdropValue(b, 'through', THROUGH) };
      if (key === 'direction')
        return { ...f, file, ptr: f.pointer, value: backdropValue(b, 'direction', DIRECTIONS) };
      if (key === 'parallax' || key === 'scrub')
        return { ...f, file, ptr: f.pointer, value: b[key] === true };
      return { ...f, file, ptr: f.pointer };
    });
  return { ...SCROLL_BACKDROP, save: file, fields };
}

export function pageSlugFormSchema(file, { ownPage, hint }) {
  return {
    ...PAGE_SLUG,
    save: file,
    fields: PAGE_SLUG.fields.map((f) => ({ ...f, file, ptr: '/ownPage', value: ownPage, hint })),
  };
}

export function pageStyleFormSchema(file) {
  return { ...PAGE_STYLE, save: file };
}
