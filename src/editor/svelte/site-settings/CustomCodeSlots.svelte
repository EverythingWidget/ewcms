<script>
  import ListItemRow from '../controls/ListItemRow.svelte';
  import Hint from '../controls/Hint.svelte';
  import Field from '../fields/Field.svelte';
  import SettingsPopup from '../controls/SettingsPopup.svelte';
  import CodeEditor from '../controls/CodeEditor.svelte';
  import { createPopup } from '../../lib/widget-popup.js';
  import { ui, openCustomCode, closeCustomCode } from '../state/ui.svelte.js';
  import { SITE_SLOTS, SLOT_LABELS, customCodeMeta, slotRecord, slotStored } from '../../../render/custom-code.js';
  import { bannerOffWarning } from '../../../render/consent.js';
  import { SITE } from '../../../render/content/files.js';

  let { live, hint } = $props();

  const popup = createPopup();
  const open = $derived(
    ui.customCode ? ui.customCode.slot : null,
  );
  const bannerOn = $derived(live.get(SITE, '/cookieBanner') === true);
  const offWarning = $derived(bannerOffWarning(live.get(SITE, '')));

  function record(slot) {
    return slotRecord(live.get(SITE, `/customCode/${slot}`));
  }

  function write(slot, html, needsConsent) {
    live.store.set(SITE, `/customCode/${slot}`, slotStored(html, needsConsent), {
      key: `text:${SITE}#/customCode/${slot}`,
      source: 'panel',
    });
  }

  let needsDraft = $state(false);

  function openSlot(slot) {
    if (open === slot) {
      closeCustomCode();
      return;
    }
    // before CodeEditor mounts: its onUpdate can fire as it opens, and setHtml would write with needsDraft still false
    needsDraft = record(slot).needsConsent;
    openCustomCode(slot);
  }

  function setHtml(value) {
    write(open, value, needsDraft);
  }

  function setNeeds(on) {
    needsDraft = on;
    write(open, record(open).html, on);
  }

  function slotId(slot) {
    return `custom-code:${SITE}:${slot}`;
  }

  function card() {
    if (!open) return null;
    const wrap = document.querySelector(`[data-custom-code-slot="${CSS.escape(slotId(open))}"]`);
    return wrap?.querySelector('.list-item-row') || wrap;
  }

  const title = $derived(open ? SLOT_LABELS[open] : '');
</script>

<Hint>{hint}</Hint>
{#if offWarning}
  <Hint tone="warn">{offWarning}</Hint>
{/if}
<ul class="custom-code-slots">
  {#each SITE_SLOTS as slot (slot)}
    <li data-custom-code-slot={slotId(slot)}>
      <ListItemRow
        icon="code"
        name={SLOT_LABELS[slot]}
        meta={customCodeMeta(live.get(SITE, `/customCode/${slot}`))}
        go
        unsaved={live.changed(SITE, `/customCode/${slot}`)}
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
      unsaved={live.changed(SITE, `/customCode/${open}`)}
      onvalue={setNeeds}
    />
    {#if needsDraft && bannerOn}
      <Hint flush>
        Google tags in this code load at once with Consent Mode (denied until the visitor accepts).
        Anything else runs only after Accept. Decline, or no choice yet: it does not run.
      </Hint>
    {/if}
  </SettingsPopup>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .custom-code-slots {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .custom-code-slots :global(.list-item-row) {
    background: var(--c-code-row);
  }

  .custom-code-slots :global(.list-item-row.is-selected) {
    background: var(--c-lirow-sel);
    box-shadow: none;
  }
</style>
