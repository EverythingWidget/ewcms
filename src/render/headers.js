export const IMMUTABLE_ASSET_PATHS = ['/assets/*', '/fonts/*', '/media/*'];

export const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
};

const block = (pattern, headers) =>
  `${pattern}\n${Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`).join('\n')}\n`;

export function siteHeaders({ preview = false, existing = '' } = {}) {
  const everyPage = preview ? { ...SECURITY_HEADERS, 'X-Robots-Tag': 'noindex' } : SECURITY_HEADERS;
  const blocks = [
    block('/*', everyPage),
    ...IMMUTABLE_ASSET_PATHS.map((pattern) => block(pattern, { 'Cache-Control': IMMUTABLE_CACHE })),
  ];
  if (existing.trim()) blocks.push(existing.endsWith('\n') ? existing : `${existing}\n`);
  return blocks.join('\n');
}
