<script>
  import Field from '../fields/Field.svelte';
  import SectionIcon from './SectionIcon.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { setPhoneHeight, setSection, setSectionRows } from '../../layout-ops.js';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import {
    anchorOf,
    heightOf,
    MAX_MIN_ROWS,
    phoneMinRowsOf,
    phoneHeightOf,
    nameProblems,
    rowsOf,
  } from '../../../render/layout/index.js';

  let { live, bridge = null, file, at, sections } = $props();
  const s = $derived(sections[at] || {});

  const HEIGHTS = [
    ['custom', 'Custom: a number of rows (space below the widgets)', 'rows'],
    ['auto', 'Auto: as tall as its widgets', 0],
    ['third', 'At least 1/3 of the screen', 1 / 3],
    ['half', 'At least 1/2 of the screen', 1 / 2],
    ['full', 'At least the full screen', 1],
  ];
  const WIDTHS = [
    ['contained', 'Contained: inside the page margins', 'inside'],
    ['full', 'Full width: edge to edge', 'edge'],
  ];
  const widthOf = (s) => (s.width === 'full' ? 'full' : 'contained');

  const changed = (at, key) => live.changed(file, `/sections/${at}/${key}`);
  const set = (at, patch, key) => setSection(live.store, file, at, patch, key);
  const pick = (at, key, value, now) => {
    if (value === now) return;
    if (key === 'phoneHeight') return setPhoneHeight(live.store, file, at, value);
    if (key !== 'height') return set(at, { [key]: value });
    const s = sections[at];
    set(at, {
      height: value,
      rows:
        value === 'custom' ? { min: s.rows?.min || shownRows(s, false) || rowsOf(s) } : undefined,
    });
  };
  const shownRows = (s, phone) => {
    if (!s?.id || phone !== phoneView) return 0;
    const el = bridge?.doc?.querySelector(`[data-sec="${CSS.escape(s.id)}"]`);
    return parseInt(el?.style.getPropertyValue('--frows'), 10) || 0;
  };
  const phoneView = $derived(ui.viewport === 'phone');
  const rowsShown = (s) =>
    ui.secRows?.id === s.id
      ? ui.secRows.rows
      : phoneView
        ? phoneMinRowsOf(s)
        : (s.rows?.min ?? rowsOf(s));
  const setMinRows = (at, v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return;
    setSectionRows(live.store, file, at, v, {
      phone: phoneView,
      key: `section:${file}#${at}/${phoneView ? 'phone/' : ''}rows/min`,
    });
  };
  const setName = (at, name) =>
    set(at, { name: String(name ?? '').trim() ? name : undefined }, `section:${file}#${at}/name`);
  const problems = $derived(nameProblems(sections));
  const anchors = $derived(sections.map((s) => anchorOf(s.name)));
  const hintOf = (s, at) => {
    if (problems[at]) return `⚠ ${problems[at]}`;
    const a = anchors[at];
    const twin = a ? anchors.findIndex((b, i) => i !== at && b === a) : -1;
    if (twin >= 0) return `⚠ #${a} is also section ${twin + 1}'s anchor`;
    return a ? `#${a}` : 'Optional: a #link to this section';
  };
</script>

{#snippet widthIcon(band)}
  <SectionIcon kind="width" arg={band} />
{/snippet}

{#snippet choices(at, key, title, options, now, icon, reset = null)}
  {@const id = `${sections[at].id}-${key}`}
  {@const ptr = key === 'phoneHeight' ? 'phone/height' : key}
  <Field
    edit="{file}#/sections/{at}/{ptr}"
    label={title}
    labelId={id}
    unsaved={changed(at, ptr)}
    reset={reset && {
      on: reset.on,
      run: reset.run,
      title: 'Reset phone height (follow the desktop)',
      label: 'Reset phone height',
    }}
  >
    {#snippet tip()}{#if key === 'width'}<b>Width</b>: <b>contained</b> keeps the section inside the
        page margins, <b>full width</b> runs it from edge to edge.{:else}<b>Height</b>: how tall the
        section is: a number of rows, as tall as its content, or a third, half or all of the screen.
        Content is always centred.{/if}{/snippet}
    <SegmentedControl
      variant="hset"
      labelledby={id}
      options={options.map(([value, text, arg]) => ({ value, text, arg }))}
      value={now}
      onchange={(value) => pick(at, key, value, now)}
    >
      {#snippet content(o)}{@render icon(o.arg)}{/snippet}
    </SegmentedControl>
  </Field>
{/snippet}

{#snippet heightIcon(share)}
  <SectionIcon kind="height" arg={share} />
{/snippet}

<div class="section-settings__fields">
  <Field
    edit="{file}#/sections/{at}/name"
    label="Name"
    bare
    value={s.name ?? ''}
    help={hintOf(s, at)}
    unsaved={changed(at, 'name')}
    onvalue={(name) => setName(at, name)}
  />
  <div class="section-settings__size">
    {#if phoneView}
      {@render choices(
        at,
        'phoneHeight',
        s.phone?.height ? 'Phone height' : 'Phone height (desktop)',
        HEIGHTS,
        phoneHeightOf(s),
        heightIcon,
        {
          on: !!s.phone?.height,
          run: () => setPhoneHeight(live.store, file, at, undefined),
        },
      )}
    {:else}
      {@render choices(at, 'height', 'Height', HEIGHTS, heightOf(s), heightIcon)}
    {/if}
    {@render choices(at, 'width', 'Width', WIDTHS, widthOf(s), widthIcon)}
  </div>
  {#if (phoneView ? phoneHeightOf(s) : heightOf(s)) === 'custom'}
    <Field
      edit="{file}#/sections/{at}/{phoneView ? 'phone/' : ''}rows/min"
      label={phoneView ? 'Phone rows' : 'Rows'}
      type="number"
      min={1}
      max={MAX_MIN_ROWS}
      half
      value={rowsShown(s)}
      help={phoneView
        ? 'Phone only; unset: half the desktop rows'
        : 'Rows below the last widget are space (phones: their own, or half)'}
      unsaved={changed(at, phoneView ? 'phone/rows/min' : 'rows/min')}
      onvalue={(v) => setMinRows(at, v)}
    />
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .section-settings__fields > :global(:first-child .field__help) {
    text-align: right;
  }

  .section-settings__size {
    display: grid;
    grid-template-columns: max-content max-content;
    gap: var(--gap-fields);
    justify-content: start;
  }
</style>
