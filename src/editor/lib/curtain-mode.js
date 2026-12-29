export function setCurtainMode(store, page, mode) {
  store.set(page.file, page.ptr, mode === 'off' ? { curtain: 'off' } : undefined, {
    source: 'panel',
  });
}
