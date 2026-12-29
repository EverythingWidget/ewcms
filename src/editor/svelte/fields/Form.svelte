<script>
  import Dialog from '../dialogs/Dialog.svelte';
  import SettingsPopup from '../controls/SettingsPopup.svelte';
  import Tabs from '../controls/Tabs.svelte';
  import GroupFields from './GroupFields.svelte';
  import { normalizeFormSchema } from '../../forms/schema.js';
  import { formPath, setForm, closeForm } from '../state/ui.svelte.js';
  import { onDestroy } from 'svelte';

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
    label = undefined,
    icon = undefined,
    iconTitle = '',
    focus = undefined,
    showLocate = true,
    tabsClass = '',
    onsave = undefined,
    halves = false,
    transient = false,
    size = 'm',
    context = {},
  } = $props();

  const form = $derived(normalizeFormSchema(schema));
  const surface = $derived(form.surface || 'inline');
  const tabs = $derived(form.tabs || []);

  let ownTab = $state();
  const openTab = $derived.by(() => {
    const want = tab ?? ownTab;
    return tabs.some((t) => t.id === want) ? want : (tabs[0]?.id ?? '');
  });
  function writeForm() {
    if (!transient) setForm(formPath(form.id, tabs, openTab));
  }
  function pickTab(id) {
    ownTab = id;
    ontab?.(id);
    writeForm();
  }
  function openForm() {
    writeForm();
  }
  openForm();
  onDestroy(() => transient || closeForm());

  const save = $derived(String(form.save || ''));
  const file = $derived(save.split('#')[0]);
  const base = $derived(save.includes('#') ? save.slice(save.indexOf('#') + 1) : '');

  function loopField(f) {
    const fieldFile = f.file || file;
    const root = f.file && f.file !== file ? '' : base;
    const primitive = f.type === 'heading' || f.type === 'hint' || f.type === 'collapsible';
    const named = f.info || f.action;
    const ptr =
      f.ptr || (named || primitive ? root : root + (f.pointer === '/' ? '' : f.pointer || ''));
    const edit =
      f.edit ||
      (f.info
        ? fieldFile + '#info:' + f.info
        : f.action
          ? fieldFile + '#action:' + f.action
          : primitive
            ? fieldFile + '#' + f.type + ':' + (f.label || f.text || '')
            : fieldFile +
            '#' +
            ptr +
            (f.type === 'source-item' || f.type === 'form' ? ':' + f.type : ''));
    const at = { ...f, file: fieldFile, ptr, edit };
    if (f.list) return { ...at, items: (f.items || []).map((subs) => subs.map(loopField)) };
    if (f.type === 'collapsible') return { ...at, fields: (f.fields || []).map(loopField) };
    if (f.type === 'match')
      return {
        ...at,
        left: f.left ? loopField(f.left) : f.left,
        right: f.right ? loopField(f.right) : f.right,
      };
    return at;
  }

  function fieldsFor(tabId) {
    return (tabs.length ? tabs.find((t) => t.id === tabId)?.fields || [] : form.fields || []).map(
      loopField,
    );
  }

  const element = $derived(surface === 'popup' ? form.element || '' : '');
</script>

{#snippet tabBar(orientation = 'horizontal')}
  <Tabs
    class={tabsClass}
    tabs={tabs.map((t) => [t.id, t.label])}
    value={openTab}
    onpick={pickTab}
    label={form.title}
    {orientation}
  />
{/snippet}

{#snippet nav()}{@render tabBar(size === 'l' ? 'vertical' : 'horizontal')}{/snippet}

{#snippet tabFields(tabId)}
  {@const tabFieldList = fieldsFor(tabId)}
  {@const tabGroup = { ...group, file, fields: tabFieldList, base }}
  {@const isCustom = tabs.length > 0 && customTabs.includes(tabId)}
  {@const hasLoop = !isCustom && tabFieldList.length > 0}
  {#if hasLoop}<GroupFields
      g={tabGroup}
      {live}
      {bridge}
      {sourceIds}
      {onsource}
      {bindings}
      {context}
      oncommit={onsave}
    />{/if}
  {@render children?.(tabId)}
{/snippet}

{#snippet fieldsOf()}
  {@render tabFields(openTab)}
{/snippet}

{#snippet body()}
  {#if tabs.length}{@render tabBar()}{/if}
  {@render fieldsOf()}
{/snippet}

{#if surface === 'dialog'}
  <Dialog
    name={name ?? form.id}
    title={form.title}
    {size}
    {onclose}
    onopen={openForm}
    nav={tabs.length ? nav : undefined}
    side={size === 'l'}
  >
    {@render fieldsOf()}
  </Dialog>
{:else if surface === 'popup'}
  <SettingsPopup
    {tone}
    id={element}
    title={form.title}
    onopen={openForm}
    label={label ?? form.title}
    {icon}
    {iconTitle}
    {focus}
    {showLocate}
    {bridge}
    {popup}
    {onclose}
    {card}
    nav={tabs.length ? tabBar : undefined}
    panels={tabs.length > 1}
  >
    {#if tabs.length > 1}
      {#each tabs as t (t.id)}
        {@const active = t.id === openTab}
        <div
          class={['settings-popup__panel', !active && 'is-hidden']}
          role="tabpanel"
          data-tab={t.id}
          inert={!active}
          aria-hidden={!active ? 'true' : undefined}
        >
          {@render tabFields(t.id)}
        </div>
      {/each}
    {:else}
      {@render fieldsOf()}
    {/if}
  </SettingsPopup>
{:else}
  <div class={['form', halves && 'form--halves']} data-at={at || undefined} {@attach openForm}>
    {@render body()}
  </div>
{/if}

<style lang="scss">
  .form.form--halves > :global(.group-fields) {
    display: grid;
    grid-template-columns: 1fr 1fr;

    > :global(*) {
      grid-column: 1 / -1;
      min-width: 0;
    }

    > :global(.is-half) {
      grid-column: auto;
    }
  }
</style>
