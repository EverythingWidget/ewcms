<script>
  import { PROPERTY_FITS } from '../../../render/content/property-types.js';
  import Hint from '../controls/Hint.svelte';
  import Button from '../controls/Button.svelte';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import Dropdown from '../controls/Dropdown.svelte';
  import LinkField from '../fields/LinkField.svelte';
  import { ui, previewClicks } from '../state/ui.svelte.js';
  import { targetFile } from '../../overlay/layout-sync.js';
  import { fromHost, shownSection } from '../../lib/item-section.js';
  import { WIDGET_TYPES } from '../../../widgets/index.js';
  import { sourceFile, templateIdOf } from '../../../render/content/files.js';
  import { sampleSource } from '../../../widgets/list/template-preview.js';
  import { innerTemplates } from '../../../widgets/list/nested.js';
  import { itemTitle, schemaOf } from '../../../render/content/schemas.js';
  import { tick, untrack } from 'svelte';
  import { NEW_ROWS, setWidget } from '../../overlay/layout-ops.js';
  import { addCol, addRow, removeCol, removeRow } from '../../../widgets/table/ops.js';
  import { DRAFT_HREF, isDraftHref } from '../../../render/hrefs.js';
  import {
    LINE_STYLES,
    insertRun,
    lineLength,
    setLink,
    setStyle,
    alignOf,
    setLineAlign,
    toggleFit,
    toggleList,
    styleLabel,
    toggleMark,
  } from '../../../render/text.js';
  import { MOD } from '../../lib/format.js';
  import { siteFonts } from '../../lib/site-fonts.js';
  import { sizeOf } from '../../../render/layout/index.js';
  import { hasFitWidth } from '../../../render/layout/type.js';
  import { autoPatch, shownRows } from '../../lib/widget-layout.js';
  import { tagParts } from '../../overlay/widget-tag.js';
  import { barPlace, trackWidget } from '../../overlay/toolbar-place.svelte.js';

  let { live, bridge } = $props();

  const where = $derived.by(() => {
    ui.previewVersion;
    const id = ui.widget;
    if (!id || previewClicks() !== 'arrange') return null;
    const file = targetFile(ui.target, bridge.doc);
    const list = live.get(file, '/sections') || [];
    for (const [at] of list.entries()) {
      const s = shownSection(live.store, file, at);
      const j = (s?.widgets || []).findIndex((widget) => widget?.id === id);
      if (j < 0) continue;
      const host = fromHost(live.store, file, at);
      return {
        id,
        file,
        formFile: host ? host.file : file,
        at,
        j,
        base: host ? `${host.ptr}/widgets/${j}` : `/sections/${at}/widgets/${j}`,
      };
    }
    return null;
  });
  const widget = $derived(where ? live.copy(where.formFile || where.file, where.base) || {} : null);
  const type = $derived(WIDGET_TYPES[widget?.type] || {});
  const hasText = $derived(!!type.settings?.some((f) => f.type === 'rich' && !f.hidden));
  const rich = $derived(ui.rich && ui.rich.widget === where?.id ? ui.rich : null);
  const editing = $derived(!!rich);
  const cellEdit = $derived(!!rich?.cell);
  const style = $derived(rich ? rich.style : widget?.body?.[0]?.style || 'paragraph');
  const canFit = $derived(hasFitWidth(widget?.type));
  const isFit = $derived(!!rich && widget?.body?.[rich.line]?.fit === true);
  const lineAlign = $derived((rich && alignOf(widget?.body?.[rich.line])) || 'left');
  const ALIGN_BUTTONS = [
    ['left', 'Align left'],
    ['center', 'Align centre'],
    ['right', 'Align right'],
  ];
  const bodyRef = $derived(
    rich?.cell && rich.file && rich.ptr
      ? { file: rich.file, ptr: rich.ptr, cell: true }
      : where
        ? { file: where.formFile || where.file, ptr: `${where.base}/body` }
        : null,
  );
  const rowsRef = $derived(
    where && type.tableSettings
      ? { file: where.formFile || where.file, ptr: `${where.base}/rows` }
      : null,
  );
  const writeRows = (next) => {
    if (!rowsRef) return;
    live.store.set(rowsRef.file, rowsRef.ptr, next, { source: 'panel', structure: true });
  };

  const track = trackWidget(
    () => bridge,
    () => where?.id,
  );
  const box = $derived(track.box);
  const place = $derived(track.place);
  const dragging = $derived(track.dragging);
  const moving = $derived(track.moving);
  const shown = $derived(!!(where && widget && pos));

  let barW = $state(0);
  let barH = $state(0);
  const TEXT_W = 464;
  const LAYOUT_W = 13 + 32 + 4 + 136;
  const level = $derived.by(() => {
    if (!box) return 0;
    const room = box.frameRight - box.frameLeft - 16;
    if (!editing || room >= TEXT_W + LAYOUT_W + 16) return 0;
    return 1;
  });
  const auto = $derived(sizeOf(widget) === 'auto');
  const sizeText = $derived.by(() => {
    if (!place) return '';
    const t = tagParts(place, null, auto);
    return `${t.size} · ${t.pos}`;
  });
  const toggleAuto = () => {
    if (!where) return;
    const rows = shownRows(bridge.doc, where.id, widget, ui.viewport === 'phone', NEW_ROWS);
    setWidget(live.store, where.file, where.at, where.j, autoPatch(!auto, rows));
  };
  const pos = $derived(barPlace(box, barW, barH));

  $effect(() => {
    const side = where && widget && pos ? pos.side : null;
    bridge.toolbarSide(side);
    return () => bridge.toolbarSide(null);
  });

  let open = $state(null);
  let styleBtn = $state();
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

  let anchor = $state(0);
  let propertyBtn = $state();
  let propertyActive = $state(0);
  let barEl = $state();
  let popEl = $state();
  let popUp = $state(false);
  let popMax = $state(0);
  $effect(() => {
    if (!open || !popEl || !barEl) return;
    void pos?.y;
    const stage = barEl.closest('.widget-toolbar')?.offsetParent?.getBoundingClientRect();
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
      if (e.target?.closest?.('.widget-toolbar, .popover')) return;
      if (open === 'link') bridge.releaseRich(e.target);
      open = null;
    };
    const esc = (e) => {
      if (e.key !== 'Escape' || open === 'link') return;
      e.preventDefault();
      e.stopPropagation();
      open = null;
    };
    const doc = bridge.doc;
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
  const whereId = $derived(where?.id);
  $effect(() => {
    void whereId;
    untrack(() => {
      if (open === 'link') bridge.releaseRich(null);
      open = null;
    });
  });
  $effect(() => {
    if (!rich) open = null;
  });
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

  const keepFocus = (e) => {
    if (!e.target.closest?.('input')) e.preventDefault();
  };

  const apply = (fn) => bridge.richApply(fn, bodyRef);
  function pickStyle(s) {
    const line = rich ? rich.line : 0;
    apply((body) => ({ body: setStyle(body, line, s) }));
    open = null;
  }
  const list = (kind) =>
    apply((body, sel) => {
      const at = sel || {
        from: { line: rich?.line ?? 0, at: 0 },
        to: { line: rich?.line ?? 0, at: 0 },
      };
      return { body: toggleList(body, at.from, at.to, kind), sel: sel || undefined };
    });
  const fitLine = () => rich && apply((body) => ({ body: toggleFit(body, rich.line) }));
  const alignLine = (a) => rich && apply((body) => ({ body: setLineAlign(body, rich.line, a) }));
  const mark = (m) =>
    apply((body, sel) => (sel ? { body: toggleMark(body, sel.from, sel.to, m) } : null));

  let linkValue = $state.raw();
  let linkDraft = $state(false);
  let linkBtn = $state();
  let linkField = $state();
  function openLink(e) {
    anchor = e?.currentTarget?.offsetLeft ?? linkBtn?.offsetLeft ?? anchor;
    if (!rich?.selected) bridge.selectLink();
    const link = rich?.link ?? null;
    linkDraft = isDraftHref(link?.href ?? '');
    linkValue = linkDraft ? { href: '' } : (link ?? undefined);
    bridge.holdRich(true);
    open = 'link';
    tick().then(() => linkField?.focus());
  }
  function saveLink() {
    const link =
      linkValue?.href !== undefined
        ? { ...linkValue, href: String(linkValue.href).trim() }
        : linkValue;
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

  const itemTpl = $derived(where ? templateIdOf(where.file) : null);
  const route = $derived(itemTpl ? null : live.routeOf(ui.path));
  const pageItem = $derived(route?.album ?? null);
  const from = $derived(
    itemTpl ? sampleSource(live.content, live.current(where.file)) : pageItem ? route.source : '',
  );
  const fieldsOf = (set) =>
    (live.schema(sourceFile(set))?.properties || []).filter((f) =>
      [...PROPERTY_FITS.multiline, 'rich', 'images'].includes(f.type),
    );
  const properties = $derived(from ? fieldsOf(from) : []);
  const itemsOf = (set) => live.content?.sources?.[set] || [];
  const nameOf = (set, item) => itemTitle(item, live.schema(sourceFile(set))) ?? item.id;
  let trail = $state([]);
  $effect(() => {
    if (open !== 'property') trail = [];
  });
  $effect(() => {
    if (open !== 'property') return;
    bridge.holdRich(true);
    return () => bridge.holdRich(false);
  });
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
  });  const insertOption = (name, hint) => ({ value: 'insert:' + name, label: name, hint, chip: true });
  const goOption = (name, hint, to) => ({ value: 'go:' + to.join('/'), label: name, hint, to, go: true });
  const backOption = (label, to) => ({ value: 'back', label, to, back: true });
  const propertyGroups = $derived.by(() => {
    if (trail.length === 0) {
      const own =
        itemTpl || pageItem
          ? [
              {
                group: itemTpl ? 'This item' : 'This page’s item · ' + nameOf(from, pageItem),
                options: [
                  ...properties.map((f) => insertOption(f.key, f.label || f.type)),
                  ...tplExtras.map((f) => insertOption(f.value, f.hint)),
                ],
              },
            ]
          : [];
      return [
        ...own,
        {
          group: 'Sources',
          options: sources.map((id) => goOption(id, String(itemsOf(id).length), [id])),
        },
      ];
    }
    const [set, itemId] = trail;
    if (trail.length === 1) {
      return [
        { options: [backOption(set, [])] },
        {
          group: 'How many',
          options: [insertOption(set + '.@count', 'Count · ' + itemsOf(set).length)],
        },
        {
          group: 'Items',
          options: itemsOf(set).map((item) =>
            goOption(nameOf(set, item), item.id, [set, item.id]),
          ),
        },
      ];
    }
    const item = itemsOf(set).find((it) => it.id === itemId);
    const itemName = item ? nameOf(set, item) : itemId;
    return [
      { options: [backOption(set + ' › ' + itemName, [set])] },
      {
        group: 'A property of ' + itemName,
        options: fieldsOf(set).map((f) =>
          insertOption(set + '.' + itemId + '.' + f.key, f.label || f.type),
        ),
      },
    ];
  });
  $effect(() => {
    void trail;
    propertyActive = 0;
  });
  function pickProperty(_, o) {
    if (o.chip) insert({ property: o.label });
    else trail = o.to;
  }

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

{#snippet marksText()}
  <Button
    variant="ghost"
    icon="list-ul"
    disabled={!rich}
    aria-label="Bulleted list"
    aria-pressed={rich?.list === 'bullet'}
    title="Bulleted list: the lines selected (or typed - at a line’s start)"
    onclick={() => list('bullet')}
  />
  <Button
    variant="ghost"
    icon="list-ol"
    disabled={!rich}
    aria-label="Numbered list"
    aria-pressed={rich?.list === 'number'}
    title="Numbered list: the lines selected (or typed 1. at a line’s start)"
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
  <span class="widget-toolbar__anchor" bind:this={linkBtn}>
    <Button
      variant="ghost"
      icon="link"
      disabled={!rich?.selected && !rich?.link}
      aria-label="Link"
      title="Link ({MOD}+K): the selected text, or the link the caret is in"
      onclick={openLink}
    />
  </span>
{/snippet}

{#snippet marksProperty()}
  <span class="widget-toolbar__anchor" bind:this={propertyBtn}><Button
    variant="ghost"
    icon="plus"
    class={['widget-toolbar__property', open === 'property' && 'is-open']}
    disabled={!editing}
    title={'A property of the item it shows, or how many a source has, at the caret: or type {name}'}
    onclick={(e) => toggle('property', e)}><span>Property</span></Button
  ></span>
{/snippet}

<div
  class={[
    'widget-toolbar',
    pos?.flip && 'is-below',
    !shown && 'is-hidden',
    dragging && 'is-dragging',
    moving && 'is-moving',
  ]}
  style:left="{pos?.x ?? 0}px"
  style:top="{pos?.y ?? 0}px"
  aria-hidden={!shown}
  bind:clientWidth={barW}
  bind:clientHeight={barH}
  onpointerdown={keepFocus}
  onmousedown={keepFocus}
  role="presentation"
>
  {#if where && widget}
    <div
      class={['widget-toolbar__bar', level > 0 && 'is-two-rows']}
      style:max-width={level > 0 && box ? `${box.frameRight - box.frameLeft - 16}px` : null}
      bind:this={barEl}
      role="toolbar"
      aria-label="Widget"
    >
      <div class="widget-toolbar__row">
        {#if hasText && !editing}
          <Button
            variant="ghost"
            icon="pen"
            title="Edit its text (or just type, or double-click it); Esc or a click outside ends"
            onclick={() => bridge.editWidget(where.id)}><span>Edit text</span></Button
          >
        {/if}
        {#if editing && !cellEdit}
          <span class="widget-toolbar__anchor" bind:this={styleBtn}>
            <Button
              variant="ghost"
              class={['widget-toolbar__style', open === 'style' && 'is-open']}
              title="Style of this line: Title, Heading, Paragraph, Label… (the whole line)"
              aria-label="Style: {styleLabel(style)}"
              aria-haspopup="listbox"
              aria-expanded={open === 'style'}
              onclick={(e) => toggle('style', e)}
              ><i class="fa-solid fa-heading widget-toolbar__style-icon" aria-hidden="true"
              ></i><span>{styleLabel(style)}</span><i
                class="fa-solid fa-chevron-down widget-toolbar__caret"
                aria-hidden="true"
              ></i></Button
            >
          </span>
        {/if}
        <div class="widget-toolbar__rest">
          {#if editing && !cellEdit}
            {#if canFit}
              <Button
                variant="ghost"
                icon="arrows-left-right-to-line"
                class={['widget-toolbar__fit', isFit && 'is-on']}
                aria-label="Full-width line"
                aria-pressed={isFit}
                title={isFit
                  ? 'Full-width line on: this line’s text is sized to fill the widget’s width. Click: its style’s size'
                  : 'Full-width line: size this line’s text to fill the widget’s width'}
                onclick={fitLine}
              />
            {/if}
            {#each ALIGN_BUTTONS as [a, label] (a)}
              <Button
                variant="ghost"
                icon="align-{a}"
                class={['widget-toolbar__align', lineAlign === a && 'is-on']}
                aria-label={label}
                aria-pressed={lineAlign === a}
                title="{label}: this line"
                onclick={() => alignLine(a)}
              />
            {/each}
            {@render marksText()}
          {/if}
          {#if cellEdit}
            <Button
              variant="ghost"
              icon="bold"
              disabled={!rich?.selected}
              aria-label="Bold"
              aria-pressed={!!rich?.bold}
              title="Bold: the selected text"
              onclick={() => mark('b')}
            />
            <Button
              variant="ghost"
              icon="italic"
              disabled={!rich?.selected}
              aria-label="Italic"
              aria-pressed={!!rich?.italic}
              title="Italic: the selected text"
              onclick={() => mark('i')}
            />
            <span class="widget-toolbar__anchor" bind:this={linkBtn}>
              <Button
                variant="ghost"
                icon="link"
                disabled={!rich?.selected && !rich?.link}
                aria-label="Link"
                title="Link: the selected text, or the link the caret is in"
                onclick={openLink}
              />
            </span>
            <Button
              variant="ghost"
              title="Add a row"
              onclick={() => writeRows(addRow(widget.rows, (rich.row ?? 0) + 1))}>+ Row</Button
            >
            <Button
              variant="ghost"
              title="Add a column"
              onclick={() => writeRows(addCol(widget.rows, (rich.col ?? 0) + 1))}>+ Col</Button
            >
            <Button
              variant="ghost"
              title="Delete this row"
              onclick={() => writeRows(removeRow(widget.rows, rich.row ?? 0))}>× Row</Button
            >
            <Button
              variant="ghost"
              title="Delete this column"
              onclick={() => writeRows(removeCol(widget.rows, rich.col ?? 0))}>× Col</Button
            >
          {/if}
        </div>
      </div>
      <div class="widget-toolbar__row">
        {#if editing && !cellEdit}{@render marksProperty()}{/if}
        <div class="widget-toolbar__rest">
          {#if hasText && level === 0}<span class="widget-toolbar__div" aria-hidden="true"
            ></span>{/if}
          <Button
            variant="ghost"
            icon="up-down"
            class={['widget-toolbar__auto', auto && 'is-on']}
            aria-label="Auto height"
            aria-pressed={auto}
            title={auto
              ? 'Auto height: as tall as its content (click: fixed rows)'
              : 'Auto height: off (click: as tall as its content)'}
            onclick={toggleAuto}
          />
          <InfoHelp label="About Size"
            ><b>Auto height</b> (this switch): as tall as its content; it grows with its text. Off,
            its height is a fixed number of rows (Layout tab: <b>Rows</b>, or <b>Aspect</b>: its
            width × a ratio). Auto height and Aspect widgets resize only from their sides. A widget
            that grows covers the ones under it unless they are linked to it.</InfoHelp
          >
          <span class="widget-toolbar__size">{sizeText}</span>
          <InfoHelp label="About the grid"
            ><b>The grid</b>: a section is 120 columns wide on Desktop, 60 on Phone; rows are cells
            as tall as they are wide. It shows while a widget is selected. Drag the widget to move
            it, its handles to resize it: it snaps to the cells. Arrow keys nudge it (Shift: 5).
            <b>Shift+Arrow</b> also pushes the linked widgets below: that is how you make room between
            sections. Esc deselects. Here: width × height · row × column.</InfoHelp
          >
        </div>
      </div>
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
          <span class="widget-toolbar__grp"
            >{editing ? 'This line' : 'Its first line'} · Theme › Typography</span
          >
        {/snippet}
        {#snippet option(o)}
          <span class={['widget-toolbar__style', `widget-toolbar__style--${o.value}`]}
            >{o.label}</span
          >
          <span class="option-list-item__hint"
            >{o.value === 'label' ? 'CAPS · P' : o.tag.toUpperCase()}</span
          >
        {/snippet}
      </Dropdown>
    {:else if open === 'property' && propertyBtn}
      <Dropdown
        open
        anchor={propertyBtn}
        groups={propertyGroups}
        bind:active={propertyActive}
        label="Insert a property"
        onpick={pickProperty}
        onclose={() => (open = null)}
      >
        {#snippet option(o)}
          {#if o.back}
            <i class="fa-solid fa-chevron-left" aria-hidden="true"></i><span>{o.label}</span>
          {:else if o.chip}
            <span class="widget-toolbar__chip">{'{' + o.label + '}'}</span><span
              class="option-list-item__hint">{o.hint}</span
            >
          {:else}
            <span>{o.label}</span><span class="option-list-item__hint">{o.hint}</span>
          {/if}
        {/snippet}
      </Dropdown>
    {:else if open}
      <div
        bind:this={popEl}
        class={[
          'widget-toolbar__pop',
          open === 'link' && 'is-link',
          popUp && 'is-up',
        ]}
        style="left: {anchor}px; max-height: {popMax ? `${popMax}px` : 'none'}"
      >
        {#if open === 'link'}
          <div class="widget-toolbar__link">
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
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .widget-toolbar {
    position: absolute;
    z-index: var(--z-toolbar);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
    pointer-events: none;

    .widget-toolbar__bar {
      pointer-events: none;

      > :global(*),
      .widget-toolbar__row {
        pointer-events: auto;
      }
    }

    .widget-toolbar__pop {
      pointer-events: auto;
    }

    &.is-hidden {
      visibility: hidden;
      pointer-events: none;
    }

    &.is-dragging {
      pointer-events: none;
    }

    &.is-moving {
      visibility: hidden;
      pointer-events: none;
    }
  }

  .widget-toolbar__bar {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1);
    border-radius: var(--radius-md);
    @include surface(var(--c-card));
    background: var(--c-card);
    color: var(--c-text);
    box-shadow: 0 var(--space-2) var(--space-5) var(--black-a40);
  }

  .widget-toolbar__row,
  .widget-toolbar__rest {
    display: contents;
  }

  .widget-toolbar__bar.is-two-rows {
    flex-direction: column;
    align-items: flex-start;

    display: grid;
    grid-template-columns: max-content max-content;
    row-gap: var(--space-1);

    .widget-toolbar__row {
      display: grid;
      grid-template-columns: subgrid;
      grid-column: 1 / -1;
      align-items: center;
      column-gap: var(--space-1);
    }

    .widget-toolbar__rest {
      display: flex;
      align-items: center;
      gap: var(--space-1);
    }
  }

  .widget-toolbar__anchor {
    display: inline-flex;
    flex: none;
  }

  :global(.button.button--ghost.widget-toolbar__fit.is-on),
  :global(.button.button--ghost.widget-toolbar__align.is-on) {
    background: var(--c-text);
    color: var(--c-on-light);
  }

  .widget-toolbar__div {
    flex: none;
    width: 1px;
    // stylelint-disable-next-line local/grid-4px
    height: 18px;
    // stylelint-disable-next-line local/grid-4px
    margin: 0 2px;
    background: var(--gray-38);
  }

  :global(.button.button--ghost.widget-toolbar__auto.is-on) {
    background: var(--gray-21);
    box-shadow: inset 0 0 0 1px var(--gray-38);
    color: var(--c-accent);
  }

  .widget-toolbar__size {
    flex: none;
    width: 16ch;
    padding-right: var(--space-2);
    color: color-mix(in srgb, var(--c-text-strong) 55%, transparent);
    font-size: var(--fs-base);
    white-space: nowrap;
  }

  .widget-toolbar__style {
    justify-content: flex-start;
    gap: var(--space-2);
    width: 136px;
  }

  :global(.widget-toolbar__style > span) {
    flex: 1;
    text-align: left;
  }

  .widget-toolbar__style-icon {
    color: var(--c-widget-accent);
    font-size: var(--fs-2xs);
  }

  .widget-toolbar__bar.is-two-rows :global(.widget-toolbar__property) {
    justify-content: flex-start;
    width: 100%;
  }

  .widget-toolbar__property:not(:disabled) {
    color: var(--c-widget-accent);
  }

  .widget-toolbar__caret {
    font-size: var(--fs-2xs);
  }

  .widget-toolbar__pop {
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
    box-shadow: 0 var(--space-2) var(--space-5) var(--black-a40);

    &.is-link {
      @include surface(var(--c-card));
    }

  }

  .widget-toolbar__grp {
    padding: var(--space-2) var(--space-2) var(--space-1);
    color: var(--c-text-soft);
    @include micro-caps;
  }

  .widget-toolbar__link {
    @include stack(var(--space-2));
    min-width: 0;
  }

  .widget-toolbar__chip {
    flex: none !important;
    padding: 0 var(--space-1);
    border-radius: var(--radius-xs);
    background: color-mix(in srgb, var(--c-widget-accent) 16%, transparent);
    color: var(--c-widget-accent);
  }

  .widget-toolbar__style--title,
  .widget-toolbar__style--heading,
  .widget-toolbar__style--subheading,
  .widget-toolbar__style--statement {
    font-family: var(--sty-display, inherit);
  }

  .widget-toolbar__style--paragraph,
  .widget-toolbar__style--label,
  .widget-toolbar__style--small {
    font-family: var(--sty-body, inherit);
  }

  .widget-toolbar__style--title {
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
  }

  .widget-toolbar__style--heading {
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
  }

  .widget-toolbar__style--subheading {
    font-weight: var(--fw-semibold);
  }

  .widget-toolbar__style--statement {
    font-size: var(--fs-md);
  }

  .widget-toolbar__style--label {
    @include micro-caps;
  }

  .widget-toolbar__style--small {
    font-size: var(--fs-xs);
  }
</style>
