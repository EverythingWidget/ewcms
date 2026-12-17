<script>
  import { untrack } from 'svelte';
  import AnimLibrary from './AnimLibrary.svelte';
  import Field from '../fields/Field.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { motionSections } from '../content/page-motion.js';
  import { targetFile } from '../../layout-sync.js';
  import { ANIMATIONS } from '../../../render/files.js';
  import { DEFAULT_TIMING } from '../../../render/layout/motion.js';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import { helpId } from '../../lib/help-texts.js';

  let { live, bridge, gsap } = $props();

  // landing on a library animation (at=animations&form=animation/<name>) opens the Motion
  // section, so the animation form is visible instead of hidden in a collapsed section (#202)
  $effect(() => {
    if (ui.library.name) untrack(() => (ui.sections['animations:motion'] = true));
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

  const FIELDS = [
    ['duration', 'Default duration (s)', '0.5'],
    ['delay', 'Default delay (s)', '0'],
    ['ease', 'Default ease', 'power1.out'],
  ];
  const valueOf = (key) => {
    const v = live.get(ANIMATIONS, `/defaults/${key}`);
    return v === undefined ? '' : String(v);
  };
  function set(key, raw) {
    const text = String(raw).trim();
    let value;
    if (text === '') value = undefined;
    else if (DEFAULT_TIMING[key] === 'seconds') {
      value = Number(text);
      if (!Number.isFinite(value) || value < 0) return;
    } else value = text;
    live.store.set(ANIMATIONS, `/defaults/${key}`, value, {
      key: `text:${ANIMATIONS}#/defaults/${key}`,
      source: 'panel',
    });
  }
</script>

<Collapsible key="animations:motion" title="Motion" open={false}>
  {#snippet bar()}<InfoHelp label="About Motion" help="motion" describedby={helpId('motion')} />{/snippet}
  {#each FIELDS as [key, label, placeholder] (key)}
    <Field
      edit="{ANIMATIONS}#/defaults/{key}"
      {label}
      {placeholder}
      value={valueOf(key)}
      unsaved={live.changed(ANIMATIONS, `/defaults/${key}`)}
      describedby={helpId('motion')}
      onvalue={(v) => set(key, v)}
    />
  {/each}
  {#if gsap}
    <AnimLibrary {live} {bridge} {cfg} {items} {sections} {gsap} />
  {/if}
</Collapsible>
