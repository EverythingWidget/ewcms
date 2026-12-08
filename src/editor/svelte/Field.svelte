<!--
  One field: a label (name, then, unsaved, the yellow dot after it and its (i): its room always kept; for a value from a source list, a button naming
  its file, e.g. people.json, that opens it in Sources) with an input, or a
  textarea for longer text, a switch (boolean) or a Select (select, options [[value, label]] or
  Select groups [{ group, options, rule? }]).
  bare: no label row (label is the input's aria-label; say it in the placeholder); help: a hint under it; error: a validation message under it (ErrorRow.svelte: grows in, nothing reserved when empty); tip: a snippet, an (i) after
  the label that explains it (InfoHelp.svelte: in the label row, nothing shifts); reset: a quiet undo at the end of the label row (a value of its own, not the default: the reset arrow is the own-value marker). When `reset` is passed, its 24px (--size-label) is always reserved (hidden when off, so the row does not shift); half: it shares a row with the next field (the parent's grid).
  empty: a number field can be cleared (onvalue(undefined): the default, say it in the placeholder).
  debounce: milliseconds to wait after typing before onvalue (Map / Video / Embed: 600, so the
  preview does not reload a third-party iframe on every keystroke). 0 or left out: every input.
  A blur, Enter in a single-line field, or unmount (the settings popup closing) commits at once.
  type 'image': an image (its media/ path or R2 key) as a 64px card: the image, its label
  (inside), file name and sizes, Media and ✕ (clears it; remove: the parent's, a list item's);
  grab: a pointerdown on the image (a list's drag handle, ImageList.svelte); the thumbnail or Change opens the Media window on it (MediaModal.svelte), which
  stores the image picked there in this field: one undo step. No text input.
  Used by the Pages panel, the Sources modal and Settings.
  The one label + control group of the editor (nothing else makes a .tf): a control of its own goes in
  `children` (it replaces the typed one; the label row, the unsaved dot, the focus color, the hint
  and --gap-label stay the Field's):
    type 'none'   no control at all (the label row's `actions` are the field)
    children      snippet: the control(s) under the label row (a Select, an input with .tf__input, ...)
    actions       snippet: more at the end of the label row, after the dot (a switch, a button, a number)
    labelContent  snippet: the label's own content before the dot, instead of the text (a role's name and
                  what it follows; a star and "Main widget"); `label` stays its aria text
    labelId, labelFor   the label's id (aria-labelledby); the control it labels (a <label for>)
    wrap          the whole field is a <label> (an input in it: a click on the text focuses it)
    class         extra class on the field
    view          'edit' (the default) | 'read' (control hidden, the value as text at the end of
                  the label row) | 'inherit' (control dimmed and inert; the label and actions stay
                  bright) | 'dim' (control dimmed, still editable). Not `disabled` (that dims the
                  whole field).
    unit          a number field: the unit inside the control, after the value, before − / +;
                  a slider: after its box, outside it
    suggestions   a text field: a datalist of offered values
    readValue     view=read: the text shown (else `value`)
  Bindings (a widget's setting: elements, src/render/layout/elements.js):
    binds     the item's properties this one can show, [{ value, label, hint }] (null: it can't
              bind). A picker at the end of the label row: Custom (its own text: what it showed
              becomes it), one of them (stores [{ "property": "<name>" }]) or, a text field,
              Text with properties (typed words and chips, a + Property menu); `from` names the
              item in the picker's group
    formats   a text field: its input holds chips (ElementsInput.svelte): typing {name} is the
              same as picking it; `lists` (the sources: {people} shows how many) are offered
              too, `names` (properties and sources) are the names that aren't a warning chip;
              `listItems` (a List's: how many items it shows, else null) offers {items} under
              Count of this List (../property-groups.js)
    A whole value of another type (an image, a number) is the item's, dimmed and read only.
-->
<script>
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
  import { baseName } from '../../render/files.js';
  import { fallback, openMedia, imageInfo, imageLine, thumbUrl } from './media.svelte.js';
  import Switch from './Switch.svelte';
  import ErrorRow from './ErrorRow.svelte';

  // edit: the field's data-edit ("file#/pointer"), also on the label so others can find it.
  // type: 'text' | 'words' | 'number' | 'date' | 'multiline' | 'image' | 'boolean' | 'select' |
  // 'seg' (options as a button group, like Source; unset: the option shown when unset) |
  // 'spot' (nine options, row by row: a Position.svelte, its 3 x 3 grid in a popover; an image's position).
  // 'slider' (a number on a range: Slider.svelte, a track and a 4-character box, unit after it; a full row).
  // onvalue(value) gets every valid input.
  // A number has − / + buttons at its end (min / max: their limits, either may be missing;
  // step: a click's change, 1 by default; lib/number-step.js).
  // source: the content/en/sources/ file the value comes from ('' for the page's own), with
  // onsource() opening it.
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
  // a label element around an input, a switch; images and Selects label their own buttons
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
  // an image's label goes inside its card, unless the label row has more (a picker, a file)
  const inner = $derived(image && !bound && !binds && !source);

  /** Show the stored value, except while the user is typing in the field. */
  const show = (value) => showValue(String(value ?? ''));

  function oninput(e) {
    // (a half-typed number, "1e", reads '' too: badInput)
    const el = e.currentTarget;
    if (empty && type === 'number' && el.value.trim() === '' && !el.validity?.badInput) {
      invalid = false;
      return void onvalue(undefined);
    }
    const next = parseValue(type, e.currentTarget.value);
    invalid = next === undefined;
    if (!invalid) commitTyped(next);
  }

  // ---- a number's − / + (lib/number-step.js): from the value shown (an inherited placeholder
  // too), clamped; the caller's undo key joins quick clicks into one step, as typing does
  let numEl = $state(null);
  const atMin = $derived(atLimit({ value, placeholder, min, max, dir: -1 }));
  const atMax = $derived(atLimit({ value, placeholder, min, max, dir: 1 }));
  function stepBy(dir) {
    const next = stepNumber({ value, placeholder, min, max, step, dir });
    if (next === null) return;
    invalid = false;
    // the input shows it now, focused or not (show() skips a focused input)
    if (numEl) numEl.value = String(next);
    onvalue(next);
  }

  // ---- bindings: a value with properties (elements)
  const withElements = $derived(isElements(value));
  // an outer item's ({ of: "parent" }): "parent:title", as its option's value
  const whole = $derived(
    isWhole(value) ? (value[0].of === 'parent' ? 'parent:' : '') + value[0].property : null,
  );
  // a text field holds chips (ElementsInput); any other type's field shows the item's, read only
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
  const CUSTOM = ''; // the picker's value for the field's own text
  const MIXED = '\u0000mixed'; // Text with properties
  let mixed = $state(false); // Text with properties picked, no property in it yet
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
  // Custom: what it showed becomes its own text; a property: [{ property }]; Text with
  // properties: the text kept, a + Property menu
  function pick(v) {
    mixed = v === MIXED;
    if (v === MIXED) return;
    if (v === CUSTOM)
      return onvalue(typeof resolved === 'string' && withElements ? resolved : withElements ? '' : (value ?? ''));
    onvalue([elementOfName(v.slice(2))]);
  }
  const add = { insert: null }; // ElementsInput's: a chip at its caret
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

<!-- an image has no input to label: a div, its buttons say what they do -->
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
        <button
          type="button"
          class={['tf__reset', reset.on && 'is-on']}
          title={reset.on ? reset.title : undefined}
          aria-label={reset.on ? reset.label : undefined}
          aria-hidden={reset.on ? undefined : 'true'}
          tabindex={reset.on ? 0 : -1}
          onclick={() => reset.on && reset.run()}
          ><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button
        >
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
        <Button variant="link" title="Edit in Sources: content/{source}" onclick={onsource}>
          {baseName(source)}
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
    <!-- the item's value: dimmed, not typed in (Custom to write one) -->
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
        aria-label={value ? `Change ${label}: ${imageInfo(value).name}` : `Choose ${label}`}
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
        <span class="image__name" title={value}>{value ? imageInfo(value).name : 'No image'}</span>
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
    <!-- the value, then − and + (32 x 32 each, flush right); one line around it all (::after,
         over the buttons' hover fill), the focus ring on the whole control -->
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
        <!-- not in the tab order (the arrow keys step the input); a click keeps the focus where it is -->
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

  // a setting that can't be used now (a custom List's See all link): greyed out, same size
  .tf.is-disabled {
    opacity: var(--o-disabled);
    // keep the pre-brighten fill so disabled fields still read as dimmer than enabled ones
    --field-bg: var(--field-bg-dim);
  }

  // with a picker the label gives up the room first
  .tf__name {
    @include ellipsis;
    min-width: 0;
  }

  // the value picker at the end of the label row (Select compact); bound: the widget accent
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

  // a bound setting's value: what the preview shows, dimmed, a lock at its end; 32px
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

  // Text with properties: + Property under the input, at its start
  .tf__add {
    @include row(0);
    margin-top: var(--space-2);
  }

  // an image: a card as an input (its background, line, 8px corners), 64px in every state:
  // the image its full height on the left (a + tile when empty; a list's drag handle), its
  // label, file name and sizes, then Media (change) and ✕ (remove), icon-only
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

  // (unsaved: the dot after it, editor.scss)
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

  // a quiet reset at the end of the label row: a 24×24 ghost hit area (--size-label),
  // always kept when the slot is used, hidden when off (nothing shifts). The glyph stays
  // small (10px). No fill at rest; hover --field-hover.
  .tf__reset {
    display: inline-grid;
    place-items: center;
    width: var(--size-label);
    height: var(--size-label);
    margin-left: auto;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
    visibility: hidden;
    pointer-events: none;

    &.is-on {
      visibility: visible;
      pointer-events: auto;
      cursor: pointer;
    }

    &.is-on:hover {
      background: var(--field-hover);
      color: var(--text-strong);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }
</style>
