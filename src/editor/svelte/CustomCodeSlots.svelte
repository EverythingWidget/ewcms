<!--
  Custom code slots: a Hint, a list of ListItemRows, and the settings pop-up with the
  code editor. Site settings has three slots (head, bodyStart, bodyEnd); a page's SEO
  tab has two (head, bodyEnd). Clicking a row opens SettingsPopup (section tone, no
  Locate) with a PopupConnector line from the row.
    live, file  the site or page file (store path)
    slots       SITE_SLOTS or PAGE_SLOTS
    hint        the Hint copy
-->
<script>
  import ListItemRow from './ListItemRow.svelte';
  import Hint from './Hint.svelte';
  import SettingsPopup from './SettingsPopup.svelte';
  import CodeEditor from './CodeEditor.svelte';
  import { createPopup } from '../widget-popup.js';
  import { ui, openCustomCode, closeCustomCode } from './ui.svelte.js';
  import { SLOT_LABELS, customCodeMeta } from '../../render/custom-code.js';

  let { live, file, slots, hint } = $props();

  const popup = createPopup();
  const open = $derived(
    ui.customCode && ui.customCode.file === file ? ui.customCode.slot : null,
  );

  function get(slot) {
    const cc = live.get(file, '/customCode') || {};
    return typeof cc[slot] === 'string' ? cc[slot] : '';
  }

  function set(slot, value) {
    const text = typeof value === 'string' && value.trim() ? value : undefined;
    live.store.set(file, `/customCode/${slot}`, text, {
      key: `text:${file}#/customCode/${slot}`,
      source: 'panel',
    });
  }

  function slotId(slot) {
    return `custom-code:${file}:${slot}`;
  }

  function card() {
    if (!open) return null;
    const wrap = document.querySelector(`[data-custom-code-slot="${CSS.escape(slotId(open))}"]`);
    return wrap?.querySelector('.lirow') || wrap;
  }

  const title = $derived(open ? SLOT_LABELS[open] : '');
</script>

<Hint>{hint}</Hint>
<ul class="slots">
  {#each slots as slot (slot)}
    <li data-custom-code-slot={slotId(slot)}>
      <ListItemRow
        icon="code"
        name={SLOT_LABELS[slot]}
        meta={customCodeMeta(get(slot))}
        go
        unsaved={live.changed(file, `/customCode/${slot}`)}
        selected={open === slot}
        onclick={() => (open === slot ? closeCustomCode() : openCustomCode(file, slot))}
      />
    </li>
  {/each}
</ul>

{#if open}
  <SettingsPopup
    tone="section"
    id={slotId(open)}
    {title}
    icon="code"
    iconTitle="Custom code"
    showLocate={false}
    popup={popup}
    onclose={closeCustomCode}
    {card}
  >
    <CodeEditor
      value={get(open)}
      label={title}
      onvalue={(v) => set(open, v)}
    />
  </SettingsPopup>
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  .slots {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .slots :global(.lirow) {
    background: var(--c-code-row);
  }

  .slots :global(.lirow.is-sel) {
    background: var(--c-lirow-sel);
    box-shadow: none;
  }
</style>
