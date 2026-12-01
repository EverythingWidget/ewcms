<!--
  Custom code slots: a Hint, a list of ListItemRows, and the settings pop-up with the
  code editor. Site settings and a page's Settings tab both have two slots (head, bodyEnd).
  Clicking a row opens SettingsPopup (section tone, no
  Locate) with a PopupConnector line from the row.
  Each slot has a Needs consent checkbox: on, the slot is stored as `{ html, needsConsent: true }`
  and runs only after the cookie banner's Accept (off, or banner off: it never runs).
    live, file  the site or page file (store path)
    slots       SITE_SLOTS or PAGE_SLOTS
    hint        the Hint copy
-->
<script>
  import ListItemRow from './ListItemRow.svelte';
  import Hint from './Hint.svelte';
  import Field from './Field.svelte';
  import SettingsPopup from './SettingsPopup.svelte';
  import CodeEditor from './CodeEditor.svelte';
  import { createPopup } from '../widget-popup.js';
  import { ui, openCustomCode, closeCustomCode } from './ui.svelte.js';
  import { SLOT_LABELS, customCodeMeta, slotRecord } from '../../render/custom-code.js';
  import { SITE } from '../../render/files.js';

  let { live, file, slots, hint } = $props();

  const popup = createPopup();
  const open = $derived(
    ui.customCode && ui.customCode.file === file ? ui.customCode.slot : null,
  );
  const bannerOn = $derived(live.get(SITE, '/cookieBanner') === true);

  function record(slot) {
    return slotRecord(live.get(file, `/customCode/${slot}`));
  }

  function write(slot, html, needsConsent) {
    const text = typeof html === 'string' && html.trim() ? html : undefined;
    const value = !text ? undefined : needsConsent ? { html: text, needsConsent: true } : text;
    live.store.set(file, `/customCode/${slot}`, value, {
      key: `text:${file}#/customCode/${slot}`,
      source: 'panel',
    });
  }

  // the checkbox can stay on while the editor is still empty (nothing stored until there is HTML)
  let needsDraft = $state(false);

  function openSlot(slot) {
    if (open === slot) {
      closeCustomCode();
      return;
    }
    // before CodeEditor mounts: its onUpdate can fire as it opens, and setHtml would
    // otherwise write with needsDraft still false, dropping needsConsent
    needsDraft = record(slot).needsConsent;
    openCustomCode(file, slot);
  }

  function setHtml(value) {
    write(open, value, needsDraft);
  }

  function setNeeds(on) {
    needsDraft = on;
    write(open, record(open).html, on);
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
        meta={customCodeMeta(live.get(file, `/customCode/${slot}`))}
        go
        unsaved={live.changed(file, `/customCode/${slot}`)}
        selected={open === slot}
        onclick={() => openSlot(slot)}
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
      value={record(open).html}
      label={title}
      onvalue={setHtml}
    />
    <Field
      label="Needs consent"
      type="boolean"
      value={needsDraft}
      unsaved={live.changed(file, `/customCode/${open}`)}
      onvalue={setNeeds}
    />
    {#if needsDraft && bannerOn}
      <Hint flush>
        Runs only after the visitor accepts the cookie banner. Decline, or no choice yet: it does
        not run.
      </Hint>
    {:else if needsDraft && !bannerOn}
      <Hint tone="warn" flush>
        Cookie banner is off, so this snippet will never run. Turn the banner on in Site settings, or
        turn Needs consent off.
      </Hint>
    {/if}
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
