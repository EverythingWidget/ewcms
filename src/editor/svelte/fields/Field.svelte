<script>
  import Input from '../controls/Input.svelte';
  import ResetArrow from '../controls/ResetArrow.svelte';
  import { onDestroy } from 'svelte';
  import { parseInput as parseValue } from '../../../render/content/property-types.js';
  import { isSegments, isWhole } from '../../../render/layout/segments.js';
  import SegmentsInput from './SegmentsInput.svelte';
  import { segmentOfName } from './segments-input.js';
  import { showValue } from '../../lib/show-value.js';
  import { atLimit, stepNumber } from '../../lib/number-step.js';
  import { commitDelay } from '../../lib/commit-delay.js';
  import Button from '../controls/Button.svelte';
  import BusyIndicator from '../shell/BusyIndicator.svelte';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import Select from '../controls/Select.svelte';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import { countGroups } from '../../lib/property-groups.js';
  import PlacementPicker from './PlacementPicker.svelte';
  import DividerShapePicker from '../sections/DividerShapePicker.svelte';
  import SectionIcon from '../sections/SectionIcon.svelte';
  import EasePicker from '../animations/EasePicker.svelte';
  import CodeEditor from '../controls/CodeEditor.svelte';
  import RichField from './RichField.svelte';
  import Slider from '../controls/Slider.svelte';
  import { fallback, openMedia, imageLine, thumbUrl, media } from '../state/media.svelte.js';
  import { editorName, imageKeys, imageName } from '../../lib/editor-name.js';
  import Switch from '../controls/Switch.svelte';
  import ErrorMessage from '../controls/ErrorMessage.svelte';
  import { helpId } from '../../lib/help-texts.js';

  let {
    edit,
    label,
    value,
    type = 'text',
    source = '',
    onsource,
    placeholder: ownPlaceholder = '',
    fallbackImage = '',
    fallbackNote = '',
    hint = '',
    error = '',
    help = '',
    helpPart = '',
    helpButton = true,
    helpContent = undefined,
    helpVars = {},
    half = false,
    options = [],
    unset = '',
    unsaved = false,
    selected = false,
    onfocus,
    onvalue,
    oncommit = undefined,
    properties = null,
    itemLabel = '',
    formats = false,
    lists = [],
    listItems = null,
    names = null,
    resolved = '',
    bare = false,
    grab = null,
    remove = null,
    disabled = false,
    empty = false,
    reset = null,
    min = undefined,
    max = undefined,
    step = 1,
    children,
    actions,
    labelContent,
    hideLabel = false,
    labelId,
    labelFor,
    wrap = false,
    class: cls = '',
    view = 'edit',
    unit = '',
    suggestions = [],
    readValue,
    debounce = 0,
    open = false,
    gsap = null,
    axes = 'both',
    variant = '',
  } = $props();

  const uid = $props.id();
  let rootEl = $state();
  // the help text describes the field's controls (what takes focus), not the (i) or the buttons
  $effect(() => {
    const id = help ? helpId(help, helpPart) : undefined;
    const root = rootEl;
    if (!root) return;
    for (const c of root.querySelectorAll(
      'input, textarea, select, [contenteditable], [role="combobox"], [role="radiogroup"], [role="radio"], [aria-haspopup]',
    )) {
      if (c.closest('.field') !== root) continue;
      if (id) c.setAttribute('aria-describedby', id);
      else if (c.getAttribute('aria-describedby')?.startsWith('help-'))
        c.removeAttribute('aria-describedby');
    }
  });
  // no control under the label: type none / boolean (the switch is in the label row) or a
  // choice that is no property, and no children passed
  const hasCtrl = $derived(
    !!children || !(type === 'none' || type === 'boolean' || wholeChoice?.choice),
  );

  const delayed = commitDelay(
    () => Number(debounce) || 0,
    (v) => put(v),
  );
  function commitTyped(next) {
    delayed.push(next);
  }
  function flushTyped() {
    delayed.flush();
  }
  function commitDone() {
    flushTyped();
    oncommit?.();
  }
  onDestroy(flushTyped);
  function onkeydown(e) {
    if (e.key === 'Enter' && type !== 'multiline') commitDone();
  }
  let invalid = $state(false);
  const image = $derived(type === 'image');
  const custom = $derived(
    !!children ||
      type === 'none' ||
      [
        'placement',
        'role-colors',
        'slug',
        'aspect',
        'grid-position',
        'divider-shape',
        'ease',
        'code',
      ].includes(type),
  );
  const tag = $derived(
    custom
      ? wrap
        ? 'label'
        : 'div'
      : image ||
          type === 'select' ||
          type === 'seg' ||
          type === 'spot' ||
          type === 'slider' ||
          bound ||
          chips
        ? 'div'
        : 'label',
  );
  const inner = $derived(image && !bound && !properties && !source);

  const show = (value) => showValue(String(value ?? ''));

  function oninput(e) {
    const el = e.currentTarget;
    if (empty && type === 'number' && el.value.trim() === '' && !el.validity?.badInput) {
      invalid = false;
      return void put(undefined);
    }
    const next = parseValue(type, e.currentTarget.value);
    invalid = next === undefined;
    if (!invalid) commitTyped(next);
  }

  let numEl = $state(null);
  const atMin = $derived(atLimit({ value: own, placeholder, min, max, dir: -1 }));
  const atMax = $derived(atLimit({ value: own, placeholder, min, max, dir: 1 }));
  function stepBy(dir) {
    const next = stepNumber({ value: own, placeholder, min, max, step, dir });
    if (next === null) return;
    invalid = false;
    if (numEl) numEl.value = String(next);
    put(next);
  }

  const withSegments = $derived(isSegments(value));
  const whole = $derived(
    isWhole(value) ? (value[0].of === 'parent' ? 'parent:' : '') + value[0].property : null,
  );
  // a property picked as a whole: the field's own input is its default (used when it is empty)
  let mixed = $state(false);
  // a choice that is no property (the Button's "Item's link"): no default of its own
  const wholeChoice = $derived(whole ? (properties || []).find((o) => o.value === whole) : null);
  const asDefault = $derived(
    !!properties && !!whole && !(mixed && formats) && !wholeChoice?.choice,
  );
  const own = $derived(asDefault ? value[0].default : value);
  function put(next) {
    if (!asDefault) return onvalue(next);
    const segment = { ...value[0], default: next };
    if (next === '' || next === undefined) delete segment.default;
    onvalue([segment]);
  }
  const defaultHint = $derived(asDefault ? `Default: used when {${whole}} is empty` : '');
  const placeholder = $derived(
    asDefault && type !== 'number' ? `Default, used when {${whole}} is empty` : ownPlaceholder,
  );
  const chips = $derived(!!properties && formats && !asDefault);
  const bound = $derived(withSegments && !properties);
  const propertyOptions = $derived.by(() => {
    const list = properties || [];
    return whole &&
      !list.some((o) => o.value === whole) &&
      !lists.some((id) => whole === `${id}.@count`) &&
      !(listItems !== null && whole === 'items')
      ? [...list, { value: whole, label: `{${whole}} (missing)` }]
      : list;
  });
  const CUSTOM = '';
  const MIXED = '\u0000mixed';
  const pickValue = $derived(
    withSegments && !whole ? MIXED : mixed && chips ? MIXED : whole ? `p:${whole}` : CUSTOM,
  );
  const pickOptions = $derived([
    { group: '', options: [{ value: CUSTOM, label: 'None', hint: 'only the value below' }] },
    ...(propertyOptions.length
      ? [
          {
            group: itemLabel ? `Properties · ${itemLabel}` : 'Properties',
            options: propertyOptions.map((o) => ({
              ...o,
              value: `p:${o.value}`,
              label: o.choice ? o.label : `{${o.label}}`,
            })),
          },
        ]
      : []),
    ...(chips ? countGroups({ lists, listItems, prefix: 'p:' }) : []),
    ...(chips
      ? [
          {
            group: '',
            options: [{ value: MIXED, label: 'Text with properties', hint: 'type {name}' }],
          },
        ]
      : []),
  ]);
  function pick(v) {
    mixed = v === MIXED;
    if (v === MIXED) return;
    if (v === CUSTOM) return onvalue(asDefault ? (own ?? '') : withSegments ? '' : (value ?? ''));
    const kept = asDefault ? own : withSegments ? undefined : value;
    const segment = segmentOfName(v.slice(2));
    onvalue([
      kept === '' || kept === undefined || segment.of ? segment : { ...segment, default: kept },
    ]);
  }
  const add = { insert: null };
  const addOptions = $derived([
    ...(propertyOptions.length
      ? [
          {
            group: 'Properties',
            options: propertyOptions.map((o) => ({ ...o, label: `{${o.label}}` })),
          },
        ]
      : []),
    ...countGroups({ lists, listItems }),
  ]);

  function change() {
    onfocus?.();
    openMedia({ key: own || '', pick: asDefault ? `${edit}/0/default` : edit });
  }
</script>

<svelte:element
  this={tag}
  for={tag === 'label' && type !== 'boolean' && !custom ? uid : undefined}
  class={[
    'field',
    cls,
    unsaved && 'is-unsaved',
    selected && 'is-selected',
    half && 'is-half',
    // (a slider quiets itself: no opacity)
    type !== 'slider' && disabled && 'is-disabled',
    view === 'inherit' && 'is-inherit',
    view === 'dim' && 'is-dim',
    view === 'read' && 'is-read',
  ]}
  data-edit={edit}
  bind:this={rootEl}
>
  {#if !bare && !inner && !hideLabel}<svelte:element
      this={labelFor ? 'label' : 'span'}
      class="field__label"
      id={labelId}
      for={labelFor}
    >
      {#if labelContent}<span class="field__lead">{@render labelContent()}</span
        >{:else if properties}<span class="field__name">{label}</span
        >{:else}{label}{/if}{#if helpContent || (help && helpButton)}<InfoHelp
          label="About {label}"
          {help}
          {helpPart}
          vars={helpVars}
          >{#if helpContent}{@render helpContent()}{/if}</InfoHelp
        >{/if}
      {#if reset}
        <ResetArrow
          shown={reset.on}
          title={reset.on ? reset.title : undefined}
          label={reset.on ? reset.label : undefined}
          onclick={() => reset.on && reset.run()}
        />
      {/if}
      {#if view === 'read'}
        <span class="field__value">{readValue ?? value}</span>
      {/if}
      {#if type === 'boolean'}
        <Switch {label} checked={!!value} {disabled} {onfocus} onchange={onvalue} />
      {/if}
      {#if properties}
        <span class={['field__pick', withSegments && 'is-bound']}>
          <Select
            compact
            aria-label="{label}: its value"
            value={pickValue}
            options={pickOptions}
            onchange={pick}
          >
            {#snippet selected(o)}{#if o.value !== CUSTOM}<i
                  class="fa-solid fa-link"
                  aria-hidden="true"
                ></i>{o.label}{:else}Property{/if}{/snippet}
          </Select>
        </span>
      {/if}
      {#if source}
        <Button variant="link" title="Edit in Sources: {editorName(source)}" onclick={onsource}>
          {editorName(source)}
        </Button>
      {/if}
      {@render actions?.()}
    </svelte:element>{/if}
  {#if view !== 'read' && hasCtrl}
    <div class="field__ctrl" inert={view === 'inherit'}>
      {#if children}
        {@render children()}
      {:else if type === 'none' || wholeChoice?.choice}
        <!-- no control: the label row says it all (a switch in `actions`); a choice that is no
         property (the Button's "Item's link") has no value of its own either -->
      {:else if bound}
        <div
          class="field__bound"
          id={uid}
          aria-readonly="true"
          title="The property {whole} (read only): give the widget a source to change it"
        >
          {#if image && resolved}<img
              src={thumbUrl(resolved)}
              alt=""
              {@attach fallback(resolved)}
            />{/if}
          <span>{resolved || `{${whole}}`}</span>
          <i class="fa-solid fa-lock" aria-hidden="true"></i>
        </div>
      {:else if chips}
        <SegmentsInput
          id={uid}
          {value}
          {names}
          {label}
          multiline={type === 'multiline'}
          {placeholder}
          {onfocus}
          {onvalue}
          ref={add}
        />
        {#if pickValue === MIXED && addOptions.length}
          <span class="field__add">
            <Select
              compact
              aria-label="{label}: add a property"
              value=""
              placeholder="+ Property"
              options={addOptions}
              onchange={(v) => v && add.insert?.(v)}
            />
          </span>
        {/if}
      {:else if image}
        <div class={['field__image', !own && 'is-empty', asDefault && 'is-default']}>
          <button
            type="button"
            class={['field__image-thumb', grab && 'is-grab']}
            aria-label={own
              ? `Change ${label}: ${imageName(own, imageKeys(media))}`
              : `Choose ${label}`}
            title={grab ? 'Drag to move (Alt+↑/↓), click to change' : undefined}
            aria-keyshortcuts={grab ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
            onpointerdown={grab}
            onclick={change}
          >
            {#if own}
              <img src={thumbUrl(own)} alt="" draggable="false" {@attach fallback(own)} />
              {#if media.busy[own] !== undefined}
                <BusyIndicator overlay />
              {/if}
            {:else if fallbackImage}
              <img
                class="field__image-fallback"
                src={thumbUrl(fallbackImage)}
                alt=""
                draggable="false"
                {@attach fallback(fallbackImage)}
              />
            {:else}
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
            {/if}
          </button>
          <span class="field__image-info">
            {#if inner && !bare}<span class="field__label">{label}</span>{/if}
            <span
              class="field__image-name"
              title={own ? imageName(own, imageKeys(media)) : undefined}
              >{own
                ? imageName(own, imageKeys(media))
                : fallbackImage
                  ? imageName(fallbackImage, imageKeys(media))
                  : asDefault
                    ? 'No default image'
                    : 'No image'}</span
            >
            {#if own}<span class="field__image-meta">{imageLine(own)}</span>{/if}
            {#if !own && fallbackImage && fallbackNote}
              <span class="field__image-meta field__image-meta--wrap">{fallbackNote}</span>
            {/if}
          </span>
          <Button
            variant="ghost"
            icon="images"
            aria-label={own ? `Change ${label} in Media` : `Choose ${label} in Media`}
            onclick={change}
          />
          {#if remove || own}
            <Button
              variant="ghost"
              icon="xmark"
              aria-label="Remove {label}"
              onclick={remove ?? (() => put(''))}
            />
          {/if}
        </div>
      {:else if type === 'seg'}
        <SegmentedControl
          label={labelId ? undefined : label}
          labelledby={labelId}
          {variant}
          content={options.some(([, , look]) => look?.drawn) ? drawnIcon : undefined}
          options={options.map(([v, text, look]) =>
            look?.drawn
              ? {
                  value: v,
                  drawn: look.drawn,
                  text,
                  label: text,
                  title: look.title || text,
                  off: look.off,
                  disabled: look.disabled,
                }
              : look?.icon
                ? {
                    value: v,
                    icon: look.icon,
                    label: text,
                    title: look.title || text,
                    off: look.off,
                    disabled: look.disabled,
                  }
                : look?.swatch
                  ? { value: v, text, swatch: look.swatch, off: look.off, disabled: look.disabled }
                  : { value: v, text, off: look?.off, disabled: look?.disabled, title: look?.title },
          )}
          value={own || unset}
          {onfocus}
          onchange={put}
        />
      {:else if type === 'spot' || type === 'placement'}
        <PlacementPicker
          {options}
          value={own}
          {unset}
          {label}
          id={uid}
          {axes}
          {disabled}
          {onfocus}
          onchange={put}
        />
      {:else if type === 'divider-shape'}
        <DividerShapePicker labelledby={labelId} value={own} onpick={put} />
      {:else if type === 'ease'}
        <EasePicker {gsap} value={own} compact onpick={put} />
      {:else if type === 'code'}
        <CodeEditor value={own} {label} onvalue={put} />
      {:else if type === 'rich'}
        <RichField id={uid} value={own} {label} {onfocus} onvalue={put} />
      {:else if type === 'slider'}
        <Slider
          value={own}
          {min}
          {max}
          {step}
          {unit}
          {label}
          id={uid}
          {disabled}
          {onfocus}
          onvalue={put}
        />
      {:else if type === 'select'}
        <Select
          id={uid}
          aria-label={label}
          value={own ?? ''}
          placeholder={placeholder || 'Pick…'}
          {disabled}
          {open}
          options={options.some((o) => o?.options)
            ? options
            : options.map((o) => (Array.isArray(o) ? { value: o[0], label: o[1], ...o[2] } : o))}
          onchange={(v) => put(v)}
        />
      {:else if type === 'boolean'}
        <!-- the switch is in the label row -->
      {:else if type === 'multiline'}
        <Input
          as="textarea"
          id={uid}
          {invalid}
          {placeholder}
          attach={[show(own)]}
          {onfocus}
          onblur={commitDone}
          {oninput}
        />
      {:else if type === 'number'}
        <span class={['number-field', invalid && 'is-invalid']}>
          <Input
            id={uid}
            class="number-field__input"
            type="number"
            aria-label={bare ? label : undefined}
            spellcheck={false}
            {min}
            {max}
            {step}
            {placeholder}
            {disabled}
            bind:element={numEl}
            attach={[show(own)]}
            {onfocus}
            onblur={(e) => {
              commitDone();
              // a typed value the field limited (e.g. past max) shows as the value kept
              const text = String(own ?? '');
              if (e.currentTarget.value !== text && !e.currentTarget.validity?.badInput)
                e.currentTarget.value = text;
            }}
            {oninput}
          />
          {#if unit}<span class="number-field__unit">{unit}</span>{/if}
          <span class="number-field__steps" role="group" aria-label="Change {label}">
            <button
              type="button"
              class="number-field__step"
              aria-label="Decrease {label}"
              title="Decrease"
              tabindex="-1"
              disabled={disabled || atMin}
              onmousedown={(e) => e.preventDefault()}
              onclick={() => stepBy(-1)}
              ><i class="fa-solid fa-minus" aria-hidden="true"></i></button
            ><button
              type="button"
              class="number-field__step"
              aria-label="Increase {label}"
              title="Increase"
              tabindex="-1"
              disabled={disabled || atMax}
              onmousedown={(e) => e.preventDefault()}
              onclick={() => stepBy(1)}><i class="fa-solid fa-plus" aria-hidden="true"></i></button
            >
          </span>
        </span>
      {:else}
        <Input
          id={uid}
          {invalid}
          type={type === 'date' ? type : 'text'}
          aria-label={bare ? label : undefined}
          spellcheck={true}
          list={suggestions.length ? `${uid}-list` : undefined}
          {placeholder}
          attach={[show(own)]}
          {onfocus}
          onblur={commitDone}
          {onkeydown}
          {oninput}
        />
        {#if suggestions.length}
          <datalist id="{uid}-list">
            {#each suggestions as s (s)}<option value={s}></option>{/each}
          </datalist>
        {/if}
      {/if}
    </div>
  {/if}
  {#if hint || defaultHint}<span class="field__hint">{defaultHint || hint}</span>{/if}
  <ErrorMessage message={error} />
</svelte:element>

{#snippet drawnIcon(o)}
  <SectionIcon name={o.drawn} />
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .field.is-disabled {
    opacity: var(--o-disabled);
    --field-bg: var(--field-bg-dim);
  }

  .field__name {
    @include ellipsis;
    min-width: 0;
  }

  .field__pick {
    @include row(0);
    flex: none;
    justify-content: flex-end;
    max-width: 70%;
    margin-inline-start: auto;
    border-radius: var(--radius-md);
    background: var(--field-bg);
    color: var(--c-text-quiet);

    &.is-bound {
      color: var(--c-widget-accent);
    }

    i {
      margin-right: var(--space-1);
      font-size: var(--fs-2xs);
    }
  }

  .field__bound {
    @include row(var(--space-2));
    @include muted;
    height: var(--size-control);
    padding: 0 var(--space-2);
    border-radius: var(--radius-md);
    background: var(--field-bg);
    cursor: default;

    span {
      @include ellipsis;
      flex: 1;
    }

    img {
      flex: none;
      width: 24px;
      height: 24px;
      border-radius: var(--radius-sm);
      object-fit: cover;
      opacity: var(--o-dim);
    }

    i {
      flex: none;
      color: var(--c-text-faint);
      font-size: var(--fs-2xs);
    }
  }

  .field__add {
    @include row(0);
    margin-top: var(--space-2);
  }

  .field__image {
    @include row(var(--space-3));
    height: 64px;
    padding-right: var(--space-2);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--field-bg);
  }

  .field__image-thumb {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: 64px;
    height: 64px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md) 0 0 var(--radius-md);
    overflow: hidden;
    cursor: pointer;
    color: var(--c-text-quiet);
    background: var(--field-tile);
    font-size: var(--fs-lg);
    transition: background var(--dur-fast);

    &.is-grab {
      cursor: grab;
    }

    &:hover {
      color: var(--c-text);
      background: var(--c-control-hover);
    }

    &:hover img {
      filter: brightness(1.15);
    }

    &:focus-visible,
    .is-selected & {
      @include focus-ring;
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      -webkit-user-drag: none;
    }
  }

  .field__image-info {
    flex: 1;
    min-width: 0;
    display: grid;
    font-size: var(--fs-base);
    line-height: var(--lh-16);
  }

  .field__label {
    @include row(var(--space-2));
    @include muted;
    color: var(--c-text-quiet);
  }

  .field__label,
  .field__image-name,
  .field__image-meta {
    @include ellipsis;
  }

  .field__image-meta--wrap {
    overflow: visible;
    white-space: normal;
    text-overflow: clip;
  }

  .field__image-name {
    color: var(--c-text-strong);
    font-weight: var(--fw-medium);

    .is-empty & {
      color: var(--c-text-quiet);
      font-weight: var(--fw-regular);
    }
  }

  .field__image-fallback {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: var(--o-dim);
  }

  .field__image-meta {
    @include muted;
    color: var(--c-text-quiet);
  }

  .field__image.is-default :is(.field__image-thumb img, .field__image-name) {
    opacity: var(--o-dim);
  }
</style>
