import { readFormSchema } from './schema.js';
import siteSettingsSchema from './site-settings.form.schema.json';
import redirectsSchema from './redirects.form.schema.json';
import customCodeSchema from './custom-code.form.schema.json';
import { LANG_SITE, ROUTES, SITE } from '../../render/content/files.js';
import { languageLabel, languageOptions, langHint } from '../lib/languages.js';
import { DEFAULT_BANNER_TEXT, bannerLook } from '../../render/consent.js';
import { isExternal } from '../../render/helpers.js';
import { buildRedirects, sitePaths } from '../../render/content/redirects.js';
import { ui } from '../svelte/state/ui.svelte.js';

const SITE_SETTINGS = readFormSchema(siteSettingsSchema);
const REDIRECTS = readFormSchema(redirectsSchema);
const CUSTOM_CODE = readFormSchema(customCodeSchema);

const EXTERNAL = '(external)';

export function redirectsFormSchema(live, look = {}) {
  const raw = live.get(ROUTES, '/redirects');
  const list = Array.isArray(raw) ? raw : [];
  const paths = sitePaths(live.files, look.otherPaths ?? ui.otherPaths);
  const toOf = look.toOf || ((r) => (isExternal(r.to) ? EXTERNAL : r.to));
  const toOptions =
    look.toOptions ||
    ((r) => [
      ...[...paths].sort().map((p) => [p, p]),
      ...(!isExternal(r.to) && !paths.has(r.to) ? [[r.to, `${r.to} (no page)`]] : []),
      [EXTERNAL, 'External URL'],
    ]);
  const listField = REDIRECTS.fields[0];
  const templates = Object.fromEntries((listField.list || []).map((f) => [f.pointer, f]));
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
  const warnings = buildRedirects(list, paths).warnings;
  return {
    ...REDIRECTS,
    save: ROUTES,
    fields: [
      {
        type: 'hint',
        text: 'Old URLs that send visitors on (dist/_redirects, for Cloudflare Pages). Changing a page’s slug, deleting a page and changing an item’s slug add them by themselves. /old/[slug]/ stands for every item page there.',
      },
      {
        ...listField,
        file: ROUTES,
        ptr: '/redirects',
        items,
        item: { from: '/old/', to: '/' },
      },
      ...warnings.map((text) => ({ type: 'hint', text, tone: 'warn' })),
    ],
  };
}

export function customCodeEmbedSchema() {
  return {
    id: 'custom-code',
    title: 'Custom code',
    save: SITE,
    surface: 'inline',
    fields: [
      {
        type: 'hint',
        text: 'Runs on the published site, not in the editor preview. Once per visit, not when the visitor opens another page.',
      },
      { type: 'custom-code', file: SITE, pointer: '/customCode', ptr: '/customCode' },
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
    const file = f.file === 'lang/site.json' ? LANG_SITE : f.file || SITE;
    if (f.info || f.action || f.type === 'heading' || f.type === 'hint' || f.type === 'collapsible')
      return f;
    if (f.type === 'form' || f.type === 'languages' || f.type === 'social-links')
      return { ...f, file, ptr: f.pointer || f.ptr };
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
