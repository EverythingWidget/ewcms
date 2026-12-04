<!--
  One toolbar, on the selected widget only (ui.widget, Sections tab), over the preview: drawn on
  the stage (App.svelte) at the widget's top left edge, above it (below it when there is no
  room, inside it when it is taller than the frame), never moving the page. Two parts:

    text      (a Text widget) style ▾ (the line the caret is in: the whole line), Full-width line
              (that line fills the widget's width, a line's "fit": text.js), B, I, link
              (the selected text only: greyed with nothing selected or when not editing),
              + Property (a property of the item the widget shows, or a source: how many, at the
              caret; typing {name} puts in the same chip)

  Selected, a widget with text shows Edit (where it is: the overlay's tag, its size and place;
  what it follows: its link line and its pop-up's Layout); its text tools only in its edit mode (Edit,
  or a double click on the widget; Esc or a click outside ends it, no Done). A single click
  only selects. Menus open under their own button and stay open after a pick.

  Its layout (size, layer) is in the pop-up's Layout tab (WidgetLayout.svelte); the
  keys [ and ] still move it down / up a layer (App.svelte). A widget without text has none
  (nothing shows). A preview too narrow for the whole bar puts the text marks into a "…" menu (the widget's
  own width doesn't matter). Its end: the layout part, the Auto height toggle (and Shrink to fit, a type with
  `scaleToFit`: shortcuts to the pop-up's Layout tab, ../widget-layout.js) and its size and place
  (`64×22 · 4×1`, `64×auto`), on every widget (one without text: that part alone). The edit itself is preview-edit.js's
  (rich.js).
-->
<script>
  import { BIND_TYPES } from '../../render/property-types.js';
  import Hint from './Hint.svelte';
  import Button from './Button.svelte';
  import InfoHelp from './InfoHelp.svelte';
  import Dropdown from './Dropdown.svelte';
  import LinkField from './LinkField.svelte';
  import { ui, previewClicks } from './ui.svelte.js';
  import { targetFile } from '../layout-sync.js';
  import { WIDGET_TYPES } from '../../widgets/index.js';
  import { countGroups } from '../property-groups.js';
  import { sourceFile, templateIdOf } from '../../render/files.js';
  import { sourceOf } from '../../render/layout/source.js';
  import { sampleSource } from '../../widgets/list/template-preview.js';
  import { innerTemplates } from '../../widgets/list/nested.js';
  import { schemaOf } from '../../render/schemas.js';
  import { tick, untrack } from 'svelte';
  import { NEW_ROWS, setWidget } from '../layout-ops.js';
  import { DRAFT_HREF, isDraftHref } from '../../render/hrefs.js';
  import {
    LINE_STYLES,
    insertRun,
    lineLength,
    setLink,
    setStyle,
    toggleFit,
    toggleList,
    styleLabel,
    toggleMark,
  } from '../../render/text.js';
  import { MOD } from '../lib/format.js';
  import { siteFonts } from '../lib/site-fonts.js';
  import { sizeOf } from '../../render/layout/index.js';
  import { hasFitWidth, hasScaleToFit, scaledToFit } from '../../render/layout/type.js';
  import { autoPatch, scaleHint, scalePatch, shownRows } from '../widget-layout.js';
  import { shownPlace, tagParts } from '../widget-tag.js';

  let { live, bridge } = $props();

  // ---- the widget: where it is in its file, its stored value, its element in the preview
  const where = $derived.by(() => {
    ui.previewVersion;
    const id = ui.widget;
    if (!id || previewClicks() !== 'arrange') return null;
    const file = targetFile(ui.target, bridge.doc);
    const list = live.get(file, '/sections') || [];
    for (const [at, s] of list.entries()) {
      const j = (s?.widgets || []).findIndex((widget) => widget?.id === id);
      if (j >= 0) return { id, file, at, j, base: `/sections/${at}/widgets/${j}` };
    }
    return null;
  });
  // a copy, new per change (the store edits a widget in place: live.copy)
  const widget = $derived(where ? live.copy(where.file, where.base) || {} : null);
  const type = $derived(WIDGET_TYPES[widget?.type] || {});
  const hasText = $derived(!!type.settings?.some((f) => f.type === 'rich'));
  const rich = $derived(ui.rich && ui.rich.widget === where?.id ? ui.rich : null);
  const editing = $derived(!!rich);
  const style = $derived(rich ? rich.style : widget?.body?.[0]?.style || 'paragraph');
  // Full-width line: the caret's line fills the widget's width (a line's "fit", text.js), or its
  // style's size; a type whose definition has `fitWidth`. Shown while its text is edited (a
  // caret line); its state is that line's in the content, as the click changes it
  const canFit = $derived(hasFitWidth(widget?.type));
  const isFit = $derived(!!rich && widget?.body?.[rich.line]?.fit === true);
  // Shrink to fit's shortcut (its home: the pop-up's Layout tab), a type with `scaleToFit`
  const canScaleFit = $derived(hasScaleToFit(widget?.type));
  const isScaled = $derived(scaledToFit(widget));
  const toggleScale = () =>
    where && setWidget(live.store, where.file, where.at, where.j, scalePatch(!isScaled));
  const bodyRef = $derived(where ? { file: where.file, ptr: `${where.base}/body` } : null);

  // ---- where it is drawn: the widget's box in the frame, on the stage, every frame the
  // overlay draws (its one loop: overlay.js; none while the page is still)
  let box = $state(null); // { x, y, w, h, frameTop, frameBottom }
  let place = $state(null); // { col, span, row, rows }: shownPlace
  // a drag in the preview: a resize keeps the bar (its size readout updates live) but lets
  // the pointer through, so it never takes the drag from a handle under it; a move hides it
  // in place (visibility) until release
  let dragging = $state(false);
  let moving = $state(false);
  // shown: a widget picked, its box known (a section card hovered in the aside still
  // leaves this bar up: only the section's peek outline is added)
  const shown = $derived(!!(where && widget && pos));
  $effect(() => {
    if (!where) return void (box = null);
    const id = where.id;
    // in the overlay's frames (bridge.onFrame): it idles with its one loop
    const tick = () => {
      const doc = bridge.doc;
      const frame = doc?.defaultView?.frameElement;
      const el =
        doc?.querySelector(`[data-tw="${CSS.escape(id)}"]`) ||
        doc?.querySelector(`[data-widget="${CSS.escape(id)}"]`);
      const stage = frame?.parentElement;
      if (!el || !stage) return void (box = null);
      const r = el.getBoundingClientRect();
      const f = frame.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const next = {
        x: Math.round(f.left - s.left + r.left),
        y: Math.round(f.top - s.top + r.top),
        w: Math.round(r.width),
        h: Math.round(r.height),
        frameTop: Math.round(f.top - s.top),
        frameBottom: Math.round(f.bottom - s.top),
        frameLeft: Math.round(f.left - s.left),
        frameRight: Math.round(f.right - s.left),
      };
      if (!box || Object.keys(next).some((k) => next[k] !== box[k])) box = next;
      // its size and place in cells as the preview shows it (the tag's, widget-tag.js)
      const p = shownPlace(el, doc.defaultView);
      if (!place || ['col', 'span', 'row', 'rows'].some((k) => p[k] !== place[k])) place = p;
      // a drag in the preview (overlay.js holds the rows): see-through for the pointer;
      // a body move (data-flow-hold=move) hides the bar in place
      const hold = doc.documentElement.getAttribute('data-flow-hold');
      const drag = hold !== null;
      if (drag !== dragging) dragging = drag;
      const move = hold === 'move';
      if (move !== moving) moving = move;
    };
    tick();
    return bridge.onFrame(tick);
  });

  // its toolbar's width (measured), for where it goes and what moves into "…"
  let barW = $state(0);
  // the whole bar, about: style + Fit + lists + B I link + Property, then the layout part
  const TEXT_W = 464;
  // (Shrink to fit's shortcut: one more icon)
  const LAYOUT_W = $derived(13 + 32 + 4 + 136 + (canScaleFit ? 36 : 0));
  // the marks go into "…" only when the preview (the frame, 8px each side) can't hold the bar
  const level = $derived.by(() => {
    if (!box) return 0;
    const room = box.frameRight - box.frameLeft - 16;
    if (!editing || room >= TEXT_W + LAYOUT_W + 16) return 0; // everything
    return 1; // the marks in "…"
  });
  // ---- the layout part: Auto (its height follows its content) ↔ Rows (the rows it shows now)
  const auto = $derived(sizeOf(widget) === 'auto');
  const sizeText = $derived.by(() => {
    if (!place) return '';
    const t = tagParts(place, null, auto);
    return `${t.size} · ${t.pos}`;
  });
  // Auto height: the Layout tab's Size Auto ↔ Rows at the rows it shows now (one code path)
  const toggleAuto = () => {
    if (!where) return;
    const rows = shownRows(bridge.doc, where.id, widget, ui.viewport === 'phone', NEW_ROWS);
    setWidget(live.store, where.file, where.at, where.j, autoPatch(!auto, rows));
  };
  const BAR_H = 40;
  const CIRCLE_CLEAR = 24;
  const pos = $derived.by(() => {
    if (!box) return null;
    const x = Math.min(
      Math.max(box.x, box.frameLeft + 8),
      Math.max(box.frameLeft + 8, box.frameRight - 8 - barW),
    );
    // always clear of the widget's link circles (overlay.js: centred, 12px outside its top and
    // bottom edges, 12px wide), whatever its width: it never jumps when its width changes
    const gap = CIRCLE_CLEAR;
    const above = box.y - BAR_H - gap;
    const below = box.y + box.h + gap + 4;
    let y;
    let flip = false;
    let side = 'inside';
    if (above >= box.frameTop + 8) {
      y = above;
      side = 'above';
    } else if (below + BAR_H <= box.frameBottom - 8) {
      y = below;
      flip = true;
      side = 'below';
    } else y = Math.max(box.frameTop + 8, box.y + 8); // taller than the frame: inside its top
    return { x, y, flip, side };
  });

  // the preview's label of the selected text steps aside on the toolbar's side (no shift)
  $effect(() => {
    const side = where && widget && pos ? pos.side : null;
    bridge.toolbarSide(side);
    return () => bridge.toolbarSide(null);
  });

  // ---- menus: one open at a time; a click elsewhere (here or in the preview) closes it
  let open = $state(null);
  let styleBtn = $state();
  // The Style list's previews in the site's fonts (F95): read from the preview each time it
  // opens, its faces added to the editor's document (renamed: ../lib/site-fonts.js). An exception
  // to "the editor's chrome never uses the site's theme": the list shows the styles as they look.
  let styFonts = $state('');
  $effect(() => {
    if (open !== 'style') return;
    const f = untrack(() => siteFonts(bridge.doc));
    if (!f) return;
    let el = document.getElementById('ed-site-fonts');
    if (!el) {
      el = document.head.appendChild(document.createElement('style'));
      el.id = 'ed-site-fonts';
    }
    if (el.textContent !== f.css) el.textContent = f.css;
    styFonts = `--sty-display: ${f.display || 'inherit'}; --sty-body: ${f.body || 'inherit'}`;
  });
  const styleOptions = LINE_STYLES.map(([value, label, tag]) => ({ value, label, tag }));

  // under its own button: the button's left edge in the toolbar
  let anchor = $state(0);
  // its menu over the bar when there's more room there than under it (a caret low in the
  // preview), and never past the stage: scrolls inside instead (nothing moves)
  let barEl = $state();
  let popEl = $state();
  let popUp = $state(false);
  let popMax = $state(0);
  $effect(() => {
    if (!open || !popEl || !barEl) return;
    void pos?.y;
    const stage = barEl.closest('.btb')?.offsetParent?.getBoundingClientRect();
    const bar = barEl.getBoundingClientRect();
    if (!stage) return;
    const GAP = 4;
    const MARGIN = 8;
    const below = Math.min(stage.bottom, innerHeight) - bar.bottom - GAP - MARGIN;
    const above = bar.top - Math.max(stage.top, 0) - GAP - MARGIN;
    const need = popEl.scrollHeight;
    popUp = need > below && above > below;
    popMax = Math.max(0, Math.floor(popUp ? above : below));
  });
  const toggle = (name, e) => {
    if (e?.currentTarget) anchor = e.currentTarget.offsetLeft;
    open = open === name ? null : name;
  };
  $effect(() => {
    if (!open || open === 'style') return;
    const close = (e) => {
      // (.pov: a list opened from the box, such as the link box's pages, is portalled out of it)
      if (e.target?.closest?.('.btb, .pov')) return;
      // the link box held the edit open: a click elsewhere cancels it and lets go
      if (open === 'link') bridge.releaseRich(e.target);
      open = null;
    };
    // Esc: the menu first (the edit goes on)
    const esc = (e) => {
      if (e.key !== 'Escape' || open === 'link') return;
      e.preventDefault();
      e.stopPropagation();
      open = null;
    };
    const doc = bridge.doc;
    // the preview's window, not its document: it hears the key before the edit's own Esc
    const view = doc?.defaultView;
    window.addEventListener('pointerdown', close, true);
    doc?.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', esc, true);
    view?.addEventListener('keydown', esc, true);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      doc?.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', esc, true);
      view?.removeEventListener('keydown', esc, true);
    };
  });
  // its id only: `where` is a new object per edit (live.get); a style pick closes its own menu
  const whereId = $derived(where?.id);
  $effect(() => {
    void whereId;
    // another widget picked while the link box held the edit open: it lets go, the edit ends
    untrack(() => {
      if (open === 'link') bridge.releaseRich(null);
      open = null;
    });
  });
  // the edit ended (Esc, a click elsewhere): its text tools' menus go with it
  $effect(() => {
    if (!rich) open = null;
  });
  // Ctrl+K while editing: the link box (the preview's, and here: footer text too, F115)
  $effect(() =>
    bridge.on('richLink', () => {
      if (rich?.selected || rich?.link) openLink();
    }),
  );
  $effect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 'k') return;
      if (e.target.closest?.('input, textarea, select')) return;
      if (!(rich?.selected || rich?.link)) return;
      e.preventDefault();
      openLink();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // the toolbar keeps the preview's focus (the caret stays): its buttons don't take it
  const keepFocus = (e) => {
    if (!e.target.closest?.('input')) e.preventDefault();
  };

  // ---- text
  const apply = (fn) => bridge.richApply(fn, bodyRef);
  // a pick closes its menu (G4); Esc, a click outside or its button also close it
  function pickStyle(s) {
    const line = rich ? rich.line : 0;
    apply((body) => ({ body: setStyle(body, line, s) }));
    open = null;
  }
  // the lines selected (or the caret's) as list items, or no list any more
  const list = (kind) =>
    apply((body, sel) => {
      const at = sel || {
        from: { line: rich?.line ?? 0, at: 0 },
        to: { line: rich?.line ?? 0, at: 0 },
      };
      return { body: toggleList(body, at.from, at.to, kind), sel: sel || undefined };
    });
  const fitLine = () => rich && apply((body) => ({ body: toggleFit(body, rich.line) }));
  const mark = (m) =>
    apply((body, sel) => (sel ? { body: toggleMark(body, sel.from, sel.to, m) } : null));

  // the link box's draft: the link as the box holds it ({ page } | { item } | { href }), what
  // Link saves; LinkField (the one link field) edits it
  let linkValue = $state.raw();
  let linkDraft = $state(false);
  let linkBtn = $state();
  let linkField = $state();
  function openLink(e) {
    anchor = e?.currentTarget?.offsetLeft ?? linkBtn?.offsetLeft ?? anchor;
    // a caret in a link: the whole link is what the box edits
    if (!rich?.selected) bridge.selectLink();
    const link = rich?.link ?? null;
    // a link saved as the editor's own preview address (F50): the box opens empty, and says why.
    // emptyMode="url": a new link and this draft stay on the URL tab (an empty link is Page otherwise)
    linkDraft = isDraftHref(link?.href ?? '');
    linkValue = linkDraft ? { href: '' } : (link ?? undefined);
    bridge.holdRich(true);
    open = 'link';
    // the address field takes the keys at once, however the box opened (a click on the link in
    // the preview, Ctrl+K, the button; already open too): no click in it first, and what is
    // typed replaces the address (F108)
    tick().then(() => linkField?.focus());
  }
  function saveLink() {
    const link =
      linkValue?.href !== undefined ? { href: String(linkValue.href).trim() } : linkValue;
    open = null;
    bridge.holdRich(false);
    apply((body, sel) =>
      sel
        ? { body: setLink(body, sel.from, sel.to, link?.href === '' ? null : link || null) }
        : null,
    );
  }
  function cancelLink() {
    open = null;
    bridge.holdRich(false);
  }

  // + Property: the item's properties (the widget's source; a list: its length), and the sources
  // ({people}: how many)
  const itemTpl = $derived(where ? templateIdOf(where.file) : null);
  const from = $derived(
    itemTpl
      ? sampleSource(live.content, live.current(where.file))
      : (sourceOf(widget)?.from ?? null),
  );
  const properties = $derived.by(() => {
    return from
      ? (live.schema(sourceFile(from))?.properties || []).filter((f) =>
          [...BIND_TYPES.multiline, 'images'].includes(f.type),
        )
      : [];
  });
  // a template Text also offers {number}, {back}, and an outer item's parent: keys
  const tplExtras = $derived.by(() => {
    if (!itemTpl) return [];
    const extras = [
      { value: 'number', label: '{number}', hint: '01, 02 …' },
      { value: 'back', label: '{back}', hint: 'the page around it' },
    ];
    const templates = live.content?.templates || {};
    const outer = Object.entries(templates).find(([, t]) =>
      innerTemplates(t).includes(itemTpl),
    )?.[0];
    const parentFrom = outer ? sampleSource(live.content, templates[outer]) : '';
    const parentKeys = parentFrom
      ? (schemaOf(live.content, parentFrom)?.properties || []).map((p) => p.key)
      : [];
    return [
      ...extras,
      ...parentKeys.map((k) => ({
        value: `parent:${k}`,
        label: `{parent:${k}}`,
        hint: `the outer item’s ${k}`,
      })),
    ];
  });
  const sources = $derived(live.sources);
  function insert(run) {
    apply((body, sel) => {
      if (!sel) return null;
      const at = sel.to.line < body.length ? sel.to : { line: 0, at: lineLength(body[0]) };
      const next = { line: at.line, at: at.at + 1 };
      return { body: insertRun(body, at, run), sel: { from: next, to: next } };
    });
  }
</script>

{#snippet marks()}
  <Button
    variant="ghost"
    icon="list-ul"
    disabled={!rich}
    aria-label="Bulleted list"
    aria-pressed={rich?.list === 'bullet'}
    title="Bulleted list: the lines selected (or typed - at a line's start)"
    onclick={() => list('bullet')}
  />
  <Button
    variant="ghost"
    icon="list-ol"
    disabled={!rich}
    aria-label="Numbered list"
    aria-pressed={rich?.list === 'number'}
    title="Numbered list: the lines selected (or typed 1. at a line's start)"
    onclick={() => list('number')}
  />
  <Button
    variant="ghost"
    icon="bold"
    disabled={!rich?.selected}
    aria-label="Bold"
    aria-pressed={!!rich?.bold}
    title="Bold ({MOD}+B): the selected text"
    onclick={() => mark('b')}
  />
  <Button
    variant="ghost"
    icon="italic"
    disabled={!rich?.selected}
    aria-label="Italic"
    aria-pressed={!!rich?.italic}
    title="Italic ({MOD}+I): the selected text"
    onclick={() => mark('i')}
  />
  <span class="btb__anchor" bind:this={linkBtn}>
    <Button
      variant="ghost"
      icon="link"
      disabled={!rich?.selected && !rich?.link}
      aria-label="Link"
      title="Link ({MOD}+K): the selected text, or the link the caret is in"
      onclick={openLink}
    />
  </span>
  <Button
    variant="ghost"
    icon="plus"
    class={['btb__property', open === 'property' && 'is-open']}
    disabled={!editing}
    title="A property of the item it shows, or how many a source has, at the caret: or type {name}"
    onclick={(e) => toggle('property', e)}><span>Property</span></Button
  >
{/snippet}

<!-- one element for the whole session: hidden when nothing shows, only its content swaps -->
<div
  class={['btb', pos?.flip && 'is-below', !shown && 'is-hidden', dragging && 'is-dragging', moving && 'is-moving']}
  style:left="{pos?.x ?? 0}px"
  style:top="{pos?.y ?? 0}px"
  aria-hidden={!shown}
  bind:clientWidth={barW}
  onpointerdown={keepFocus}
  onmousedown={keepFocus}
  role="presentation"
>
  {#if where && widget}
    <div class="btb__bar" bind:this={barEl} role="toolbar" aria-label="Widget">
      {#if hasText && !editing}
        <Button
          variant="ghost"
          icon="pen"
          title="Edit its text (or just type, or double-click it); Esc or a click outside ends"
          onclick={() => bridge.editWidget(where.id)}><span>Edit text</span></Button
        >
      {/if}
      {#if editing}
        <span class="btb__anchor" bind:this={styleBtn}>
          <Button
            variant="ghost"
            class={['btb__style', open === 'style' && 'is-open']}
            title="Style of this line: Title, Heading, Paragraph, Label… (the whole line)"
            aria-label="Style: {styleLabel(style)}"
            aria-haspopup="listbox"
            aria-expanded={open === 'style'}
            onclick={(e) => toggle('style', e)}
            ><i class="fa-solid fa-heading btb__style-icon" aria-hidden="true"></i><span
              >{styleLabel(style)}</span
            ><i class="fa-solid fa-chevron-down btb__caret" aria-hidden="true"></i></Button
          >
        </span>
        {#if canFit}
          <Button
            variant="ghost"
            icon="arrows-left-right-to-line"
            class={['btb__fit', isFit && 'is-on']}
            aria-label="Full-width line"
            aria-pressed={isFit}
            title={isFit
              ? "Full-width line on: this line's text is sized to fill the widget's width. Click: its style's size"
              : "Full-width line: size this line's text to fill the widget's width (the whole text: Shrink to fit)"}
            onclick={fitLine}
          />
        {/if}
        {#if level === 0}{@render marks()}{/if}
      {/if}
      {#if level > 0}
        <Button
          variant="ghost"
          icon="ellipsis"
          class={open === 'more' && 'is-open'}
          aria-label="More"
          title="More: bold, italic, link, property"
          onclick={(e) => toggle('more', e)}
        />
      {/if}
      {#if hasText}<span class="btb__div" aria-hidden="true"></span>{/if}
      <Button
        variant="ghost"
        icon="up-down"
        class={['btb__auto', auto && 'is-on']}
        aria-label="Auto height"
        aria-pressed={auto}
        title={auto
          ? 'Auto height: as tall as its content (click: fixed rows)'
          : 'Auto height: off (click: as tall as its content)'}
        onclick={toggleAuto}
      />
      <InfoHelp label="About Size"
        ><b>Auto height</b> (this switch): as tall as its content; it grows with its text. Off, its
        height is a fixed number of rows (Layout tab: <b>Rows</b>, or <b>Aspect</b>: its width × a
        ratio). Auto height and Aspect widgets resize only from their sides. A widget that grows
        covers the ones under it unless they are linked to it.</InfoHelp
      >
      {#if canScaleFit}
        <Button
          variant="ghost"
          icon="compress"
          class={['btb__scale', isScaled && 'is-on']}
          aria-label="Shrink to fit"
          aria-pressed={isScaled}
          title={`Shrink to fit. ${scaleHint(isScaled)} (Click: ${isScaled ? 'off' : 'on'})`}
          onclick={toggleScale}
        />
      {/if}
      <span class="btb__size">{sizeText}</span>
      <InfoHelp label="About the grid"
        ><b>The grid</b>: a section is 120 columns wide on Desktop, 60 on Phone; rows are cells as
        tall as they are wide. It shows while a widget is selected. Drag the widget to move it, its
        handles to resize it: it snaps to the cells. Arrow keys nudge it (Shift: 5).
        <b>Shift+Arrow</b> also pushes the linked widgets below: that is how you make room between
        sections. Esc deselects. Here: width × height · row × column.</InfoHelp
      >
    </div>

    {#if open === 'style' && styleBtn}
      <Dropdown
        open
        anchor={styleBtn}
        options={styleOptions}
        value={style}
        label="Style of this line"
        onpick={pickStyle}
        onclose={() => (open = null)}
        style={styFonts}
      >
        {#snippet header()}
          <span class="btb__grp"
            >{editing ? 'This line' : 'Its first line'} · Theme › Typography</span
          >
        {/snippet}
        {#snippet option(o)}
          <span class={['sty', `sty--${o.value}`]}>{o.label}</span>
          <span class="dd__hint">{o.value === 'label' ? 'CAPS · P' : o.tag.toUpperCase()}</span>
        {/snippet}
      </Dropdown>
    {:else if open}
      <div
        bind:this={popEl}
        class={[
          'btb__pop',
          open === 'property' && 'is-list',
          open === 'link' && 'is-link',
          popUp && 'is-up',
        ]}
        style="left: {anchor}px; max-height: {popMax ? `${popMax}px` : 'none'}"
      >
        {#if open === 'link'}
          <div class="btb__link">
            <LinkField
              bind:this={linkField}
              {live}
              label="Link address"
              value={linkValue}
              empty="No link"
              emptyMode="url"
              apply="Link"
              onvalue={(v) => (linkValue = v)}
              onapply={saveLink}
              oncancel={cancelLink}
            />
            {#if linkDraft && !linkValue?.href}
              <Hint flush>{DRAFT_HREF}</Hint>
            {/if}
          </div>
        {:else if open === 'property'}
          <span class="btb__grp"
            >{from
              ? `A property of ${from}`
              : itemTpl
                ? 'This item'
                : 'No source, so no properties'}</span
          >
          {#each properties as f (f.key)}
            <Button variant="ghost" onclick={() => insert({ property: f.key })} wide role="menuitem"
              ><span class="btb__chip">{`{${f.key}}`}</span><span class="btb__hint"
                >{f.label || f.type}</span
              ></Button
            >
          {/each}
          {#each tplExtras as f (f.value)}
            <Button
              variant="ghost"
              onclick={() => insert({ property: f.value })}
              wide
              role="menuitem"
              ><span class="btb__chip">{f.label}</span><span class="btb__hint">{f.hint}</span
              ></Button
            >
          {/each}
          <!-- Count of this List (a List only) and Count of a source: ../property-groups.js -->
          {#each countGroups({ lists: sources, listItems: type.list ? true : null }) as g (g.group)}
            <span class="btb__grp">{g.group}</span>
            {#each g.options as o (o.value)}
              <Button
                variant="ghost"
                onclick={() => insert({ property: o.value })}
                wide
                role="menuitem"
                ><span class="btb__chip">{o.label}</span><span class="btb__hint">{o.hint}</span
                ></Button
              >
            {/each}
          {/each}
        {:else if open === 'more'}
          <div class="btb__bar btb__bar--inner">{@render marks()}</div>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .btb {
    position: absolute;
    z-index: var(--z-toolbar);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);

    // nothing to show: hidden in place (still measured, never unmounted)
    &.is-hidden {
      visibility: hidden;
      pointer-events: none;
    }

    // a resize: shown, but the pointer goes through to the preview
    &.is-dragging {
      pointer-events: none;
    }

    // a move of the widget's body: hidden in place (no layout shift)
    &.is-moving {
      visibility: hidden;
      pointer-events: none;
    }
  }

  // above the widget: its menus open below the bar; under it the same
  .btb__bar {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1);
    border-radius: var(--radius-md);
    @include surface(var(--c-card));
    background: var(--c-card);
    color: var(--c-text);
    box-shadow:
      inset 0 0 0 1px var(--c-line),
      0 8px 24px var(--black-a40);
  }

  .btb__bar--inner {
    padding: 0;
    box-shadow: none;
  }

  // a bind:this wrapper around a toolbar Button (Dropdown anchors to an element)
  .btb__anchor {
    display: inline-flex;
    flex: none;
  }

  // Full-width line on: a light fill, dark icon (the line it is on fills the widget)
  :global(.btn.btn--ghost.btb__fit.is-on) {
    background: var(--c-text);
    color: var(--c-on-light);
  }

  // the layout part: a 1×18 divider (4px gap + 2px each side: 6px), Auto, its size and place
  .btb__div {
    flex: none;
    width: 1px;
    // the mock's 1×18 divider, 6px each side (the bar's 4px gap + 2px)
    // stylelint-disable-next-line local/grid-4px
    height: 18px;
    // stylelint-disable-next-line local/grid-4px
    margin: 0 2px;
    background: var(--gray-38);
  }

  :global(.btn.btn--ghost.btb__auto.is-on) {
    background: var(--gray-21);
    box-shadow: inset 0 0 0 1px var(--gray-38);
    color: var(--c-accent);
  }

  // fixed width: nothing moves between Auto on and off
  .btb__size {
    flex: none;
    width: 16ch;
    padding-right: var(--space-2);
    color: color-mix(in srgb, var(--c-text-strong) 55%, transparent);
    font-size: var(--fs-base);
    white-space: nowrap;
  }

  // its icon says what it is (F18); the name after it, the caret at the end
  .btb__style {
    justify-content: flex-start;
    gap: var(--space-2);
    width: 136px;
  }

  :global(.btb__style > span) {
    flex: 1;
    text-align: left;
  }

  .btb__style-icon {
    color: var(--c-widget-accent);
    font-size: var(--fs-2xs);
  }

  .btb__property:not(:disabled) {
    color: var(--c-widget-accent);
  }

  .btb__caret {
    font-size: var(--fs-2xs);
  }

  // out of the flow (the bar's width and place never change with it): under the bar, or over it
  .btb__pop {
    @include stack(var(--space-2));
    position: absolute;
    top: calc(100% + var(--space-1));
    width: 280px;
    overflow-y: auto;
    overscroll-behavior: contain;

    &.is-up {
      top: auto;
      bottom: calc(100% + var(--space-1));
    }

    padding: var(--space-2);
    border-radius: var(--radius-md);
    background: var(--c-card);
    box-shadow:
      inset 0 0 0 1px var(--c-line),
      0 8px 24px var(--black-a40);

    // a surface, like the bar: it sets what the selected tab of the link box is filled with
    &.is-link {
      @include surface(var(--c-card));
    }

    // every menu 280px wide; a list of rows: closer
    &.is-list {
      gap: 0;
      padding: var(--space-1);
    }
  }

  // a list menu: 4px card padding, its rows 8px in: every label, hint and check 12px from the edge
  .btb__grp {
    padding: var(--space-2) var(--space-2) var(--space-1);
    color: var(--c-text-soft);
    font-size: var(--fs-2xs);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .btb__hint {
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
  }

  .btb__info {
    padding-inline: var(--space-1);
    font-variant-numeric: tabular-nums;
  }

  .btb__link {
    @include stack(var(--space-2));
    min-width: 0;
  }

  .btb__chip {
    flex: none !important;
    padding: 0 var(--space-1);
    border-radius: var(--radius-xs);
    background: color-mix(in srgb, var(--c-widget-accent) 16%, transparent);
    color: var(--c-widget-accent);
  }

  // the styles as they look, small: in the site's fonts (--sty-display, --sty-body: the exception
  // to the editor's own fonts, at styFonts above), each size the editor's
  .sty--title,
  .sty--heading,
  .sty--subheading,
  .sty--statement {
    font-family: var(--sty-display, inherit);
  }

  .sty--paragraph,
  .sty--label,
  .sty--small {
    font-family: var(--sty-body, inherit);
  }

  .sty--title {
    font-size: var(--fs-xl);
    font-weight: 600;
  }

  .sty--heading {
    font-size: var(--fs-lg);
    font-weight: 600;
  }

  .sty--subheading {
    font-weight: 600;
  }

  .sty--statement {
    font-size: var(--fs-md);
  }

  .sty--label {
    font-size: var(--fs-2xs);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .sty--small {
    font-size: var(--fs-xs);
  }
</style>
