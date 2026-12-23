const HOSTS = {
  instagram: ['instagram.com'],
  facebook: ['facebook.com'],
  linkedin: ['linkedin.com'],
  x: ['x.com', 'twitter.com'],
  youtube: ['youtube.com'],
  tiktok: ['tiktok.com'],
  pinterest: ['pinterest.com'],
  whatsapp: ['wa.me', 'whatsapp.com'],
};

export const NETWORKS = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['linkedin', 'LinkedIn'],
  ['x', 'X'],
  ['youtube', 'YouTube'],
  ['tiktok', 'TikTok'],
  ['pinterest', 'Pinterest'],
  ['whatsapp', 'WhatsApp'],
];

const stroke =
  'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';

const SHAPES = {
  instagram: `<rect x="4" y="4" width="16" height="16" rx="4.5" ${stroke}/><circle cx="12" cy="12" r="3.6" ${stroke}/><circle cx="16.8" cy="7.2" r="1" fill="currentColor"/>`,
  facebook: `<path d="M13.5 20v-7h2.4l.4-2.8h-2.8V8.6c0-.8.3-1.4 1.4-1.4h1.5V4.7c-.3 0-1.2-.1-2.2-.1-2.2 0-3.6 1.3-3.6 3.7v1.9H8.2V13h2.4v7z" fill="currentColor"/>`,
  linkedin: `<path d="M5 9.5h3V19H5zM6.5 5a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4zM10.3 9.5h2.9v1.3c.4-.8 1.5-1.6 3-1.6 3.1 0 3.6 2 3.6 4.6V19h-3v-4.6c0-1.1 0-2.5-1.5-2.5s-1.8 1.2-1.8 2.4V19h-3z" fill="currentColor"/>`,
  x: `<path d="M5 5l14 14M19 5L5 19" ${stroke}/>`,
  youtube: `<rect x="3" y="6" width="18" height="12" rx="3.5" ${stroke}/><path d="M10.5 9.5v5l4.3-2.5z" fill="currentColor"/>`,
  tiktok: `<path d="M13.5 4v10.5a3.3 3.3 0 1 1-3.3-3.3M13.5 4c.4 2.4 2 3.9 4.5 4.1" ${stroke}/>`,
  pinterest: `<circle cx="12" cy="12" r="8" ${stroke}/><path d="M11.2 19.6l1.6-7.1M10.2 13.6a2.8 2.8 0 1 1 3.2 1.2" ${stroke}/>`,
  whatsapp: `<path d="M4.5 19.5l1.2-3.7a7.8 7.8 0 1 1 2.6 2.5z" ${stroke}/><path d="M9.5 9c0 3 2.4 5.5 5.5 5.5" ${stroke}/>`,
};

export function networkOf(url) {
  let host;
  try {
    host = new URL(String(url ?? '')).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const [network, hosts] of Object.entries(HOSTS))
    if (hosts.some((h) => host === h || host.endsWith(`.${h}`))) return network;
  return null;
}

export const socialIcon = (network) =>
  SHAPES[network]
    ? `<svg class="social-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">${SHAPES[network]}</svg>`
    : '';

export const socialUrlOf = (list, network) =>
  (Array.isArray(list) ? list : []).find((entry) => networkOf(entry?.url) === network)?.url ?? '';

export function withSocialLink(list, network, url) {
  const entries = Array.isArray(list) ? list : [];
  const trimmed = String(url ?? '').trim();
  const others = entries.filter((entry) => networkOf(entry?.url) !== network);
  if (!trimmed) return others;
  const label = NETWORKS.find(([id]) => id === network)?.[1] ?? network;
  const rank = (entry) => {
    const index = NETWORKS.findIndex(([id]) => id === networkOf(entry?.url));
    return index < 0 ? NETWORKS.length : index;
  };
  const ownRank = NETWORKS.findIndex(([id]) => id === network);
  const at = others.findIndex((entry) => rank(entry) > ownRank);
  const next = [...others];
  next.splice(at < 0 ? next.length : at, 0, { label, url: trimmed });
  return next;
}
