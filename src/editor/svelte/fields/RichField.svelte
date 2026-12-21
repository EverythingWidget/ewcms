<script>
  import { tick } from 'svelte';
  import Select from '../controls/Select.svelte';
  import {
    LINE_STYLES,
    MAX_INDENT,
    autoList,
    clearFormatting,
    hasMark,
    htmlLines,
    indentList,
    indentOf,
    insertLines,
    lineLength,
    linkIn,
    linkRangeAt,
    plainLines,
    quoteOf,
    setLink,
    setStyle,
    splitLine,
    tidyBody,
    toggleList,
    toggleMark,
    toggleQuote,
    unlist,
  } from '../../../render/text.js';
  import { isSafeHref } from '../../../render/hrefs.js';
  import { isCaret, readBody, renderEditing, select, selectionOf } from '../../preview/rich.js';

  let {
    id = undefined,
    value = [],
    label = 'Rich text',
    onfocus = undefined,
    onvalue = undefined,
  } = $props();

  let editorEl = $state();
  let linkInputEl = $state();
  let sel = $state({ from: { line: 0, at: 0 }, to: { line: 0, at: 0 } });
  let savedSel = $state(null);
  let linkOpen = $state(false);
  let linkHref = $state('');
  let linkError = $state(false);
  let lastJson = '';

  const normalize = (v) =>
    Array.isArray(v) && v.length ? tidyBody(v) : [{ style: 'paragraph', text: [] }];

  const STYLE_OPTIONS = LINE_STYLES.map(([k, name]) => ({ value: k, label: name }));
  let body = $state([{ style: 'paragraph', text: [] }]);

  const orderedSel = $derived.by(() => {
    const a = sel?.from || { line: 0, at: 0 };
    const b = sel?.to || a;
    return a.line < b.line || (a.line === b.line && a.at <= b.at)
      ? { from: a, to: b }
      : { from: b, to: a };
  });

  const activeLine = $derived(body[orderedSel.from.line] || body[0]);
  const activeStyle = $derived(activeLine?.style || 'paragraph');
  const activeList = $derived(activeLine?.list || '');
  const activeIndent = $derived(indentOf(activeLine));
  const activeQuote = $derived(quoteOf(activeLine));
  const hasRange = $derived(!isCaret(orderedSel));
  const activeBold = $derived(hasRange && hasMark(body, orderedSel.from, orderedSel.to, 'b'));
  const activeItalic = $derived(hasRange && hasMark(body, orderedSel.from, orderedSel.to, 'i'));
  const activeStrike = $derived(hasRange && hasMark(body, orderedSel.from, orderedSel.to, 's'));
  const activeLink = $derived(
    hasRange
      ? !!linkIn(body, orderedSel.from, orderedSel.to)
      : !!linkRangeAt(body, orderedSel.from),
  );
  const canOutdent = $derived(!!activeList && activeIndent > 0);
  const canIndent = $derived(!!activeList && activeIndent < MAX_INDENT);

  $effect(() => {
    const incoming = normalize(value);
    const json = JSON.stringify(incoming);
    if (json === lastJson && editorEl?.childNodes.length) return;
    body = incoming;
    lastJson = json;
    if (editorEl) renderEditing(editorEl, incoming);
  });

  function syncSelection() {
    if (!editorEl) return;
    const win = editorEl.ownerDocument?.defaultView;
    const s = win ? selectionOf(editorEl, win) : null;
    if (s) sel = s;
  }

  function commit(next, nextSel = null, rerender = true) {
    const clean = normalize(next);
    body = clean;
    lastJson = JSON.stringify(clean);
    if (rerender && editorEl) {
      renderEditing(editorEl, clean);
      const win = editorEl.ownerDocument?.defaultView;
      if (win && nextSel) {
        select(editorEl, win, nextSel);
        sel = nextSel;
      }
    }
    onvalue?.(clean);
  }

  function onInput() {
    if (!editorEl) return;
    const next = readBody(editorEl);
    syncSelection();
    const auto = isCaret(sel) ? autoList(next, sel.from) : null;
    if (auto) {
      commit(auto.body, { from: auto.at, to: auto.at }, true);
      return;
    }
    commit(next, null, false);
  }

  function onKeyDown(e) {
    syncSelection();
    const mod = e.metaKey || e.ctrlKey;
    if (mod && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        runMark('b');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        runMark('i');
        return;
      }
      if (k === 'x' && e.shiftKey) {
        e.preventDefault();
        runMark('s');
        return;
      }
      if (k === 'k') {
        e.preventDefault();
        openLinkBar();
        return;
      }
    }
    if (e.key === 'Tab' && activeList) {
      e.preventDefault();
      runIndent(e.shiftKey ? -1 : 1);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const s = orderedSel;
      const line = body[s.from.line];
      const wasEmptyBlock =
        isCaret(s) && line && !lineLength(line) && (line.list || quoteOf(line));
      const next = splitLine(body, s.from);
      const target = wasEmptyBlock
        ? { line: s.from.line, at: 0 }
        : { line: Math.min(s.from.line + 1, next.length - 1), at: 0 };
      commit(next, { from: target, to: target }, true);
      return;
    }
    if (e.key === 'Backspace' && isCaret(orderedSel) && orderedSel.from.at === 0) {
      const line = body[orderedSel.from.line];
      if (line?.list) {
        e.preventDefault();
        const next =
          indentOf(line) > 0
            ? indentList(body, orderedSel.from, orderedSel.to, -1)
            : unlist(body, orderedSel.from.line);
        commit(next, orderedSel, true);
        return;
      }
      if (quoteOf(line)) {
        e.preventDefault();
        const next = toggleQuote(body, orderedSel.from, orderedSel.to);
        commit(next, orderedSel, true);
      }
    }
  }

  function onPaste(e) {
    e.preventDefault();
    syncSelection();
    const dt = e.clipboardData;
    const html = dt?.getData('text/html') || '';
    const plain = dt?.getData('text/plain') || '';
    let lines = [];
    if (html && editorEl?.ownerDocument) {
      const box = editorEl.ownerDocument.createElement('div');
      box.innerHTML = html;
      lines = htmlLines(box, isSafeHref);
    }
    if (!lines.length && plain) lines = plainLines(plain);
    if (!lines.length) return;
    const res = insertLines(body, orderedSel.from, orderedSel.to, lines);
    commit(res.body, { from: res.at, to: res.at }, true);
  }

  function runStyle(style) {
    const next = setStyle(body, orderedSel.from.line, style);
    commit(next, orderedSel, true);
    editorEl?.focus();
  }

  function runMark(mark) {
    if (isCaret(orderedSel)) return;
    const next = toggleMark(body, orderedSel.from, orderedSel.to, mark);
    commit(next, orderedSel, true);
    editorEl?.focus();
  }

  function runList(kind) {
    const next = toggleList(body, orderedSel.from, orderedSel.to, kind);
    commit(next, orderedSel, true);
    editorEl?.focus();
  }

  function runIndent(delta) {
    const next = indentList(body, orderedSel.from, orderedSel.to, delta);
    commit(next, orderedSel, true);
    editorEl?.focus();
  }

  function runQuote() {
    const next = toggleQuote(body, orderedSel.from, orderedSel.to);
    commit(next, orderedSel, true);
    editorEl?.focus();
  }

  function runClear() {
    const next = clearFormatting(body, orderedSel.from, orderedSel.to);
    commit(next, orderedSel, true);
    editorEl?.focus();
  }

  async function openLinkBar() {
    syncSelection();
    if (linkOpen) {
      closeLinkBar();
      return;
    }
    const existingRange = isCaret(orderedSel) ? linkRangeAt(body, orderedSel.from) : null;
    const target = existingRange || orderedSel;
    savedSel = target;
    const cur = linkIn(body, target.from, target.to);
    linkHref = cur?.href || '';
    linkError = false;
    linkOpen = true;
    await tick();
    linkInputEl?.focus();
    linkInputEl?.select();
  }

  function closeLinkBar() {
    linkOpen = false;
    linkError = false;
    if (editorEl && savedSel) {
      editorEl.focus();
      const win = editorEl.ownerDocument?.defaultView;
      if (win) select(editorEl, win, savedSel);
    }
  }

  function normalizeHref(raw) {
    const s = raw.trim();
    if (!s) return '';
    if (isSafeHref(s)) return s;
    const prefixed = `https://${s}`;
    return isSafeHref(prefixed) ? prefixed : '';
  }

  function applyLink() {
    const target = savedSel || orderedSel;
    const raw = linkHref.trim();
    if (!raw) {
      removeLink();
      return;
    }
    const href = normalizeHref(raw);
    if (!href) {
      linkError = true;
      return;
    }
    const next = setLink(body, target.from, target.to, { href });
    linkOpen = false;
    linkError = false;
    commit(next, target, true);
    editorEl?.focus();
  }

  function removeLink() {
    const target = savedSel || orderedSel;
    const next = setLink(body, target.from, target.to, null);
    linkOpen = false;
    linkError = false;
    commit(next, target, true);
    editorEl?.focus();
  }

  function onLinkKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyLink();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeLinkBar();
    }
  }

  const keepFocus = (e) => e.preventDefault();
</script>

<div class="rich-field">
  <div class="rich-field__bar" role="toolbar" aria-label="{label} formatting">
    <span class="rich-field__style">
      <Select
        compact
        aria-label="Text style"
        value={activeStyle}
        options={STYLE_OPTIONS}
        onchange={runStyle}
      >
        {#snippet selected(opt)}
          <i class="fa-solid fa-heading rich-field__style-icon" aria-hidden="true"></i>
          <span>{opt?.label || 'Paragraph'}</span>
        {/snippet}
      </Select>
    </span>

    <span class="rich-field__sep" aria-hidden="true"></span>

    <button
      type="button"
      class={['rich-field__btn', activeBold && 'is-active']}
      aria-label="Bold"
      aria-pressed={activeBold}
      title="Bold"
      onmousedown={keepFocus}
      onclick={() => runMark('b')}
    >
      <i class="fa-solid fa-bold" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class={['rich-field__btn', activeItalic && 'is-active']}
      aria-label="Italic"
      aria-pressed={activeItalic}
      title="Italic"
      onmousedown={keepFocus}
      onclick={() => runMark('i')}
    >
      <i class="fa-solid fa-italic" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class={['rich-field__btn', activeStrike && 'is-active']}
      aria-label="Strikethrough"
      aria-pressed={activeStrike}
      title="Strikethrough"
      onmousedown={keepFocus}
      onclick={() => runMark('s')}
    >
      <i class="fa-solid fa-strikethrough" aria-hidden="true"></i>
    </button>

    <span class="rich-field__sep" aria-hidden="true"></span>

    <button
      type="button"
      class={['rich-field__btn', (linkOpen || activeLink) && 'is-active']}
      aria-label="Link"
      aria-pressed={linkOpen || activeLink}
      title="Link"
      onmousedown={keepFocus}
      onclick={openLinkBar}
    >
      <i class="fa-solid fa-link" aria-hidden="true"></i>
    </button>

    <span class="rich-field__sep" aria-hidden="true"></span>

    <button
      type="button"
      class={['rich-field__btn', activeList === 'bullet' && 'is-active']}
      aria-label="Bullet list"
      aria-pressed={activeList === 'bullet'}
      title="Bullet list"
      onmousedown={keepFocus}
      onclick={() => runList('bullet')}
    >
      <i class="fa-solid fa-list-ul" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class={['rich-field__btn', activeList === 'number' && 'is-active']}
      aria-label="Numbered list"
      aria-pressed={activeList === 'number'}
      title="Numbered list"
      onmousedown={keepFocus}
      onclick={() => runList('number')}
    >
      <i class="fa-solid fa-list-ol" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class="rich-field__btn"
      aria-label="Outdent"
      title="Outdent"
      disabled={!canOutdent}
      onmousedown={keepFocus}
      onclick={() => runIndent(-1)}
    >
      <i class="fa-solid fa-outdent" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class="rich-field__btn"
      aria-label="Indent"
      title="Indent"
      disabled={!canIndent}
      onmousedown={keepFocus}
      onclick={() => runIndent(1)}
    >
      <i class="fa-solid fa-indent" aria-hidden="true"></i>
    </button>

    <span class="rich-field__sep" aria-hidden="true"></span>

    <button
      type="button"
      class={['rich-field__btn', activeQuote && 'is-active']}
      aria-label="Blockquote"
      aria-pressed={activeQuote}
      title="Blockquote"
      onmousedown={keepFocus}
      onclick={runQuote}
    >
      <i class="fa-solid fa-quote-left" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class="rich-field__btn"
      aria-label="Clear formatting"
      title="Clear formatting"
      onmousedown={keepFocus}
      onclick={runClear}
    >
      <i class="fa-solid fa-eraser" aria-hidden="true"></i>
    </button>
  </div>

  {#if linkOpen}
    <div class="rich-field__link">
      <i class="fa-solid fa-link rich-field__link-icon" aria-hidden="true"></i>
      <input
        bind:this={linkInputEl}
        type="url"
        class={['rich-field__link-input', linkError && 'is-invalid']}
        aria-label="Link URL"
        placeholder="https://example.com"
        bind:value={linkHref}
        oninput={() => (linkError = false)}
        onkeydown={onLinkKeyDown}
      />
      <button type="button" class="rich-field__link-apply" onclick={applyLink}>Apply</button>
      <button
        type="button"
        class="rich-field__btn"
        aria-label="Remove link"
        title="Remove link"
        onclick={removeLink}
      >
        <i class="fa-solid fa-link-slash" aria-hidden="true"></i>
      </button>
    </div>
  {/if}

  <div
    bind:this={editorEl}
    {id}
    class="rich-field__body field__input"
    contenteditable="true"
    role="textbox"
    tabindex="0"
    aria-multiline="true"
    aria-label={label}
    onfocus={() => {
      syncSelection();
      onfocus?.();
    }}
    oninput={onInput}
    onkeydown={onKeyDown}
    onkeyup={syncSelection}
    onmouseup={syncSelection}
    onpaste={onPaste}
  ></div>
</div>

<style lang="scss">
  .rich-field {
    border-radius: var(--radius-md);
    background: var(--field-bg);
    box-shadow: inset 0 0 0 1px var(--white-a08);
    overflow: hidden;
    transition: box-shadow var(--dur-fast);

    &:focus-within {
      box-shadow: var(--focus-ring);
    }
  }

  .rich-field__bar {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    height: 36px;
    padding: 0 var(--space-2);
    background: var(--c-surface-3);
    border-bottom: 1px solid var(--white-a08);
    overflow-x: auto;
  }

  .rich-field__style {
    flex: none;
    display: inline-flex;
    align-items: center;

    :global(.select__btn) {
      height: 28px;
      padding: 0 var(--space-2);
      gap: var(--space-1);
      border-radius: var(--radius-sm);
      background: transparent;
      box-shadow: none;
    }

    :global(.select__btn:hover) {
      background: var(--c-fill-active);
    }

    :global(.select__val) {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }
  }

  .rich-field__style-icon {
    font-size: var(--fs-sm);
    color: var(--c-text-dim);
  }

  .rich-field__sep {
    flex: none;
    height: 16px;
    border-left: 1px solid var(--white-a12);
    margin: 0 var(--space-1);
  }

  .rich-field__btn {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--c-text-soft);
    font-size: var(--fs-base);
    cursor: pointer;
    transition:
      background var(--dur-fast),
      color var(--dur-fast);

    &:hover:not(:disabled) {
      background: var(--c-fill-active);
      color: var(--c-text);
    }

    &:disabled {
      opacity: var(--o-disabled);
      cursor: not-allowed;
    }

    &.is-active {
      background: var(--c-text);
      color: var(--c-on-light);
    }
  }

  .rich-field__link {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: 40px;
    padding: 0 var(--space-2);
    background: var(--c-surface-2);
    border-bottom: 1px solid var(--white-a08);
  }

  .rich-field__link-icon {
    flex: none;
    font-size: var(--fs-sm);
    color: var(--c-text-dim);
  }

  .rich-field__link-input {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: var(--field-bg);
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    outline: none;

    &:focus {
      box-shadow: var(--focus-ring);
    }

    &.is-invalid {
      box-shadow: inset 0 0 0 1px var(--c-error);
    }
  }

  .rich-field__link-apply {
    flex: none;
    height: 28px;
    padding: 0 var(--space-3);
    border: 0;
    border-radius: var(--radius-sm);
    background: var(--c-text);
    color: var(--c-on-light);
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    cursor: pointer;
  }

  .rich-field__body {
    min-height: 160px;
    max-height: 320px;
    overflow-y: auto;
    padding: var(--space-3) var(--space-4);
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    color: var(--c-text);
    font-size: var(--fs-md);
    line-height: var(--lh-20);
    outline: none;
    scrollbar-width: thin;

    &::-webkit-scrollbar {
      width: 8px;
    }

    &::-webkit-scrollbar-thumb {
      background: var(--white-a12);
      border-radius: var(--radius-sm);
    }

    :global(.ts) {
      margin: 0 0 var(--space-2);
    }

    :global(.ts:last-child) {
      margin-bottom: 0;
    }

    :global(.ts--title) {
      font-size: var(--fs-2xl);
      line-height: var(--lh-24);
      font-weight: var(--fw-semibold);
    }

    :global(.ts--heading) {
      font-size: var(--fs-xl);
      line-height: var(--lh-24);
      font-weight: var(--fw-semibold);
    }

    :global(.ts--subheading) {
      font-size: var(--fs-lg);
      line-height: var(--lh-20);
      font-weight: var(--fw-medium);
    }

    :global(.ts--statement) {
      font-size: var(--fs-lg);
      line-height: var(--lh-20);
    }

    :global(.ts--label) {
      font-size: var(--fs-sm);
      letter-spacing: var(--ls-08);
      text-transform: uppercase;
      color: var(--c-text-dim);
    }

    :global(.ts--small) {
      font-size: var(--fs-base);
      color: var(--c-text-dim);
    }

    :global(a) {
      color: var(--c-link);
      text-decoration: underline;
    }

    :global(s) {
      text-decoration: line-through;
    }

    :global([data-quote]) {
      padding-left: var(--space-3);
      border-left: 2px solid var(--c-text-quiet);
      color: var(--c-text-soft);
    }

    :global([data-list]) {
      position: relative;
      padding-left: var(--space-5);
      counter-reset: none;
    }

    :global([data-list='bullet']::before) {
      content: '•';
      position: absolute;
      left: var(--space-2);
      color: var(--c-text-dim);
    }

    :global([data-list='number']) {
      counter-increment: rich-n;
    }

    :global([data-list='number']::before) {
      content: counter(rich-n) '.';
      position: absolute;
      left: 0;
      width: 20px;
      text-align: right;
      color: var(--c-text-dim);
    }

    :global([data-list='number']:first-child),
    :global(:not([data-list='number']) + [data-list='number']) {
      counter-reset: rich-n;
    }

    :global([data-list][data-indent='1']) {
      margin-left: var(--space-4);
    }

    :global([data-list][data-indent='2']) {
      margin-left: var(--space-6);
    }

    :global([data-list][data-indent='3']) {
      margin-left: 48px;
    }

    :global([data-placeholder]:has(> br:only-child)::before) {
      content: attr(data-placeholder);
      color: var(--c-text-quiet);
      pointer-events: none;
    }
  }
</style>
