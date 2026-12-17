<script>
  import Dialog from '../dialogs/Dialog.svelte';
  import SettingsPopup from '../controls/SettingsPopup.svelte';
  import Tabs from '../controls/Tabs.svelte';
  import GroupFields from './GroupFields.svelte';
  import { normalizeFormSchema } from '../../forms/schema.js';
  import { formPath, setForm, closeForm } from '../state/ui.svelte.js';
  import { onDestroy, untrack } from 'svelte';

  /**
   * The one form (#173, Part 1, not wired yet): a schema in (#171), the shell from the surface it
   * declares (inline, popup or dialog), a tab bar only when there are two or more tabs, and the
   * fields of the open tab through the one field loop (GroupFields).
   * A form is isolated: it does not choose where it is drawn. An inline form is put in the screen
   * given by at; it has no Esc close (Esc closes popups and dialogs only).
   * live: the editor's live state the fields read and write; bridge: the preview bridge.
   * tab / ontab: the open tab (kept in ui.form, the form path; #174 puts it in the URL); by default the first tab, kept here.
   * popup, card: a popup's place and its card, as SettingsPopup takes them.
   * children: a snippet for bespoke non-field UI a form needs (no custom field type); it gets the
   * open tab (#173 Part 3), and only the open tab is drawn.
   * customTabs: tabs whose pane children draws instead of the field loop (a widget's Layout, a
   * section's Layout and Style); the schema keeps their fields, so it stays complete (#171).
   * group: what the field loop knows about the form besides its fields (a widget's id and place).
   * bindings, lead: what the field loop takes for a widget's Content (property pickers, its source).
   * label, icon, iconTitle, focus, showLocate: a popup's head, as SettingsPopup takes them (a menu
   * item's popup has no Locate: it is no element of the preview).
   * tabsClass: a class for the tab bar.
   * halves: an inline form's half-width fields (half: true, in pairs) sit side by side.
   * onsave: an optional save hook (#173 Part 4b), told which field is done when its typed value
   * is committed (blur, or Enter on one line); a form that saves on its own (Media) uses it.
   * transient: a form in a transient picker (the Media picker) is not the open form: ui.form, so
   * the URL's form, stays the one under it (#174).
   */
  let {
    schema,
    live,
    bridge = null,
    sourceIds = [],
    onsource = undefined,
    at = '',
    tab = undefined,
    ontab = undefined,
    onclose = () => {},
    name = undefined,
    tone = 'widget',
    popup = { place: () => ({ left: 0, top: 0 }), drag: () => {} },
    card = () => null,
    children = undefined,
    customTabs = [],
    group = {},
    bindings = null,
    lead = undefined,
    label = undefined,
    icon = undefined,
    iconTitle = '',
    focus = undefined,
    showLocate = true,
    tabsClass = '',
    onsave = undefined,
    halves = false,
    transient = false,
  } = $props();

  const form = $derived(normalizeFormSchema(schema));
  const surface = $derived(form.surface || 'inline');
  const tabs = $derived(form.tabs || []);

  let ownTab = $state();
  const openTab = $derived.by(() => {
    const want = tab ?? ownTab;
    return tabs.some((t) => t.id === want) ? want : (tabs[0]?.id ?? '');
  });
  function pickTab(id) {
    ownTab = id;
    ontab?.(id);
  }

  // the open form path keeps the open tab, the default one too (#173 Part 2)
  $effect(() => {
    const path = formPath(form.id, tabs, openTab);
    if (!transient) untrack(() => setForm(path));
  });
  onDestroy(() => transient || closeForm());

  const save = $derived(String(form.save || ''));
  const file = $derived(save.split('#')[0]);
  const base = $derived(save.includes('#') ? save.slice(save.indexOf('#') + 1) : '');

  function loopField(f) {
    const ptr = base + (f.pointer === '/' ? '' : f.pointer || '');
    const at = { ...f, file, ptr, edit: file + '#' + ptr };
    return f.list ? { ...at, items: (f.items || []).map((subs) => subs.map(loopField)) } : at;
  }

  const fields = $derived(
    (tabs.length ? tabs.find((t) => t.id === openTab)?.fields || [] : form.fields || []).map(
      loopField,
    ),
  );
  const g = $derived({ ...group, file, fields });
  const custom = $derived(tabs.length > 0 && customTabs.includes(openTab));
  const loop = $derived(!custom && (fields.length > 0 || !!lead));
  const element = $derived(surface === 'popup' ? form.element || '' : '');
</script>

{#snippet body()}
  {#if tabs.length}
    <Tabs
      class={tabsClass}
      tabs={tabs.map((t) => [t.id, t.label])}
      value={openTab}
      onpick={pickTab}
      label={form.title}
    />
  {/if}
  {#if loop}<GroupFields
      {g}
      {live}
      {bridge}
      {sourceIds}
      {onsource}
      {bindings}
      {lead}
      oncommit={onsave}
    />{/if}
  {@render children?.(openTab)}
{/snippet}

{#if surface === 'dialog'}
  <Dialog name={name ?? form.id} title={form.title} {onclose}>
    {@render body()}
  </Dialog>
{:else if surface === 'popup'}
  <SettingsPopup
    {tone}
    id={element}
    title={form.title}
    label={label ?? form.title}
    {icon}
    {iconTitle}
    {focus}
    {showLocate}
    {bridge}
    {popup}
    {onclose}
    {card}
  >
    {@render body()}
  </SettingsPopup>
{:else}
  <div class={['form', halves && 'form--halves']} data-at={at || undefined}>
    {@render body()}
  </div>
{/if}

<style lang="scss">
  .form--halves > :global(.group-fields) {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap-fields);

    > :global(*) {
      grid-column: 1 / -1;
      min-width: 0;
    }

    > :global(.is-half) {
      grid-column: auto;
    }
  }
</style>
