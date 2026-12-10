<script>
  import ResetArrow from './ResetArrow.svelte';
  import { untrack } from 'svelte';
  import Field from './Field.svelte';
  import RoleColorsPicker from './RoleColorsPicker.svelte';
  import Collapsible from './Collapsible.svelte';
  import ColorSlot from './ColorSlot.svelte';
  import Button from './Button.svelte';
  import ColorPickerPopover from './ColorPickerPopover.svelte';
  import { ui } from './ui.svelte.js';
  import { THEME } from '../../render/files.js';
  import {
    DEFAULT_ROLE_COLORS,
    PALETTE_SIZE,
    PALETTE_SLOT_NAMES,
    ROLES,
    SMART,
    TEMPLATE_ROLES,
    ROLE_COLORS,
    roleColorsClass,
  } from '../../render/colors.js';
  import { templatePickerGroups, PRESETS } from '../../widgets/list/presets.js';
  import { atLimit, stepNumber } from '../lib/number-step.js';
  import SegmentedControl from './SegmentedControl.svelte';
  import {
    buttonModeValue,
    contrastIndex,
    contrastText,
    customCount,
    defaultPaletteOf,
    isCustomSlot,
    isHexColor,
    longHex,
    opacityEdit,
    opacityPointer,
    opacityRow,
    paletteEdit,
    paletteShown,
    previewOf,
    roleEdit,
    roleResetEdit,
    roleRow,
    rolePointer,
    siteRoleColorsOf,
    swatchOf,
    TEXT_STYLE_ROWS,
    roleColorsLabel,
  } from '../lib/role-colors.js';
  import Hint from './Hint.svelte';

  let { live, bridge } = $props();

  const theme = () => live.get(THEME, '') || {};
  const opts = (ptr) => ({ key: `color:${THEME}#${ptr}`, source: 'panel' });

  const palette = $derived(paletteShown(theme()));
  const defaults = $derived(defaultPaletteOf(theme()));
  function setSlot(i, hex) {
    const v = paletteEdit(theme(), i, hex);
    if (v !== null) live.store.set(THEME, '/palette', v, opts(`/palette/${i}`));
  }

  function pick(spec, value) {
    const edit = roleEdit(theme(), spec, value);
    if (edit) live.store.set(THEME, edit.ptr, edit.value, opts(edit.ptr));
  }
  function resetRole(spec) {
    if (!opacityRow(theme(), spec)) return pick(spec, undefined);
    const edit = roleResetEdit(theme(), spec);
    live.store.set(THEME, edit.ptr, edit.value, opts(rolePointer(spec)));
  }

  const OPACITY_STEP = 5;
  function setOpacity(spec, pct) {
    const edit = opacityEdit(theme(), spec, pct);
    if (edit) live.store.set(THEME, edit.ptr, edit.value, opts(edit.ptr));
  }
  function stepOpacity(spec, op, dir, input) {
    const next = stepNumber({
      value: op.own,
      placeholder: String(op.inherited),
      min: 0,
      max: 100,
      step: OPACITY_STEP,
      dir,
    });
    if (next === null) return;
    if (input) input.value = String(next);
    setOpacity(spec, next);
  }
  function typeOpacity(spec, e) {
    const raw = e.currentTarget.value.trim();
    if (raw === '') return setOpacity(spec, undefined);
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 0 && n <= 100) setOpacity(spec, n);
  }

  const SLOTS = Array.from({ length: PALETTE_SIZE }, (_, i) => i + 1);
  const BUTTON_CHOICES = [
    ['color', 'Color'],
    ['glass', 'Glass'],
    ['transparent', 'Transparent'],
  ];

  let custom = $state(null);
  const customRow = $derived(custom ? roleRow(theme(), custom.spec) : null);
  const customHex = $derived(customRow && isHexColor(customRow.shown) ? longHex(customRow.shown) : '');
  const customSwatch = $derived(customRow ? swatchOf(theme(), customRow.shown) : '');
  function closeCustom() {
    custom = null;
  }
  function openCustom(spec, e) {
    const anchor = e.currentTarget;
    if (custom?.anchor === anchor) {
      closeCustom();
      return;
    }
    custom = { spec, anchor };
  }

  const foldKey = (name, what) => `theme-color:${name}:${what}`;
  const isOpen = (name, what) => !!ui.sections[foldKey(name, what)];
  const toggle = (name, what) => (ui.sections[foldKey(name, what)] = !isOpen(name, what));

  let templateOf = $state({});
  const templateOptions = $derived.by(() => {
    const own = Object.entries(live.content?.templates || {})
      .map(([id, tpl]) => ({ value: id, label: tpl?.name || id }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return templatePickerGroups(own);
  });
  const templateFor = (name) => templateOf[name] || PRESETS[0].id;
  const contrasts = $derived.by(() => {
    const t = theme();
    const out = {};
    for (const [name] of ROLE_COLORS) {
      out[name] = contrastIndex(t, name, null);
      if (isOpen(name, 'templates')) {
        const id = templateFor(name);
        out[`${name}:${id}`] = contrastIndex(t, name, id);
      }
    }
    return out;
  });

  const site = $derived(siteRoleColorsOf(theme()));

  let smart = $state({});
  const themeKey = $derived(JSON.stringify([theme().palette, theme().roleColors, theme().roleColorsName]));
  $effect(() => {
    themeKey;
    ui.previewVersion;
    const doc = bridge.doc;
    if (!doc?.body) return;
    untrack(() => {
      const box = doc.createElement('div');
      box.setAttribute('aria-hidden', 'true');
      box.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;inset:0 auto auto 0';
      for (const [name] of ROLE_COLORS) {
        const el = doc.createElement('div');
        el.className = roleColorsClass(name);
        for (const s of SMART) {
          const dot = doc.createElement('i');
          dot.style.background = `var(${s.var})`;
          el.append(dot);
        }
        box.append(el);
      }
      doc.body.append(box);
      const win = doc.defaultView;
      const out = {};
      [...box.children].forEach((el, t) => {
        out[ROLE_COLORS[t][0]] = [...el.children].map((dot) => win.getComputedStyle(dot).backgroundColor);
      });
      box.remove();
      smart = out;
    });
  });
</script>

{#snippet roleRowView(spec)}
  {@const row = roleRow(theme(), spec)}
  {@const ptr = rolePointer(spec)}
  {@const following = !!row.follows && !row.custom}
  {@const swatches = !row.glass || row.mode === 'color'}
  {@const hex = isHexColor(row.shown)}
  {@const op = opacityRow(theme(), spec)}
  {@const opPtr = op ? opacityPointer(spec) : ''}
  {@const resettable = row.custom || op?.own !== undefined}
  {@const contrast = spec.textStyle
    ? null
    : contrastText(contrasts[spec.template ? `${spec.roleColors}:${spec.template}` : spec.roleColors]?.get(spec.key))}
  <div
    class={['color-element__role', following && 'is-following']}
    data-edit="{THEME}#{ptr}"
    title={row.custom ? (row.follows ? 'Its own color' : 'Its own color (not the default)') : undefined}
  >
    <Field
      label={row.label}
      unsaved={live.changed(THEME, ptr) || (op && live.changed(THEME, opPtr))}
      type="none"
    >
      {#snippet labelContent()}
        <span class="color-element__role-name">{row.label}</span>
        {#if row.follows}<span class="color-element__role-follows"
            >{following ? `follows ${row.follows}` : ''}</span
          >{/if}
      {/snippet}
      {#snippet actions()}
        <span class={['color-element__role-hex', hex && 'is-on']}>{hex ? longHex(row.shown) : ''}</span>
        {#if op}{@render opacity(spec, row, op)}{/if}
        {#if op}<span class="color-element__role-end">{@render reset(spec, row, resettable)}</span>
        {:else}{@render reset(spec, row, resettable)}{/if}
      {/snippet}
    </Field>
    {#if row.glass}
      <div class="color-element__role-ctl">
        <SegmentedControl
          class="color-element__role-mode"
          label="{row.label}: fill"
          options={BUTTON_CHOICES.map(([value, text]) => ({ value, text }))}
          value={row.mode}
          onchange={(mode) => pick(spec, buttonModeValue(theme(), spec, mode))}
        />
      </div>
    {/if}
    <div
      class={['color-element__swatches', !swatches && 'is-off']}
      role="radiogroup"
      aria-label="{row.label}: color"
      aria-disabled={!swatches || undefined}
      inert={!swatches || undefined}
    >
      {#each SLOTS as slot (slot)}
        <button
          type="button"
          role="radio"
          class="color-element__swatch"
          aria-checked={swatches && row.shown === slot}
          style:--swatch={palette[slot - 1]}
          title="{PALETTE_SLOT_NAMES[slot - 1]} · {palette[slot - 1]}"
          aria-label={PALETTE_SLOT_NAMES[slot - 1]}
          onclick={() => pick(spec, slot)}
        ></button>
      {/each}
      {#if row.transparent && !row.glass}
        <button
          type="button"
          role="radio"
          class="color-element__swatch color-element__swatch--transparent"
          aria-checked={row.shown === 'transparent'}
          title="Transparent: no fill"
          aria-label="Transparent"
          onclick={() => pick(spec, 'transparent')}><i class="fa-solid fa-ban" aria-hidden="true"></i></button
        >
      {/if}
      <button
        type="button"
        class={['color-element__swatch', 'color-element__swatch--custom', swatches && hex && 'is-set']}
        aria-haspopup="dialog"
        aria-expanded={!!custom && rolePointer(custom.spec) === ptr}
        style:--swatch={swatches && hex ? longHex(row.shown) : null}
        title={hex ? `Custom · ${longHex(row.shown)}` : 'A custom color'}
        aria-label={hex ? `Custom color, picked: ${longHex(row.shown)}` : 'Custom color'}
        onclick={(e) => openCustom(spec, e)}><i class="fa-solid fa-eyedropper" aria-hidden="true"></i></button
      >
    </div>
    {#if contrast}
      <p class={['color-element__role-contrast', contrast.verdict === 'Fail' && 'is-fail', contrast.verdict === 'Pass' && 'is-pass']}>
        {#if contrast.ratio}<b>{contrast.ratio}</b>{/if}
        {#if contrast.verdict}<b>{contrast.verdict}</b>{/if}
        <span>{contrast.need}</span>
      </p>
    {/if}
  </div>
{/snippet}

{#snippet reset(spec, row, on)}
  {#if on}
    <ResetArrow
      title={row.follows ? `Follow ${row.follows} again` : 'Use the default'}
      label={row.follows ? `${row.label}: follow ${row.follows} again` : `${row.label}: use the default`}
      onclick={() => resetRole(spec)}
    />
  {/if}
{/snippet}

{#snippet opacity(spec, row, op)}
  {@const off = op.off}
  <span
    class={['color-element__opacity', off && 'is-off', op.own === undefined && 'is-inherited']}
    title={off ? 'No color to make see-through' : `Opacity: ${op.shown}%`}
  >
    <input
      class="color-element__opacity-input"
      type="number"
      inputmode="numeric"
      min="0"
      max="100"
      step="1"
      placeholder={String(op.inherited)}
      aria-label="{row.label}: opacity (%)"
      disabled={off}
      value={op.own ?? ''}
      oninput={(e) => typeOpacity(spec, e)}
    /><span class="color-element__opacity-pct" aria-hidden="true">%</span>
    {#each [-1, 1] as dir (dir)}
      <button
        type="button"
        class="color-element__opacity-step"
        tabindex="-1"
        aria-label="{row.label}: opacity {dir < 0 ? 'down' : 'up'}"
        title={dir < 0 ? 'Less opaque' : 'More opaque'}
        disabled={off ||
          atLimit({ value: op.own, placeholder: String(op.inherited), min: 0, max: 100, dir })}
        onmousedown={(e) => e.preventDefault()}
        onclick={(e) => stepOpacity(spec, op, dir, e.currentTarget.parentElement.querySelector('input'))}
        ><i class="fa-solid {dir < 0 ? 'fa-minus' : 'fa-plus'}" aria-hidden="true"></i></button
      >
    {/each}
  </span>
{/snippet}

{#snippet fold(name, what, text, children)}
  {@const open = isOpen(name, what)}
  <div class="color-element__fold">
    <button
      type="button"
      class="color-element__fold-toggle"
      aria-expanded={open}
      onclick={() => toggle(name, what)}
    >
      <i class="fa-solid fa-chevron-right color-element__fold-caret" aria-hidden="true"></i>
      {text}
    </button>
    {#if open}<div class="color-element__fold-body">{@render children()}</div>{/if}
  </div>
{/snippet}

{#snippet chip(name)}
  {@const p = previewOf(theme(), name)}
  <span
    class={['color-element__chip', !p.background && 'is-transparent']}
    style:--chip-bg={p.background || 'transparent'}
    style:--chip-fg={p.title || 'currentColor'}
    style:--tx={p.text || 'currentColor'}
    style:--ac={p.accent || 'currentColor'}
    aria-hidden="true"
  >
    <b>Aa</b><span class="color-element__chip-line"></span><span class="color-element__chip-dot"></span>
  </span>
{/snippet}

<div class="color-element">
  <Hint flush>
    The site's 5 colors and the 5 role colors that give them jobs. A section, the header and the
    footer use one; the rest of the page uses the site's. A reset arrow marks a color of its own
    (not the default).
  </Hint>

  <Collapsible key="theme-color:palette" title="Palette" unsaved={live.changed(THEME, '/palette')}>
    <div class="fields">
      {#each SLOTS as slot, i (slot)}
        <ColorSlot
          {live}
          edit="{THEME}#/palette/{i}"
          name={PALETTE_SLOT_NAMES[i]}
          hex={palette[i]}
          unsaved={live.changed(THEME, `/palette/${i}`)}
          onpick={(hex) => setSlot(i, hex)}
          reset={{
            on: isCustomSlot(theme(), i),
            label: `${PALETTE_SLOT_NAMES[i]}: use the default`,
            title: `Use the default (${defaults[i]})`,
            run: () => setSlot(i, undefined),
          }}
        />
      {/each}
    </div>
  </Collapsible>

  {#each ROLE_COLORS as [name, label] (name)}
    <Collapsible
      key="theme-color:{name}"
      title={label}
      name={name === site ? 'Site role colors' : ''}
      open={false}
      unsaved={live.changed(THEME, `/roleColors/${name}`)}
      class="color-element__colors"
    >
      {#snippet bar()}
        <span class="color-element__colors-reset">
          {#if customCount(theme(), name) > 0}
            <ResetArrow
              title="Use the default colors"
              label="{label}: use the default colors"
              onclick={() => live.store.set(THEME, `/roleColors/${name}`, undefined, opts(`/roleColors/${name}`))}
            />
          {/if}
        </span>
        {@render chip(name)}
      {/snippet}
      <div class="color-element__roles" data-role-colors={name}>
        {#each ROLES as r (r.key)}
          {@render roleRowView({ roleColors: name, key: r.key })}
          {#if r.key === 'text'}
            {#each TEXT_STYLE_ROWS as textStyle (textStyle)}
              {@render roleRowView({ roleColors: name, textStyle })}
            {/each}
          {/if}
        {/each}
        {#snippet templates()}
          {@const id = templateFor(name)}
          <Field
            edit="{THEME}#/roleColors/{name}/templates"
            label="Template"
            type="select"
            options={templateOptions}
            value={id}
            onvalue={(v) => (templateOf = { ...templateOf, [name]: v })}
          />
          {#each TEMPLATE_ROLES as key (key)}
            {@render roleRowView({ roleColors: name, key, template: id })}
            {#if key === 'text'}
              {#each TEXT_STYLE_ROWS as textStyle (textStyle)}
                {@render roleRowView({ roleColors: name, textStyle, template: id })}
              {/each}
            {/if}
          {/each}
        {/snippet}
        {@render fold(name, 'templates', 'Templates', templates)}
        <div class="color-element__smart" aria-label="Smart colors (worked out, read only)">
          <Field label="Smart colors">
            <div class="color-element__smart-row">
              {#each SMART as s, i (s.name)}
                <span
                  class="color-element__smart-dot"
                  style:--swatch={smart[name]?.[i] || 'transparent'}
                  title="{s.name}: {s.rule}"
                ></span>
              {/each}
            </div>
          </Field>
        </div>
      </div>
    </Collapsible>
  {/each}

  <RoleColorsPicker
    {live}
    file={THEME}
    ptr="/roleColorsName"
    fallback={DEFAULT_ROLE_COLORS}
    label="Site role colors"
    help={`The page, the header and every section that picks none. ${roleColorsLabel(DEFAULT_ROLE_COLORS)} by default.`}
  />
</div>

<ColorPickerPopover
  open={!!custom}
  anchor={custom?.anchor}
  label={customRow?.label || 'Custom color'}
  value={customHex || customSwatch || '#000000'}
  onchange={(v) => pick(custom.spec, v)}
  onclose={closeCustom}
  {live}
  holdKey={custom ? `color:${THEME}#${rolePointer(custom.spec)}` : ''}
>
  {#snippet head()}
    <div class="color-element__pick-bar">
      <Button variant="ghost" icon="arrow-left" aria-label="Back" onclick={closeCustom} />
      <span class="color-element__pick-name">{customRow.label}</span>
    </div>
  {/snippet}
</ColorPickerPopover>

<style lang="scss">
  @use '../styles/mixins' as *;

  .color-element {
    @include stack(var(--space-3));
  }


  .color-element__role-hex {
    flex: none;
    min-width: 7.5ch;
    color: var(--c-text-faint);
    font-variant-numeric: tabular-nums;
    text-transform: none;
    letter-spacing: 0;
    visibility: hidden;

    &.is-on {
      visibility: visible;
    }
  }

  .color-element__pick-bar {
    @include row(var(--space-2));
    min-height: var(--size-control);
  }

  .color-element__pick-name {
    @include ellipsis;
    min-width: 0;
    color: var(--c-text-strong);
    font-weight: 500;
  }

  .color-element__chip {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--space-1);
    box-sizing: border-box;
    width: 64px;
    height: 20px;
    margin-left: auto;
    padding: 0 var(--space-1);
    border-radius: var(--radius-sm);
    background: var(--chip-bg);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--white) 24%, transparent);
    font-size: var(--fs-sm);
    line-height: 20px;
    letter-spacing: 0;
    text-transform: none;

    &.is-transparent {
      box-shadow: inset 0 0 0 1px var(--c-line);
      outline: 1px dashed var(--c-text-faint);
      outline-offset: -1px;
    }

    b {
      color: var(--chip-fg);
      font-weight: 500;
    }
  }

  .color-element__chip-line {
    flex: 1;
    height: 1px;
    background: color-mix(in srgb, var(--tx) 70%, transparent);
  }

  .color-element__chip-dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: var(--radius-round);
    background: var(--ac);
  }

  .color-element__roles {
    @include stack(var(--space-2));
  }

  .color-element__role {
    position: relative;
    padding-left: var(--space-3);
  }

  .color-element__role-name {
    flex: none;
  }

  .color-element__role-follows {
    @include ellipsis;
    min-width: 0;
    color: var(--c-text-faint);
    text-transform: none;
    letter-spacing: 0;
  }

  .color-element__role.is-following .color-element__swatches {
    opacity: var(--o-disabled);
    transition: opacity var(--dur-fast);
  }

  .color-element__role.is-following:hover .color-element__swatches,
  .color-element__role.is-following:focus-within .color-element__swatches {
    opacity: 1;
  }

  .color-element__role-end {
    display: grid;
    place-items: center;
    flex: none;
    width: var(--reset-size, 16px);
    height: var(--reset-size, 16px);

    > :global(.reset-arrow) {
      margin-left: 0;
    }
  }

  .color-element__opacity {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: stretch;
    height: var(--size-label);
    margin-left: auto;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--field-bg);
    color: var(--c-text);
    text-transform: none;
    letter-spacing: 0;

    &::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      box-shadow: inset 0 0 0 1px var(--c-line);
      pointer-events: none;
      z-index: 1;
    }

    &:focus-within::after {
      box-shadow: var(--focus-ring);
    }

    &.is-inherited .color-element__opacity-pct {
      color: var(--text-quiet);
    }

    &.is-off {
      opacity: var(--o-disabled);
    }
  }

  .color-element__opacity-input {
    box-sizing: content-box;
    width: 3ch;
    min-width: 0;
    padding: 0 0 0 var(--space-1);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-variant-numeric: tabular-nums;
    line-height: var(--size-label);
    text-align: right;
    outline: none;
    appearance: textfield;

    &::-webkit-inner-spin-button,
    &::-webkit-outer-spin-button {
      appearance: none;
      margin: 0;
    }

    &::placeholder {
      color: var(--text-quiet);
    }
  }

  .color-element__opacity-pct {
    padding: 0 var(--space-1) 0 1px;
    line-height: var(--size-label);
  }

  .color-element__opacity-step {
    display: grid;
    place-items: center;
    width: var(--size-label);
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-text-muted);
    font-size: var(--fs-2xs);
    cursor: pointer;

    &:last-child {
      border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    }

    &:hover:not(:disabled) {
      background: var(--field-hover);
      color: var(--c-text);
    }

    &:disabled {
      opacity: var(--o-disabled);
      cursor: default;
    }
  }

  .color-element__role-contrast {
    @include ellipsis;
    margin: var(--space-1) 0 0;
    color: var(--c-text-faint);
    font-size: var(--fs-xs);
    line-height: 16px;

    b {
      margin-right: var(--space-1);
      font-weight: 500;
    }

    &.is-pass b {
      color: var(--c-success);
    }

    &.is-fail b {
      color: var(--c-error);
    }
  }

  .color-element__colors-reset {
    display: grid;
    place-items: center;
    flex: none;
    width: 16px;
    height: 20px;

    > :global(.reset-arrow) {
      margin-left: 0;
    }
  }

  .color-element__role-ctl {
    display: flex;
    height: var(--size-control);
    margin-bottom: var(--space-1);
  }

  .color-element__role-ctl > :global(.color-element__role-mode) {
    flex: 1;
  }

  .color-element__swatches {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: var(--space-1);
    height: var(--size-control);

    &.is-off {
      opacity: var(--o-disabled);
    }
  }

  .color-element__swatch {
    display: grid;
    place-items: center;
    min-width: 0;
    height: var(--size-control);
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: var(--swatch, var(--field-bg));
    box-shadow: inset 0 0 0 1px var(--c-line);
    color: var(--c-text-muted);
    font-size: var(--fs-sm);
    transition: box-shadow var(--dur-fast);
    cursor: pointer;

    &:hover {
      color: var(--c-text);
    }

    &[style*='--swatch'] {
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--white) 24%, transparent);
    }

    &[aria-checked='true'],
    &.color-element__swatch--custom.is-set {
      box-shadow:
        inset 0 0 0 2px var(--focus-line),
        inset 0 0 0 3px var(--c-surface);
    }

    &:focus-visible {
      outline: 1px solid var(--focus-line);
      outline-offset: 2px;
    }
  }

  .color-element__swatch--custom.is-set i {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--c-surface) 70%, transparent);
    color: var(--c-text);
  }

  .color-element__fold-toggle {
    display: block;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font: inherit;
    @include muted;
    line-height: 16px;
    letter-spacing: 0.04em;
    text-align: left;
    cursor: pointer;
    user-select: none;

    &[aria-expanded='true'] {
      color: var(--c-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .color-element__fold-caret {
    width: 1em;
    margin-right: var(--space-1);
    color: var(--c-text-faint);
    font-size: 0.95em;
    transition: rotate var(--dur-fast);

    [aria-expanded='true'] > & {
      rotate: 90deg;
    }
  }

  .color-element__fold-body {
    @include stack(var(--space-2));
    padding: 0 0 var(--space-2) var(--space-3);
  }

  .color-element__smart {
    padding: var(--space-2) 0 0 var(--space-3);
  }

  .color-element__smart-row {
    display: flex;
    gap: var(--space-1);
  }

  .color-element__smart-dot {
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: var(--radius-sm);
    background: var(--swatch);
    outline: 1px dashed var(--c-text-faint);
    outline-offset: 1px;
  }
</style>
