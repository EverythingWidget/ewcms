<script>
  import { plural } from '../../lib/format.js';
  import Form from '../fields/Form.svelte';
  import { scrollBackdropFormSchema } from '../../forms/panels.js';
  import { writeFormField } from '../../forms/write.js';
  import { BACKDROP_DEFAULTS, EFFECTS } from '../../../render/backdrop.js';
  import { isObject } from '../../../render/is.js';
  import Switch from '../controls/Switch.svelte';

  let { live, file } = $props();

  const b = $derived.by(() => {
    const v = live.get(file, '/backdrop');
    return isObject(v) ? { ...v } : {};
  });
  const images = $derived(Array.isArray(b.images) ? [...b.images] : []);
  const has = $derived(images.some(Boolean));
  const effect = $derived(EFFECTS.includes(b.effect) ? b.effect : BACKDROP_DEFAULTS.effect);
  const on = $derived(b.enabled !== false);
  const LABELS = { scroll: 'Scroll', fade: 'Fade' };
  const name = $derived(has ? `${plural(images.length, 'image')} · ${LABELS[effect]}` : '');
  const schema = $derived(scrollBackdropFormSchema(live, file));
</script>

<h3 class={['pane__head', 'scroll-backdrop__head', live.changed(file, '/backdrop') && 'is-unsaved']} id="backdrop">
  Backdrop
  {#if name}<span class="pane__name">{name}</span>{/if}
  <Switch
    label="Show the backdrop"
    title={!has ? 'Add an image first' : on ? 'Shown behind the sections' : 'Hidden'}
    disabled={!has}
    checked={has && on}
    onchange={(v) =>
      writeFormField(
        live,
        { file, pointer: '/backdrop/enabled', ptr: '/backdrop/enabled', write: 'backdrop' },
        v,
      )}
  />
</h3>
<div class={['fields', has && !on && 'scroll-backdrop--off']}>
  <Form {schema} {live} transient />
</div>

<style lang="scss">
  .scroll-backdrop__head {
    --switch-margin-start: auto;
  }

  .scroll-backdrop--off {
    --seg-color: var(--c-text-faint);
    --seg-active-color: var(--c-text-faint);
  }

  .scroll-backdrop--off :global(.field__label) {
    color: var(--c-text-faint);
  }
</style>
