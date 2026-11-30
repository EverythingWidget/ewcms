/**
 * One undo step for a colour-picker session: hold while the popover is open, release
 * when it closes, unmounts, or the key changes (ColorPickerPopover's $effect cleanup).
 */
export function bindColorHold(store, open, holdKey) {
  const on = !!(open && store && holdKey);
  if (on) store.hold(holdKey);
  return () => {
    if (on) store.release();
  };
}
