<script>
  import Input from '../controls/Input.svelte';
  import { insertChip, readSegments, renderSegments, typedChip } from './segments-input.js';

  let {
    id,
    value,
    names = null,
    multiline = false,
    placeholder = '',
    label = '',
    onfocus,
    onvalue,
    describedBy,
    ref = null,
  } = $props();

  let el = $state();
  let last = null;
  let range = null;

  $effect(() => {
    const v = value ?? '';
    if (!el || JSON.stringify(v) === JSON.stringify(last)) return;
    renderSegments(el, v, names);
    last = v;
  });

  const send = () => {
    last = readSegments(el);
    onvalue(last);
  };

  function oninput(e) {
    if (e.data === '}') typedChip(el, names);
    send();
  }

  function onkeydown(e) {
    if (e.key === 'Enter' && !multiline) e.preventDefault();
  }

  function onpaste(e) {
    e.preventDefault();
    const t = e.clipboardData?.getData('text/plain') ?? '';
    el.ownerDocument.execCommand('insertText', false, multiline ? t : t.replace(/\s*\n\s*/g, ' '));
  }

  function onblur() {
    const sel = el.ownerDocument.getSelection();
    range = sel?.rangeCount && el.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
  }

  $effect(() => {
    if (!ref) return;
    ref.insert = (name) => {
      insertChip(el, range, name, names);
      range = null;
      send();
    };
  });
</script>

<Input
  as="div"
  bind:element={el}
  {id}
  class={['pin', multiline && 'pin--multi']}
  contenteditable="true"
  role="textbox"
  tabindex="0"
  aria-label={label}
  aria-describedby={describedBy}
  aria-multiline={multiline}
  data-placeholder={placeholder}
  spellcheck="true"
  {onfocus}
  {oninput}
  {onkeydown}
  {onpaste}
  {onblur}
/>

<style lang="scss">
  @use '../../styles/mixins' as *;

  :global(.pin) {
    min-height: var(--size-control);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    cursor: text;

    &:empty::before {
      content: attr(data-placeholder);
      color: var(--c-text-quiet);
      pointer-events: none;
    }
  }

  :global(.pin--multi) {
    min-height: 80px;
  }

  :global(.pin) :global(.pin__chip) {
    padding: 0 var(--space-1);
    border-radius: var(--radius-xs);
    color: var(--c-widget-accent);
    background: color-mix(in srgb, var(--c-widget-accent) 16%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c-widget-accent) 45%, transparent);
    user-select: all;
    cursor: default;
  }

  :global(.pin) :global(.pin__chip.is-unknown) {
    color: var(--c-warning);
    background: color-mix(in srgb, var(--c-warning) 16%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c-warning) 60%, transparent);
  }
</style>
