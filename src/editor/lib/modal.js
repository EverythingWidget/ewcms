/**
 * A click outside a modal <dialog>'s box closes it: {@attach closeOnOutsideClick}. A click on the
 * backdrop (outside the box) lands on the dialog itself (Esc closes a modal dialog by itself).
 */
export function closeOnOutsideClick(dialog) {
  const close = (e) => e.target === dialog && dialog.close();
  dialog.addEventListener('click', close);
  return () => dialog.removeEventListener('click', close);
}
