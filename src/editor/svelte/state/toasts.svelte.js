import { MOD } from '../../lib/format.js';

export const toasts = $state([]);
let ids = 0;

export function toast(
  text,
  { kind = 'info', timeout = 5000, files = [], note = '', link = null, action = null } = {},
) {
  const id = ++ids;
  toasts.push({ id, text, kind, files, note, link, action });
  if (timeout) setTimeout(() => dismiss(id), timeout);
}

export function dismiss(id) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) toasts.splice(i, 1);
}

export function undoToast(store, text) {
  const step = store.lastStep();
  if (!step) return;
  toast(text, {
    note: `(${MOD}+Z)`,
    timeout: 8000,
    action: { label: 'Undo', run: () => store.lastStep() === step && store.undo() },
  });
}
