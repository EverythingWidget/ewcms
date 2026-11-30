<!--
  The editor's on/off switch: a checkbox drawn as a track with a knob that slides right when on
  (off: dark track, grey knob; on: whitish track, black knob). The only place one is made (a
  field's Boolean, a section's heading, a value's Custom, Own page, Shrink to fit); a plain
  checkbox with a sentence beside it (a form's "Save first") is not one.
    checked    on or off (the parent keeps it)
    onchange   (checked: boolean) => …
    label      its aria-label; labelledby: the id of its label instead (give one of the two, or
               wrap the switch in a <label>)
    title      its tooltip        disabled      dimmed, no clicks
    onfocus    () => …            class         a place for it in its parent
  Always role="switch" on a checkbox. At the end of a label row (a Field's, .pane__head)
  it sits at the row's end.
-->
<script>
  let {
    checked = false,
    onchange,
    label,
    labelledby,
    title,
    disabled = false,
    onfocus,
    class: cls,
  } = $props();
</script>

<input
  type="checkbox"
  role="switch"
  class={['switch', cls]}
  {checked}
  {disabled}
  aria-label={label}
  aria-labelledby={labelledby}
  {title}
  {onfocus}
  onchange={(e) => onchange?.(e.currentTarget.checked)}
/>

<style lang="scss">
  // On/off switch: a checkbox drawn as a track, its knob a radial gradient that slides right
  // when checked. Off: dark track, grey knob. On: whitish track, black knob.
  :global(.switch) {
    flex: none;
    appearance: none;
    margin: 0;
    width: 32px;
    height: 20px;
    border-radius: var(--radius-pill);
    cursor: pointer;
    background: radial-gradient(circle, var(--c-text-muted) 6px, transparent 7px) 0 0 / 20px 20px
      no-repeat var(--c-switch);
    box-shadow: inset 0 0 0 1px var(--c-switch-line);
    transition:
      background-position var(--dur-fast),
      background-color var(--dur-fast);
  }

  :global(.switch:checked) {
    background-image: radial-gradient(circle, var(--c-bg) 6px, transparent 7px);
    background-position: 12px 0;
    background-color: var(--c-text);
    box-shadow: none;
  }

  :global(.switch:focus-visible) {
    outline: none;
    box-shadow:
      0 0 0 2px var(--c-bg),
      0 0 0 3px var(--focus-line);
  }

  // at the end of a row: a heading (.pane__head), a Field label row (.tf__label); after the
  // faint "inherit" note the switch stays at the end (its room is kept when Custom is on)
  :global(.pane__head .switch),
  :global(.tf__label > .switch) {
    margin-left: auto;
  }

  :global(.tf__inherit + .switch) {
    margin-left: 0;
  }
</style>
