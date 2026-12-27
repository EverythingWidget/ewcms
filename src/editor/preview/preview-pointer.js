import { HEADER_MENU } from '../overlay/header-menu.js';
import { attachTableEdit } from './table-edit.js';

const ACTIVE = 'a, button, [role="button"], label, summary, input, select, textarea';
const IN_WIDGET = `[data-widget], [data-tw], ${HEADER_MENU}`;

export function createPointer({ bridge, overlay, clicks, widget = () => null, store = null }) {
  const { emit, edit } = bridge;
  let doc = null;
  let win = null;
  let down = null;
  let tableEdit = null;

  function pickedLinkAt(x, y) {
    const hit = doc.elementFromPoint?.(x, y);
    const body = hit?.closest?.('[data-edit-inline][data-edit-type="rich"]');
    if (!body) return null;
    const a = [...body.querySelectorAll('a')].find((el) => {
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });
    if (!a) return null;
    const own = body.closest('[data-tw], [data-widget]');
    const id = own?.dataset.tw || own?.dataset.widget;
    const moved = down && Math.hypot(x - down.x, y - down.y) > 4;
    return body && id && !moved ? { a, body } : null;
  }

  const pickField = (hit) => {
    emit('pick', hit, 'text');
    emit('textPick', hit.dataset.edit ?? hit.dataset.bound);
  };

  function attach(siteWin) {
    win = siteWin;
    doc = siteWin.document;
    tableEdit = store
      ? attachTableEdit({
          doc,
          store,
          clicks,
          startRich: (el, x, y) => edit.startRich(el, x, y),
        })
      : null;
    const ov = overlay.pointer;
    doc.documentElement.addEventListener('pointerleave', () => {
      emit('hover', null);
      ov.leave();
    });

    win.addEventListener(
      'click',
      (e) => {
        if (clicks() === 'visitor' || e.altKey) return;
        const t = e.target instanceof win.Element ? e.target : null;
        const open = doc.querySelector('[data-header][data-ed-open], [data-footer][data-ed-open]');
        if (open && !open.contains(t)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (t?.closest('[contenteditable]')) {
          if (t.closest('a, button')) e.preventDefault();
          if (edit.richEditing && e.detail === 1 && t.closest('a')) edit.linkBoxSoon();
          return;
        }
        if (tableEdit?.onClick(e)) return;
        const link = e.detail === 1 ? pickedLinkAt(e.clientX, e.clientY) : null;
        if (link) {
          e.preventDefault();
          e.stopPropagation();
          edit.startRich(link.body, e.clientX, e.clientY);
          edit.linkBoxSoon();
          return;
        }
        const hit = t?.closest('[data-edit], [data-bound]');
        if (!hit && !t?.closest(ACTIVE)) return;
        e.preventDefault();
        e.stopPropagation();
        if (hit && !hit.closest(IN_WIDGET)) pickField(hit);
      },
      true,
    );
    const altClass = (e) => doc.documentElement.classList.toggle('__ed-alt', !!e.altKey);
    for (const type of ['keydown', 'keyup', 'pointermove', 'pointerdown'])
      win.addEventListener(type, altClass, true);
    doc.addEventListener(
      'submit',
      (e) => {
        if (clicks() === 'visitor') return;
        e.preventDefault();
        e.stopPropagation();
      },
      true,
    );
    win.addEventListener(
      'pointerdown',
      (e) => {
        if (e.detail > 1) edit.cancelLinkBox();
        down = { x: e.clientX, y: e.clientY, widget: widget() };
      },
      true,
    );
    doc.addEventListener(
      'pointerdown',
      (e) => {
        edit.pointerdown(e);
        ov.down(e);
      },
      true,
    );
    doc.addEventListener('mousedown', ov.swallow, true);
    doc.addEventListener('click', ov.swallow, true);
    doc.addEventListener('pointerover', ov.over, true);
    doc.addEventListener('pointermove', ov.move, { capture: true, passive: true });
    doc.addEventListener(
      'dblclick',
      (e) => {
        textDblclick(e);
        ov.dblclick(e);
      },
      true,
    );
  }

  function textDblclick(e) {
    if (clicks() !== 'arrange' || e.altKey) return;
    const t = e.target instanceof win.Element ? e.target : null;
    const found = t?.closest('[data-edit], [data-bound]');
    const hit =
      found?.dataset.editType === 'rich' || !found
        ? found || edit.richOf(t?.closest('[data-tw], [data-widget]'))
        : found;
    if (!hit || hit.isContentEditable) return;
    e.preventDefault();
    e.stopPropagation();
    const inline = hit.dataset.editInline !== undefined && hit.dataset.bound === undefined;
    if (!inline) {
      if (!hit.closest(IN_WIDGET)) pickField(hit);
    } else if (hit.dataset.editType === 'rich') edit.startRich(hit, e.clientX, e.clientY);
    else edit.startEdit(hit, e.clientX, e.clientY);
  }

  return { attach };
}
