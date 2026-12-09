<!--
  Custom code slots: a Hint, a list of ListItemRows, and the settings pop-up with the
  code editor. Site settings has two slots (headEnd, bodyEnd). Clicking a row opens
  SettingsPopup (section tone, no Locate) with a PopupConnector line from the row.
  Each slot has a Needs consent switch: on, the slot is stored as `{ html, needsConsent: true }`.
  With the cookie banner on, its Google tags load at once under Consent Mode and the rest runs
  only after Accept; with the banner off it loads for every visitor, and a warning says so.
  A filled slot is always `{ html, needsConsent }` (never a plain string).
    live        the reactive store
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
  import { SITE_SLOTS, SLOT_LABELS, customCodeMeta, slotRecord, slotStored } from '../../render/custom-code.js';
  import { bannerOffWarning } from '../../render/consent.js';
  import { SITE } from '../../render/files.js';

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
    return wrap?.querySelector('.lirow') || wrap;
  }

  const title = $derived(open ? SLOT_LABELS[open] : '');
</script>

<Hint>{hint}</Hint>
{#if offWarning}
  <Hint tone="warn">{offWarning}</Hint>
{/if}
<ul class="slots">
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
