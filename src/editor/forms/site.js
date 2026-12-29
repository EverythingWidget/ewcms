import { readFormSchema } from './schema.js';
import siteSettingsSchema from './site-settings.form.schema.json';
import redirectsSchema from './redirects.form.schema.json';
import customCodeSchema from './custom-code.form.schema.json';
import { LANG_SITE, ROUTES, SITE } from '../../render/content/files.js';
import { languageLabel, languageOptions, langHint } from '../lib/languages.js';
import { DEFAULT_BANNER_TEXT, bannerLook } from '../../render/consent.js';
import { isExternal } from '../../render/helpers.js';

const SITE_SETTINGS = readFormSchema(siteSettingsSchema);
const REDIRECTS = readFormSchema(redirectsSchema);
const CUSTOM_CODE = readFormSchema(customCodeSchema);

export function redirectsFormSchema(live, { toOf, toOptions }) {
  const listField = REDIRECTS.fields[0];
  const templates = Object.fromEntries((listField.list || []).map((f) => [f.pointer, f]));
  const list = live.get(ROUTES, '/redirects');
  const items = (Array.isArray(list) ? list : []).map((r, i) => {
    const fields = [
      {
        ...templates['/from'],
        pointer: `/redirects/${i}/from`,
        file: ROUTES,
        ptr: `/redirects/${i}/from`,
        value: r.from,
      },
      {
        ...templates['/to'],
        pointer: `/redirects/${i}/to`,
        file: ROUTES,
        ptr: `/redirects/${i}/to`,
        value: toOf(r),
        options: toOptions(r),
      },
    ];
    if (isExternal(r.to))
      fields.push({
        ...templates['/url'],
        pointer: `/redirects/${i}/url`,
        file: ROUTES,
        ptr: `/redirects/${i}/to`,
        value: r.to,
      });
    fields.push({
      ...templates['/status'],
      pointer: `/redirects/${i}/status`,
      file: ROUTES,
      ptr: `/redirects/${i}/status`,
      value: r.status ?? 301,
    });
    return fields;
  });
  return {
    ...REDIRECTS,
    save: ROUTES,
    fields: [
      {
        ...listField,
        file: ROUTES,
        ptr: '/redirects',
        items,
        item: { from: '/old/', to: '/' },
      },
    ],
  };
}

export function customCodeFormSchema(codeLocation, record, title) {
  return {
    ...CUSTOM_CODE,
    title,
    fields: CUSTOM_CODE.fields.map((f) => ({
      ...f,
      value: f.pointer === '/html' ? record.html : record.needsConsent,
      label: f.pointer === '/html' ? title : f.label,
    })),
    codeLocation,
  };
}

export function siteSettingsFormSchema(live, { help = {} } = {}) {
  const languages = live.get(SITE, '/languages');
  const bannerOn = live.get(SITE, '/cookieBanner') === true;
  const site = live.current?.(SITE) || live.get(SITE, '') || {};
  const bannerStyle = bannerLook(site, 'cookieBannerStyle');
  const email = live.get(SITE, '/email') || 'not set';
  const cookieOff = (f) =>
    f.pointer === '/cookieBannerText' ||
    f.pointer === '/cookieBannerPlace' ||
    f.pointer === '/cookieBannerSide' ||
    f.pointer === '/cookieBannerStyle';
  const mapField = (f) => {
    if (f.type === 'hint' && String(f.text || '').startsWith('Email link:'))
      return {
        ...f,
        text: `Email link: the visitor’s mail app, to the site email (${email}).`,
      };
    if (
      f.info ||
      f.action ||
      f.type === 'heading' ||
      f.type === 'hint' ||
      f.type === 'collapsible' ||
      f.type === 'form' ||
      f.type === 'languages' ||
      f.type === 'social-links'
    )
      return f;
    const file = f.file === 'lang/site.json' ? LANG_SITE : f.file || SITE;
    const next = { ...f, file, ptr: f.pointer };
    if (f.pointer === '/name') return { ...next, helpContent: help.name };
    if (f.pointer === '/title')
      return {
        ...next,
        helpContent: help.title,
        placeholder: live.get(LANG_SITE, '/name') || undefined,
      };
    if (f.pointer === '/lang')
      return {
        ...next,
        label: languageLabel(languages),
        options: languageOptions(live.get(SITE, '/lang'), languages),
        value: live.get(SITE, '/lang') || 'en',
        hint: langHint(live.get(SITE, '/lang') || 'en', languages),
      };
    if (f.pointer === '/robots') return { ...next, value: live.get(SITE, '/robots') || 'index' };
    if (f.pointer === '/forms/target')
      return { ...next, value: live.get(SITE, '/forms/target') || 'function' };
    if (f.pointer === '/cookieBanner') return { ...next, value: bannerOn };
    if (f.pointer === '/cookieBannerText')
      return {
        ...next,
        placeholder: DEFAULT_BANNER_TEXT,
        disabled: !bannerOn,
        view: bannerOn ? 'edit' : 'dim',
        value: live.get(LANG_SITE, '/cookieBannerText') || '',
      };
    if (
      f.pointer === '/cookieBannerPlace' ||
      f.pointer === '/cookieBannerSide' ||
      f.pointer === '/cookieBannerStyle'
    )
      return {
        ...next,
        value: bannerLook(site, f.pointer.slice(1)),
        disabled: !bannerOn,
        view: bannerOn ? 'edit' : 'dim',
      };
    if (cookieOff(f)) return { ...next, disabled: !bannerOn };
    return next;
  };
  return {
    ...SITE_SETTINGS,
    tabs: SITE_SETTINGS.tabs.map((t) => ({
      ...t,
      fields: t.fields
        .filter((f) => f.pointer !== '/cookieBannerSide' || bannerStyle === 'pill')
        .map(mapField),
    })),
  };
}
