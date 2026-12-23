<script>
  import { untrack } from 'svelte';
  import BusyIndicator from '../shell/BusyIndicator.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import AreaHead from '../shell/AreaHead.svelte';
  import EntranceCurtain from './EntranceCurtain.svelte';
  import AnimLibrary from './AnimLibrary.svelte';
  import Field from '../fields/Field.svelte';
  import Form from '../fields/Form.svelte';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import { ANIMATIONS } from '../../../render/content/files.js';
  import { PAGE_MODES, pageMode } from '../../../client/anim/curtain.js';
  import { ui } from '../state/ui.svelte.js';
  import { motionSections } from '../content/page-motion.js';
  import { targetFile } from '../../overlay/layout-sync.js';
  import { entranceFadeFormSchema, motionDefaultsFormSchema } from '../../forms/panels.js';
  import InfoHelp from '../controls/InfoHelp.svelte';

  let { live, bridge, actions } = $props();

  $effect(() => {
    if (ui.library.name) untrack(() => (ui.sections['animations:motion'] = true));
  });

  const gsap = $derived.by(() => {
    ui.previewVersion;
    return bridge.api?.gsap;
  });

  const cfg = $derived(live.current(ANIMATIONS));
  const items = $derived.by(() => {
    ui.previewVersion;
    return live.read(() => (bridge.api ? bridge.animElements() : []));
  });
  const sections = $derived.by(() => {
    ui.previewVersion;
    return live.read(() => {
      const file = targetFile(ui.target, bridge.doc);
      return motionSections(file ? live.get(file, '/sections') : null, bridge.doc, items);
    });
  });

  const PAGE = '/transitions/page';
  const LABELS = { none: 'None', fade: 'Fade', curtain: 'Curtain' };
  const mode = $derived(pageMode(live.get(ANIMATIONS, PAGE)));
  const setMode = (m) =>
    live.store.set(ANIMATIONS, `${PAGE}/mode`, m, { key: 'entrance:mode', source: 'panel' });
  const fadeSchema = $derived(entranceFadeFormSchema());
  const defaultsSchema = $derived(motionDefaultsFormSchema({ gsap }));
</script>

<section class="app__body" aria-label="Animations">
  <AreaHead id="animations" {actions} />
  <Collapsible key="animations:motion" title="Motion" open={false}>
    {#snippet bar()}<InfoHelp label="About Motion" help="motion" />{/snippet}
    <Form schema={defaultsSchema} {live} transient context={{ gsap }} />
    {#if gsap}
      <AnimLibrary {live} {bridge} {cfg} {items} {sections} {gsap} />
    {/if}
  </Collapsible>
  {#if gsap}
    <Collapsible
      class="entrance-curtain"
      key="animations:entrance"
      id="page-entrance"
      title="Page entrance"
    >
      <Field label="Page entrance" wrap>
        <SegmentedControl
          label="Page entrance"
          options={PAGE_MODES.map((m) => ({ value: m, text: LABELS[m] }))}
          value={mode}
          onchange={setMode}
        />
      </Field>
      {#if mode === 'curtain'}
        <EntranceCurtain {live} {bridge} {gsap} />
      {:else if mode === 'fade'}
        <h3 class="pane__head">Page fade <InfoHelp label="About Page fade" help="pageFade" /></h3>
        <Form schema={fadeSchema} {live} transient context={{ gsap }} />
      {/if}
    </Collapsible>
  {:else}
    <BusyIndicator />
  {/if}
</section>
