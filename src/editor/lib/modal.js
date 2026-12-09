export function closeOnOutsideClick(dialog) {
  const close = (e) => e.target === dialog && dialog.close();
  dialog.addEventListener('click', close);
  return () => dialog.removeEventListener('click', close);
}
