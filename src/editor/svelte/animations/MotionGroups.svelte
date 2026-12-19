<script>
  import Button from '../controls/Button.svelte';
  import MotionField from './MotionField.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import Select from '../controls/Select.svelte';
  import {
    GROUPS,
    PROPS,
    TIMING,
    dig,
    inherited,
    isTiming,
    keepFor,
    missingProps,
    propFields,
  } from './motion.js';
  import { compile } from '../../lib/pointer.js';
  import { ANIMATIONS } from '../../../render/content/files.js';
  import Switch from '../controls/Switch.svelte';

  let { live, gsap, m, scope, ptr, file = ANIMATIONS, key = 'motion' } = $props();

  const library = $derived(scope === 'animation');

  const groups = $derived(
    (GROUPS[m.type] || [TIMING])
      .map((g) => {
        if (g === 'from' || g === 'to')
          return m.spec[g]
            ? [g === 'from' ? 'From (start state)' : 'To (end state)', propFields(g, m.spec[g]), g]
            : null;
        const [title, defs] = g;
        return [title, defs.filter((d) => !d.when || d.when(m.spec)), null];
      })
      .filter((g) => g && (g[1].length || (g[2] && library))),
  );

  const pathsOf = (def) => def.paths || [def.path];
  const each = (def, fn) => (def.paths ? def.paths.map(fn) : fn(def.path));

  function setValue(path, value) {
    live.store.set(file, ptr + compile(path), value, {
      key: `anim:${ptr}:${path.join('.')}`,
      keep: keepFor(scope),
      source: 'motion',
    });
  }
  const resetValue = (path) =>
    live.store.remove(file, ptr + compile(path), { keep: keepFor(scope), source: 'motion' });
  const resetAll = (def, source = 'motion') =>
    live.store.batch(() => pathsOf(def).forEach(resetValue), { source });

  const own = (def) => pathsOf(def).some((p) => dig(m.layers[scope], p) !== undefined);

  function addProp(which, prop) {
    const other = which === 'from' ? 'to' : 'from';
    const { init, neutral } = PROPS[prop];
    live.store.batch(
      () => {
        setValue([which, prop], which === 'from' ? init : neutral);
        if (dig(m.spec, [other, prop]) === undefined)
          setValue([other, prop], which === 'from' ? neutral : init);
      },
      { source: 'motion-structure' },
    );
  }
  const removeProp = (prop) =>
    live.store.batch(
      () =>
        ['from', 'to'].forEach(
          (w) => dig(m.layers[scope], [w, prop]) !== undefined && resetValue([w, prop]),
        ),
      { source: 'motion-structure' },
    );

  const inheritedValue = (def) => each(def, (p) => inherited(m, scope, p)[0]);
  const customValue = (def) =>
    each(def, (p) => dig(m.layers[scope], p) ?? inherited(m, scope, p)[0]);
  const blank = (def) =>
    def.kind === 'segment' ? def.options[0][0] : def.kind === 'text' ? '' : 0;

  function setCustom(def, custom) {
    if (!custom) return resetAll(def);
    live.store.batch(
      () =>
        pathsOf(def).forEach((p) => {
          if (dig(m.layers[scope], p) !== undefined) return;
          live.store.set(file, ptr + compile(p), inherited(m, scope, p)[0] ?? blank(def), {
            keep: keepFor(scope),
          });
        }),
      { source: 'motion' },
    );
  }
</script>

{#each groups as [title, defs, props] (title)}
  <Collapsible key="{key}:{title}" {title}>
    {#each defs as def (def.label)}
      {#if library}
        <MotionField {def} {gsap} value={each(def, (p) => dig(m.spec, p))} unsaved={pathsOf(def).some((p) => live.changed(file, ptr + compile(p)))} onvalue={setValue}>
          {#snippet actions()}
            {#if props}
              <Button
                variant="ghost"
                icon="trash"
                aria-label="Delete {def.label}"
                title="Delete {def.label} from this animation"
                onclick={() => removeProp(def.path[1])}
              />
            {/if}
          {/snippet}
        </MotionField>
      {:else if isTiming(def)}
        {@const custom = own(def)}
        <MotionField
          {def}
          {gsap}
          view={custom ? 'edit' : 'inherit'}
          value={custom ? customValue(def) : inheritedValue(def)}
          unsaved={pathsOf(def).some((p) => live.changed(file, ptr + compile(p)))}
          onvalue={setValue}
        >
          {#snippet actions()}
            <span class={['field__inherit', custom && 'is-off']}>inherit</span>
            <Switch
              label="Custom {def.label}"
              title={custom ? 'Own value (off: inherit)' : 'Inherited (on: own value)'}
              checked={custom}
              onchange={(on) => setCustom(def, on)}
            />
          {/snippet}
        </MotionField>
      {:else}
        <MotionField {def} view="read" value={each(def, (p) => dig(m.spec, p))} />
      {/if}
    {/each}
    {#if props && library}
      <Select
        aria-label="Add a property"
        value=""
        placeholder="+ Property"
        options={missingProps(m.spec[props]).map((k) => ({ value: k, label: PROPS[k].label }))}
        onchange={(k) => addProp(props, k)}
      />
    {/if}
  </Collapsible>
{/each}
