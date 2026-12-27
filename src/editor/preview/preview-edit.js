import { splitEdit, words } from '../../render/helpers.js';
import { templateIdOf } from '../../render/content/files.js';
import { isShortcut } from '../keys.js';
import {
  isCaret,
  oneLineSelection,
  styleAfterReplace,
  posOf,
  readBody,
  renderEditing,
  select as selectAt,
  selectionOf,
} from './rich.js';
import {
  hasMark,
  htmlLines,
  insertLines,
  isStoredPlaceholder,
  lineLength,
  linkIn,
  linkRangeAt,
  plainLines,
  splitLine,
  oneLineBody,
  tidyRuns,
  toggleMark,
  unlist,
  autoList,
  typedProperty,
  typeOver,
} from '../../render/text.js';
import { bodyCell, cellBody } from '../../widgets/table/ops.js';
import { isDraftHref, isSafeHref } from '../../render/hrefs.js';
import { contentFromFiles } from '../../render/content/files.js';
import { getRoutes } from '../../render/content/routes.js';
import { keysOf } from '../../render/layout/bindings.js';
import {
  SAMPLE_ITEM,
  SAMPLE_SOURCE,
  sampleSource,
  templateOfPath,
} from '../../widgets/list/template-preview.js';

const setsOf = (content) =>
  Object.fromEntries(
    Object.entries(content.sources || {})
      .filter(([, list]) => Array.isArray(list))
      .map(([set, list]) => [
        set,
        { ids: list.map((it) => it?.id).filter(Boolean), keys: [...(keysOf(content, set) || [])] },
      ]),
  );

const namesOf = (keys, item, items) => [
  ...new Set([...(keys || []), ...Object.keys(item || {}), ...(items ? ['items'] : [])]),
];

function templateItem(content, id) {
  const tpl = content.templates?.[id];
  const from = sampleSource(content, tpl);
  const first = from && content.sources[from].find((it) => typeof it?.id === 'string');
  const sources = from
    ? content.sources
    : { ...content.sources, [SAMPLE_SOURCE]: [{ ...SAMPLE_ITEM }] };
  const source = from || SAMPLE_SOURCE;
  const item = sources[source].find((it) => it?.id === (from ? first.id : SAMPLE_ITEM.id)) ?? null;
  const own = item && typeof item === 'object' ? item : {};
  const keys = new Set([
    ...(keysOf({ ...content, sources }, source) || []),
    'number',
    'back',
    'credit',
    'creditUrl',
  ]);
  return {
    names: namesOf(keys, { number: '', back: '', ...own }, [item]),
    sets: setsOf({ sources }),
  };
}

function tokenScopeOf(files, path, el) {
  if (!files || typeof files !== 'object') return null;
  const content = contentFromFiles(files);
  const tpl = templateOfPath(path || '');
  if (el.closest('[data-tw]') && tpl) return templateItem(content, tpl);
  const route = getRoutes(content, { unbuilt: true }).find((r) => r.path === path);
  const item = route?.album ?? null;
  const source = item ? (route?.source ?? null) : null;
  return { names: namesOf(keysOf(content, source), item), sets: setsOf(content) };
}

const LINK_BOX_WAIT = 300;

export function createEdit({ store, emit, clicks, reveal, markApplied, beforeEdit = () => false }) {
  let doc = null;
  let win = null;
  let plaintext = true;
  let rich = null;
  let richSel = null;

  function endRich() {
    if (!rich) return;
    const { el } = rich;
    rich.hold = false;
    finishRich();
    el.blur();
  }
  function releaseRich(target) {
    if (!rich) return;
    rich.hold = false;
    if (!(target && rich.el.contains(target))) endRich();
  }
  const asBody = (file, ptr, cell) => {
    const raw = store.get(file, ptr);
    return cell ? (Array.isArray(raw) ? cellBody(raw) : raw) : raw;
  };
  function richApply(fn, fallback = null) {
    const target = rich || fallback;
    if (!target) return;
    const cell = !!(rich?.cell || fallback?.cell);
    const body = structuredClone(asBody(target.file, target.ptr, cell));
    const sel = rich ? selectionOf(rich.el, win) || richSel : null;
    const out = fn(body, sel);
    if (!out?.body) return;
    if (rich) {
      rich.el.focus({ preventScroll: true });
      renderLines(out.body);
      writeRich(out.body);
      const next = out.sel || sel;
      if (next) selectAt(rich.el, win, next);
      richSel = next;
      emit('rich', richState());
    } else
      store.set(target.file, target.ptr, cell ? tidyRuns(bodyCell(out.body)) : out.body, {
        source: 'panel',
        structure: true,
      });
  }
  function selectLink() {
    if (!rich) return false;
    const sel = selectionOf(rich.el, win) || richSel;
    const r = sel && linkRangeAt(asBody(rich.file, rich.ptr, rich.cell), sel.to);
    if (!r) return false;
    selectAt(rich.el, win, r);
    richSel = r;
    emit('rich', richState());
    return true;
  }
  function holdRich(on) {
    if (rich) rich.hold = !!on;
    if (!on && rich && doc.activeElement !== rich.el) {
      rich.el.focus({ preventScroll: true });
      if (richSel) selectAt(rich.el, win, richSel);
    }
  }
  function editWidget(id, typed = '') {
    const el = richOf(
      doc?.querySelector(`[data-tw="${CSS.escape(id)}"]`) ||
        doc?.querySelector(`[data-widget="${CSS.escape(id)}"]`),
    );
    if (!el) return false;
    startRich(el);
    if (typed) doc.execCommand('insertText', false, typed);
    return true;
  }

  function startEdit(el, x, y) {
    el = settled(el);
    if (!el) return;
    el.setAttribute('contenteditable', plaintext ? 'plaintext-only' : 'true');
    el.setAttribute('spellcheck', 'true');
    el.closest('a')?.setAttribute('draggable', 'false');
    el.focus({ preventScroll: true });
    const range = x === undefined ? null : doc.caretRangeFromPoint?.(x, y);
    if (range && el.contains(range.startContainer)) {
      const sel = win.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }
  function endEdit(el) {
    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');
    el.classList.remove('__ed-invalid');
  }
  const endEdits = () => {
    if (rich) finishRich();
    doc?.querySelectorAll('[data-edit-inline][contenteditable]').forEach(endEdit);
  };

  function pastedLines(data, w) {
    const htmlText = data.getData('text/html');
    if (htmlText) {
      const parsed = new w.DOMParser().parseFromString(htmlText, 'text/html');
      const lines = htmlLines(parsed.body, (h) => isSafeHref(h) && !isDraftHref(h));
      if (lines.length) return lines;
    }
    return plainLines(data.getData('text/plain'));
  }

  function richState() {
    if (!rich) return null;
    const body = asBody(rich.file, rich.ptr, rich.cell);
    const sel = (doc && selectionOf(rich.el, win)) || richSel;
    const caret = sel?.to || { line: 0, at: 0 };
    const range = sel && !isCaret(sel);
    return {
      widget: rich.widget,
      edit: rich.edit,
      file: rich.file,
      ptr: rich.ptr,
      cell: !!rich.cell,
      row: rich.row,
      col: rich.col,
      style: body[caret.line]?.style || 'paragraph',
      list: body[caret.line]?.list || '',
      fit: body[caret.line]?.fit === true,
      line: caret.line,
      selected: !!range,
      bold: range ? hasMark(body, sel.from, sel.to, 'b') : false,
      italic: range ? hasMark(body, sel.from, sel.to, 'i') : false,
      link: range ? linkIn(body, sel.from, sel.to) : sel ? caretLink(body, sel.to) : null,
    };
  }

  function caretLink(body, at) {
    const r = linkRangeAt(body, at);
    return r ? linkIn(body, r.from, r.to) : null;
  }

  function renderLines(body) {
    renderEditing(rich.el, body, rich.tokens);
  }

  function writeRich(body) {
    const next = rich.cell
      ? tidyRuns(bodyCell(body))
      : templateIdOf(rich.file)
        ? oneLineBody(body)
        : body;
    if (next !== body && !rich.cell) renderLines(next);
    store.set(rich.file, rich.ptr, next, {
      key: `text:${rich.edit}`,
      source: rich.el,
      structure: true,
    });
  }

  let linkBoxTimer = 0;
  function linkBoxSoon() {
    clearTimeout(linkBoxTimer);
    linkBoxTimer = setTimeout(() => {
      if (!rich) return;
      const s = selectionOf(rich.el, win);
      if (!s || !isCaret(s) || !linkRangeAt(asBody(rich.file, rich.ptr, rich.cell), s.to)) return;
      richSel = s;
      emit('rich', richState());
      emit('richLink');
    }, LINK_BOX_WAIT);
  }

  function settled(el) {
    if (!beforeEdit() || el.isConnected) return el;
    const edit = el.dataset.edit;
    return (edit && doc?.querySelector(`[data-edit="${CSS.escape(edit)}"]`)) || null;
  }

  const richOf = (w) => (w?.matches?.('[data-edit-inline][data-edit-type="rich"]') ? w : w?.querySelector('[data-edit-inline][data-edit-type="rich"]') || null);

  function startRich(el, x, y) {
    if (rich?.el === el) return;
    el = settled(el);
    if (!el) return;
    if (rich) finishRich();
    const edit = el.dataset.edit;
    const { file, ptr } = splitEdit(edit);
    const cell = el.hasAttribute('data-table-cell');
    const body = asBody(file, ptr, cell);
    if (!Array.isArray(body)) return;
    const range = x === undefined ? null : doc.caretRangeFromPoint?.(x, y);
    const at =
      range && el.contains(range.startContainer)
        ? posOf(el, range.startContainer, range.startOffset)
        : null;
    rich = {
      el,
      edit,
      file,
      ptr,
      widget:
        el.closest('[data-tw]')?.dataset.tw || el.closest('[data-widget]')?.dataset.widget || '',
      cell,
      row: cell ? Number(el.dataset.row) : null,
      col: cell ? Number(el.dataset.col) : null,
      hold: false,
      tokens: tokenScopeOf(store.current, win?.location?.pathname, el),
    };
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'true');
    renderLines(body);
    el.focus({ preventScroll: true });
    const end = { line: body.length - 1, at: lineLength(body.at(-1)) };
    richSel = isStoredPlaceholder(body)
      ? { from: { line: 0, at: 0 }, to: end }
      : at
        ? { from: at, to: at }
        : { from: end, to: end };
    selectAt(el, win, richSel);
    rich.caretLine = isCaret(richSel) ? richSel.to.line : null;
    rich.mouseSel = false;
    emit('pick', el, 'text');
    emit('rich', richState());
  }

  function finishRich() {
    const { el, edit } = rich;
    rich = null;
    richSel = null;
    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');
    emit('rich', null);
    emit('richDone', edit);
  }

  function richKey(e) {
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      rich.el.blur();
      return true;
    }
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      doc.execCommand('insertLineBreak');
      return true;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (rich.cell) return true;
      if (templateIdOf(rich.file)) {
        const sel = selectionOf(rich.el, win);
        const body = store.get(rich.file, rich.ptr) || [];
        if (sel && isCaret(sel) && !lineLength(body[sel.to.line]) && body[sel.to.line]?.list) {
          richApply((b) => ({ body: unlist(b, sel.to.line), sel }));
        }
        return true;
      }
      const s = selectionOf(rich.el, win);
      if (s && !isCaret(s)) doc.execCommand('delete');
      const sel = selectionOf(rich.el, win);
      if (!sel) return true;
      richApply((body) => {
        const line = body[sel.to.line];
        const ends = line?.list && !lineLength(line);
        const next = ends ? { line: sel.to.line, at: 0 } : { line: sel.to.line + 1, at: 0 };
        return { body: splitLine(body, sel.to), sel: { from: next, to: next } };
      });
      return true;
    }
    if (e.key === 'Backspace' && !mod && !e.altKey) {
      const sel = selectionOf(rich.el, win);
      const body = asBody(rich.file, rich.ptr, rich.cell);
      if (sel && isCaret(sel) && sel.to.at === 0 && body[sel.to.line]?.list) {
        e.preventDefault();
        richApply((b) => ({ body: unlist(b, sel.to.line), sel }));
        return true;
      }
    }
    if (mod && !e.altKey && (k === 'b' || k === 'i')) {
      e.preventDefault();
      e.stopPropagation();
      richApply((body, sel) =>
        sel && !isCaret(sel) ? { body: toggleMark(body, sel.from, sel.to, k) } : null,
      );
      return true;
    }
    if (mod && !e.altKey && !e.shiftKey && k === 'a') {
      // the browser selects the whole Text; the line the caret (a selection's moving end) was on
      // gives the style when typing replaces everything
      const s = selectionOf(rich.el, win) || richSel;
      rich.caretLine = s ? s.to.line : rich.caretLine;
      rich.mouseSel = false;
      return false;
    }
    if (mod && !e.altKey && k === 'k') {
      e.preventDefault();
      e.stopPropagation();
      const inLink =
        richSel &&
        isCaret(richSel) &&
        linkRangeAt(asBody(rich.file, rich.ptr, rich.cell), richSel.to);
      if (richSel && (!isCaret(richSel) || inLink)) emit('richLink');
      return true;
    }
    return false;
  }

  function readValue(el) {
    const type = el.dataset.editType || 'text';
    if (type === 'multiline') return el.innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
    if (type === 'words') {
      const text = el.textContent.replace(/\s+/g, ' ').trim();
      return text || undefined;
    }
    const text = el.textContent.replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' ');
    if (type === 'number') {
      const n = Number(text.trim());
      return text.trim() !== '' && Number.isFinite(n) ? n : undefined;
    }
    return text;
  }

  function pointerdown(e) {
    if (rich?.hold && !rich.el.contains(e.target)) endRich();
  }

  function attach() {
    const probe = doc.createElement('div');
    try {
      probe.contentEditable = 'plaintext-only';
    } catch {
      /* unsupported */
    }
    plaintext = probe.contentEditable === 'plaintext-only';

    doc.addEventListener('focusin', (e) => {
      const el = e.target.closest?.('[data-edit-inline]');
      if (clicks() !== 'arrange' || !el) return;
      if (el.dataset.editType === 'words') {
        const { file, ptr } = splitEdit(el.dataset.edit);
        el.textContent = String(store.get(file, ptr) ?? el.textContent.replace(/\s+/g, ' ').trim());
        const sel = win.getSelection();
        sel.selectAllChildren(el);
        sel.collapseToEnd();
      }
      emit('pick', el, 'text');
      emit('textPick', el.dataset.edit);
      win.requestAnimationFrame(() => el.isConnected && reveal(el));
    });

    doc.addEventListener('focusout', (e) => {
      if (rich && e.target === rich.el) {
        if (!rich.hold) finishRich();
        return;
      }
      const edited = e.target.closest?.('[data-edit-inline][contenteditable]');
      if (edited) endEdit(edited);
      const el = e.target.closest?.('[data-edit-type="words"]');
      if (!el) return;
      const { file, ptr } = splitEdit(el.dataset.edit);
      const value = store.get(file, ptr);
      if (value === undefined || value === null) return;
      el.classList.remove('__ed-invalid');
      el.innerHTML = words(value);
      markApplied(el, value);
    });

    doc.addEventListener('input', (e) => {
      if (rich && rich.el.contains(e.target)) {
        const body = readBody(rich.el);
        const sel = selectionOf(rich.el, win);
        const auto =
          !rich.cell && sel && isCaret(sel)
            ? autoList(body, sel.to) || (e.data === '}' && typedProperty(body, sel.to)) || null
            : null;
        writeRich(body);
        if (auto) {
          richApply(() => ({ body: auto.body, sel: { from: auto.at, to: auto.at } }));
          return;
        }
        richSel = sel || richSel;
        emit('rich', richState());
        return;
      }
      const el = e.target.closest?.('[data-edit-inline]');
      if (clicks() !== 'arrange' || !el) return;
      const value = readValue(el);
      el.classList.toggle('__ed-invalid', value === undefined);
      if (value === undefined) return;
      const { file, ptr } = splitEdit(el.dataset.edit);
      store.set(file, ptr, value, { key: `text:${el.dataset.edit}`, source: el });
    });

    doc.addEventListener(
      'keydown',
      (e) => {
        if (rich && rich.el.contains(e.target)) {
          if (richKey(e)) return;
          if (isShortcut(e)) {
            e.preventDefault();
            emit('key', e);
          }
          e.stopPropagation();
          return;
        }
        const el = e.target.closest?.('[contenteditable][data-edit-inline]');
        if (el) {
          if (e.key === 'Enter' && el.dataset.editType !== 'multiline') {
            e.preventDefault();
            el.blur();
            return;
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            doc.execCommand('insertLineBreak');
            return;
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            el.blur();
            return;
          }
          e.stopPropagation();
        }
        if (isShortcut(e)) {
          emit('key', e);
          e.preventDefault();
        }
      },
      true,
    );
    doc.addEventListener(
      'paste',
      (e) => {
        if (!rich || !rich.el.contains(e.target)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const lines = pastedLines(e.clipboardData, win);
        richApply((body, sel) => {
          if (!sel) return null;
          const out = insertLines(body, sel.from, sel.to, lines);
          return { body: out.body, sel: { from: out.at, to: out.at } };
        });
      },
      true,
    );
    doc.addEventListener(
      'beforeinput',
      (e) => {
        if (!rich || !rich.el.contains(e.target) || e.inputType !== 'insertText' || !e.data) return;
        const sel = selectionOf(rich.el, win);
        if (!sel || sel.from.line === sel.to.line) return;
        e.preventDefault();
        richApply((body, at) => {
          const out = typeOver(body, (at || sel).from, (at || sel).to, e.data);
          if (!out) return null;
          const caretLine = rich.mouseSel ? null : rich.caretLine;
          const styled = styleAfterReplace(body, out.body, out.at.line, caretLine);
          return { body: styled, sel: { from: out.at, to: out.at } };
        });
      },
      true,
    );
    doc.addEventListener('mousedown', (e) => {
      if (rich && rich.el.contains(e.target)) rich.mouseDown = true;
    });
    doc.addEventListener('mouseup', (e) => {
      if (rich?.mouseDown) {
        rich.mouseDown = false;
        const s = selectionOf(rich.el, win);
        // dragged (or shift-clicked) across lines with the mouse: no caret line to keep
        if (s && s.from.line !== s.to.line) rich.mouseSel = true;
      }
      if (!rich || e.detail !== 3 || !rich.el.contains(e.target)) return;
      const one = oneLineSelection(
        selectionOf(rich.el, win),
        asBody(rich.file, rich.ptr, rich.cell),
      );
      if (!one) return;
      selectAt(rich.el, win, one);
      richSel = one;
      emit('rich', richState());
    });
    doc.addEventListener('selectionchange', () => {
      if (!rich) return;
      const s = selectionOf(rich.el, win);
      if (s) richSel = s;
      if (s && isCaret(s)) {
        rich.caretLine = s.to.line;
        rich.mouseSel = false;
      }
      emit('rich', richState());
    });

    if (!plaintext) {
      doc.addEventListener('paste', (e) => {
        if (!e.target.closest?.('[contenteditable][data-edit-inline]')) return;
        e.preventDefault();
        doc.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
      });
    }
  }

  return {
    connect(siteDoc, siteWin) {
      rich = null;
      richSel = null;
      doc = siteDoc;
      win = siteWin;
    },
    lost() {
      win = null;
    },
    attach,
    get rich() {
      return richState();
    },
    get richEditing() {
      return !!rich;
    },
    endRich,
    releaseRich,
    richApply,
    selectLink,
    holdRich,
    editWidget,
    endEdits,
    startEdit,
    startRich,
    richOf,
    linkBoxSoon,
    cancelLinkBox: () => clearTimeout(linkBoxTimer),
    pointerdown,
  };
}
