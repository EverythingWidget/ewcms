export function finalUrl(requested, response) {
  if (!response?.redirected || !response.url) return requested;
  const to = new URL(response.url, requested);
  if (to.origin !== requested.origin) return null;
  if (!to.hash) to.hash = requested.hash;
  return to;
}
