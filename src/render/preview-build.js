const TRACKER =
  /googletagmanager\.com|google-analytics\.com|googleadservices\.com|googlesyndication\.com|doubleclick\.net|\bgtag\s*\(|\bGTM-[A-Z0-9]+|\bAW-\d+|\bG-[A-Z0-9]{4,}|\bgoogle_tag_manager\b|salonized\.com/i;

const ELEMENT =
  /<script\b[\s\S]*?<\/script\s*>|<noscript\b[\s\S]*?<\/noscript\s*>|<iframe\b[\s\S]*?<\/iframe\s*>|<link\b[^>]*>/gi;

export const isTracker = (element) => TRACKER.test(element);

export const withoutTrackers = (html) =>
  String(html ?? '').replace(ELEMENT, (element) => (isTracker(element) ? '' : element));

export function isPreviewTarget(env = {}, { preview = false } = {}) {
  if (preview || env.EWCMS_PREVIEW === '1') return true;
  if (env.EWCMS_PREVIEW === '0' || env.CF_PAGES !== '1' || !env.CF_PAGES_BRANCH) return false;
  return env.CF_PAGES_BRANCH !== (env.EWCMS_PRODUCTION_BRANCH || 'main');
}

export function previewSite(site) {
  const customCode = Object.fromEntries(
    Object.entries(site?.customCode || {}).map(([slot, record]) => [
      slot,
      record && typeof record.html === 'string'
        ? { ...record, html: withoutTrackers(record.html) }
        : record,
    ]),
  );
  return { ...site, customCode, previewBuild: true };
}

export const PREVIEW_ROBOTS = 'User-agent: *\nDisallow: /\n';

export const PREVIEW_HEADERS = '/*\n  X-Robots-Tag: noindex\n';

export const previewHeaders = (existing = '') =>
  existing.trim() ? `${PREVIEW_HEADERS}\n${existing}` : PREVIEW_HEADERS;
