export function bindColorHold(store, open, holdKey) {
  const on = !!(open && store && holdKey);
  if (on) store.hold(holdKey);
  return () => {
    if (on) store.release();
  };
}
