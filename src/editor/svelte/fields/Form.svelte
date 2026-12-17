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
   * children: a snippet for bespoke non-field UI a form needs (no custom field type).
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
    untrack(() => setForm(path));
  });
  onDestroy(closeForm);

  const save = $derived(String(form.save || ''));
  const file = $derived(save.split('#')[0]);
  const base = $derived(save.includes('#') ? save.slice(save.indexOf('#') + 1) : '');

  function loopField(f) {
    if (f.list) return { ...f, items: (f.items || []).map((subs) => subs.map(loopField)) };
    const ptr = base + (f.pointer === '/' ? '' : f.pointer || '');
    return { ...f, file, ptr, edit: file + '#' + ptr };
  }

  const fields = $derived(
    (tabs.length ? tabs.find((t) => t.id === openTab)?.fields || [] : form.fields || []).map(
      loopField,
    ),
  );
  const g = $derived({ file, fields });
  const element = $derived(surface === 'popup' ? form.element || '' : '');
</script>

{#snippet body()}
  {#if tabs.length}
    <Tabs
      tabs={tabs.map((t) => [t.id, t.label])}
      value={openTab}
      onpick={pickTab}
      label={form.title}
    />
  {/if}
  <GroupFields {g} {live} {bridge} {sourceIds} {onsource} />
  {@render children?.()}
{/snippet}

{#if surface === 'dialog'}
  <Dialog name={name ?? form.id} title={form.title} {onclose}>
    {@render body()}
  </Dialog>
{:else if surface === 'popup'}
  <SettingsPopup {tone} id={element} title={form.title} {bridge} {popup} {onclose} {card}>
    {@render body()}
  </SettingsPopup>
{:else}
  <div class="form" data-at={at || undefined}>
    {@render body()}
  </div>
{/if}
