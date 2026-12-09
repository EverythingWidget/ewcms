<script>
  import ResetArrow from './ResetArrow.svelte';
  import { onDestroy } from 'svelte';
  import { parseInput as parseValue } from '../../render/property-types.js';
  import { isElements, isWhole } from '../../render/layout/elements.js';
  import ElementsInput from './ElementsInput.svelte';
  import { elementOfName } from '../lib/elements-input.js';
  import { showValue } from '../lib/show-value.js';
  import { atLimit, stepNumber } from '../lib/number-step.js';
  import { commitDelay } from '../lib/commit-delay.js';
  import Button from './Button.svelte';
  import InfoHelp from './InfoHelp.svelte';
  import Select from './Select.svelte';
  import SegmentedControl from './SegmentedControl.svelte';
  import { countGroups } from '../property-groups.js';
  import Position from './Position.svelte';
  import Slider from './Slider.svelte';
  import { fallback, openMedia, imageLine, thumbUrl, media } from './media.svelte.js';
  import { editorName, imageKeys, imageName } from '../lib/editor-name.js';
  import Switch from './Switch.svelte';
  import ErrorRow from './ErrorRow.svelte';

  let {
    edit,
    label,
    value,
    type = 'text',
    source = '',
    onsource,
    placeholder = '',
    help = '',
    error = '',
    tip = null,
    half = false,
    options = [],
    unset = '',
    unsaved = false,
    selected = false,
    onfocus,
    onvalue,
    binds = null,
    from = '',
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
  } = $props();

  const uid = $props.id();

  const delayed = commitDelay(() => Number(debounce) || 0, (v) => onvalue(v));
  function commitTyped(next) {
    delayed.push(next);
  }
  function flushTyped() {
    delayed.flush();
  }
  onDestroy(flushTyped);
  function onkeydown(e) {
    if (e.key === 'Enter' && type !== 'multiline') flushTyped();
  }
  let invalid = $state(false);
  const image = $derived(type === 'image');
  const custom = $derived(!!children || type === 'none');
  const tag = $derived(
    custom
      ? wrap
        ? 'label'
        : 'div'
      : image || type === 'select' || type === 'seg' || type === 'spot' || type === 'slider' || bound || chips
        ? 'div'
        : 'label',
  );
  const inner = $derived(image && !bound && !binds && !source);

  const show = (value) => showValue(String(value ?? ''));

  function oninput(e) {
    const el = e.currentTarget;
    if (empty && type === 'number' && el.value.trim() === '' && !el.validity?.badInput) {
      invalid = false;
      return void onvalue(undefined);
    }
    const next = parseValue(type, e.currentTarget.value);
    invalid = next === undefined;
    if (!invalid) commitTyped(next);
  }

  let numEl = $state(null);
  const atMin = $derived(atLimit({ value, placeholder, min, max, dir: -1 }));
  const atMax = $derived(atLimit({ value, placeholder, min, max, dir: 1 }));
  function stepBy(dir) {
    const next = stepNumber({ value, placeholder, min, max, step, dir });
    if (next === null) return;
    invalid = false;
    if (numEl) numEl.value = String(next);
    onvalue(next);
  }

  const withElements = $derived(isElements(value));
  const whole = $derived(
    isWhole(value) ? (value[0].of === 'parent' ? 'parent:' : '') + value[0].property : null,
  );
  const chips = $derived(!!binds && formats);
  const bound = $derived(withElements && !chips);
  const bindOptions = $derived.by(() => {
    const list = binds || [];
    return whole &&
      !list.some((o) => o.value === whole) &&
      !lists.includes(whole) &&
      !(listItems !== null && whole === 'items')
      ? [...list, { value: whole, label: `{${whole}} (missing)` }]
      : list;
  });
  const CUSTOM = '';
  const MIXED = '\u0000mixed';
  let mixed = $state(false);
  const pickValue = $derived(
    withElements && !whole ? MIXED : whole ? `p:${whole}` : mixed && chips ? MIXED : CUSTOM,
  );
  const pickOptions = $derived([
    { group: '', options: [{ value: CUSTOM, label: 'Custom', hint: 'your own text' }] },
    ...(bindOptions.length
      ? [
          {
            group: from ? `From the item · ${from}` : 'From the item',
            options: bindOptions.map((o) => ({
              ...o,
              value: `p:${o.value}`,
              label: `{${o.label}}`,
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
    if (v === CUSTOM)
      return onvalue(typeof resolved === 'string' && withElements ? resolved : withElements ? '' : (value ?? ''));
    onvalue([elementOfName(v.slice(2))]);
  }
  const add = { insert: null };
  const addOptions = $derived([
    ...(bindOptions.length
      ? [
          {
            group: 'From the item',
            options: bindOptions.map((o) => ({ ...o, label: `{${o.label}}` })),
          },
        ]
      : []),
    ...countGroups({ lists, listItems }),
  ]);

  function change() {
    onfocus?.();
    openMedia({ key: value || '', pick: edit });
  }
</script>

<svelte:element
  this={tag}
  for={tag === 'label' && type !== 'boolean' && !custom ? uid : undefined}
  class={[
    'tf',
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
>
  {#if !bare && !inner}<svelte:element
      this={labelFor ? 'label' : 'span'}
      class="tf__label"
      id={labelId}
      for={labelFor}
    >
      {#if labelContent}<span class="tf__lead">{@render labelContent()}</span>{:else if binds}<span
          class="tf__name">{label}</span
        >{:else}{label}{/if}{#if tip}<InfoHelp label="About {label}">{@render tip()}</InfoHelp>{/if}
      {#if reset}
        <ResetArrow
          shown={reset.on}
          title={reset.on ? reset.title : undefined}
          label={reset.on ? reset.label : undefined}
          onclick={() => reset.on && reset.run()}
        />
      {/if}
      {#if view === 'read'}
        <span class="tf__value">{readValue ?? value}</span>
      {/if}
      {#if type === 'boolean'}
        <Switch {label} checked={!!value} {disabled} {onfocus} onchange={onvalue} />
      {/if}
      {#if binds}
        <span class={['tf__pick', withElements && 'is-bound']}>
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
                ></i>{/if}{o.label}{/snippet}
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
  {#if view !== 'read'}
  <div class="tf__ctrl" inert={view === 'inherit'}>
  {#if children}
    {@render children()}
  {:else if type === 'none'}
    <!-- no control: the label row says it all (a switch in `actions`) -->
  {:else if bound}
    <div
      class="tf__bound"
      id={uid}
      aria-readonly="true"
      title="From the item’s {whole} (read only): Custom to write your own"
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
    <ElementsInput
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
      <span class="tf__add">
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
    <div class={['image', !value && 'is-empty']}>
      <button
        type="button"
        class={['image__thumb', grab && 'is-grab']}
        aria-label={value ? `Change ${label}: ${imageName(value, imageKeys(media))}` : `Choose ${label}`}
        title={grab ? 'Drag to move (Alt+↑/↓), click to change' : undefined}
        aria-keyshortcuts={grab ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
        onpointerdown={grab}
        onclick={change}
      >
        {#if value}
          <img src={thumbUrl(value)} alt="" draggable="false" {@attach fallback(value)} />
        {:else}
          <i class="fa-solid fa-plus" aria-hidden="true"></i>
        {/if}
      </button>
      <span class="image__info">
        {#if inner && !bare}<span class="image__label">{label}</span>{/if}
        <span class="image__name" title={value ? imageName(value, imageKeys(media)) : undefined}
          >{value ? imageName(value, imageKeys(media)) : 'No image'}</span>
        {#if value}<span class="image__meta">{imageLine(value)}</span>{/if}
      </span>
      <Button
        variant="ghost"
        icon="images"
        aria-label={value ? `Change ${label} in Media` : `Choose ${label} in Media`}
        onclick={change}
      />
      {#if remove || value}
        <Button
          variant="ghost"
          icon="xmark"
          aria-label="Remove {label}"
          onclick={remove ?? (() => onvalue(''))}
        />
      {/if}
    </div>
  {:else if type === 'seg'}
    <SegmentedControl
      {label}
      options={options.map(([v, text]) => ({ value: v, text }))}
      value={value || unset}
      {onfocus}
      onchange={onvalue}
    />
  {:else if type === 'spot'}
    <Position {options} {value} {unset} {label} id={uid} {onfocus} onchange={onvalue} />
  {:else if type === 'slider'}
    <Slider {value} {min} {max} {step} {unit} {label} id={uid} {disabled} {onfocus} {onvalue} />
  {:else if type === 'select'}
    <Select
      id={uid}
      aria-label={label}
      value={value ?? ''}
      placeholder={placeholder || 'Pick…'}
      {disabled}
      {open}
      options={options.some((o) => o?.options)
        ? options
        : options.map((o) => (Array.isArray(o) ? { value: o[0], label: o[1], ...o[2] } : o))}
      onchange={(v) => onvalue(v)}
    />
  {:else if type === 'boolean'}
    <!-- the switch is in the label row -->
  {:else if type === 'multiline'}
    <textarea
      id={uid}
      class={['tf__input', invalid && 'is-invalid']}
      {placeholder}
      {@attach show(value)}
      {onfocus}
      onblur={flushTyped}
      {oninput}></textarea>
  {:else if type === 'number'}
    <span class={['nf', invalid && 'is-invalid']}>
      <input
        id={uid}
        class="tf__input nf__input"
        type="number"
        aria-label={bare ? label : undefined}
        spellcheck={false}
        {min}
        {max}
        {step}
        {placeholder}
        {disabled}
        bind:this={numEl}
        {@attach show(value)}
        {onfocus}
        {oninput}
      />
      {#if unit}<span class="nf__unit">{unit}</span>{/if}
      <span class="nf__steps" role="group" aria-label="Change {label}">
        <button
          type="button"
          class="nf__step"
          aria-label="Decrease {label}"
          title="Decrease"
          tabindex="-1"
          disabled={disabled || atMin}
          onmousedown={(e) => e.preventDefault()}
          onclick={() => stepBy(-1)}><i class="fa-solid fa-minus" aria-hidden="true"></i></button
        ><button
          type="button"
          class="nf__step"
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
    <input
      id={uid}
      class={['tf__input', invalid && 'is-invalid']}
      type={type === 'date' ? type : 'text'}
      aria-label={bare ? label : undefined}
      spellcheck={true}
      list={suggestions.length ? `${uid}-list` : undefined}
      {placeholder}
      {@attach show(value)}
      {onfocus}
      onblur={flushTyped}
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
  {#if help}<span class="tf__help">{help}</span>{/if}
  <ErrorRow message={error} />
</svelte:element>

<style lang="scss">
  @use '../styles/mixins' as *;

  .tf.is-disabled {
    opacity: var(--o-disabled);
    --field-bg: var(--field-bg-dim);
  }

  .tf__name {
    @include ellipsis;
    min-width: 0;
  }

  .tf__pick {
    @include row(0);
    flex: none;
    justify-content: flex-end;
    max-width: 70%;
    margin-left: auto;
    border-radius: var(--radius-md);
    background: var(--field-bg);
    color: var(--text-quiet);

    &.is-bound {
      color: var(--c-widget-accent);
    }

    i {
      margin-right: var(--space-1);
      font-size: var(--fs-2xs);
    }
  }

  .tf__bound {
    @include row(var(--space-2));
    @include muted;
    height: var(--size-control);
    padding: 0 var(--space-2);
    border-radius: var(--radius-md);
    background: var(--field-bg);
    box-shadow: inset 0 0 0 1px var(--c-line);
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

  .tf__add {
    @include row(0);
    margin-top: var(--space-2);
  }

  .image {
    @include row(var(--space-3));
    height: 64px;
    padding-right: var(--space-2);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--field-bg);
    box-shadow: inset 0 0 0 1px var(--c-line);
  }

  .image__thumb {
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
    color: var(--text-quiet);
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

  .image__info {
    flex: 1;
    min-width: 0;
    display: grid;
    font-size: var(--fs-base);
    line-height: 16px;
  }

  .image__label {
    @include row(var(--space-2));
    @include muted;
    color: var(--text-quiet);
  }

  .image__label,
  .image__name,
  .image__meta {
    @include ellipsis;
  }

  .image__name {
    color: var(--c-text-strong);
    font-weight: 500;

    .is-empty & {
      color: var(--c-text-muted);
      font-weight: 400;
    }
  }

  .image__meta {
    @include muted;
    color: var(--text-quiet);
  }

</style>
