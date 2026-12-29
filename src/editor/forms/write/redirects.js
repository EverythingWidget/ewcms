export function writeRedirectFrom(live, f, value) {
  live.store.set(f.file, f.ptr, String(value ?? '').trim(), {
    key: `text:${f.edit}`,
    source: 'panel',
  });
}

export function writeRedirectTo(live, f, value) {
  const next = value === '(external)' ? 'https://' : value;
  live.store.set(f.file, f.ptr, next, { key: `text:${f.edit}`, source: 'panel' });
}

export function writeRedirectStatus(live, f, value) {
  live.store.set(f.file, f.ptr, value === 301 ? undefined : value, {
    key: `text:${f.edit}`,
    source: 'panel',
  });
}
