<script>
  import Field from '../fields/Field.svelte';
  import Button from '../controls/Button.svelte';
  import { googleFontError, normalizeGoogleFont, TYPE_WEIGHTS } from '../../../render/layout/type.js';
  import { isObject } from '../../../render/is.js';

  let { live, f } = $props();

  const families = $derived(Array.isArray(live.get(f.file, f.ptr)) ? live.get(f.file, f.ptr) : []);
  let newFamily = $state('');
  let newFamilyError = $state('');
  let newWeights = $state('');

  function saveFamilies(next) {
    const stored = live.get(f.file, '/typography');
    const type = isObject(stored) ? structuredClone($state.snapshot(stored)) : {};
    if (next.length) type.families = next;
    else delete type.families;
    live.store.set(f.file, '/typography', Object.keys(type).length ? type : undefined, {
      key: `text:${f.file}#${f.ptr}`,
      source: 'panel',
    });
  }
  function setFamilyWeights(index, weights) {
    const next = structuredClone($state.snapshot(families));
    if (!weights.length) return;
    next[index] = { ...next[index], weights };
    saveFamilies(next);
  }
  function removeFamily(index) {
    const next = structuredClone($state.snapshot(families));
    next.splice(index, 1);
    saveFamilies(next);
  }
  const parseWeights = (text) =>
    [
      ...new Set(
        String(text ?? '')
          .split(/[\s,]+/)
          .map(Number)
          .filter((w) => TYPE_WEIGHTS.includes(w)),
      ),
    ].sort((a, b) => a - b);
  function addFamily() {
    const typed = newFamily.trim();
    const weights = parseWeights(newWeights);
    if (!typed || !weights.length) return;
    const family = normalizeGoogleFont(typed);
    if (!family) {
      newFamilyError = googleFontError(typed);
      return;
    }
    newFamilyError = '';
    const next = structuredClone($state.snapshot(families));
    const at = next.findIndex((item) => item.family === family);
    if (at >= 0)
      next[at] = {
        ...next[at],
        weights: [...new Set([...(next[at].weights || []), ...weights])].sort((a, b) => a - b),
      };
    else next.push({ family, weights });
    saveFamilies(next);
    newFamily = '';
    newWeights = '';
  }
</script>

<div class="theme-panel__buttons">
  <p class="google-fonts__name">Google Fonts</p>
  {#each families as item, i (item.family)}
    <div class="fields">
      <Field label={item.family} type="none">
        {#snippet actions()}
          <Button
            variant="ghost"
            icon="trash"
            aria-label="Remove {item.family}"
            onclick={() => removeFamily(i)}
          />
        {/snippet}
        <Field
          label="Weights"
          placeholder="400, 700"
          value={(item.weights || []).join(', ')}
          onvalue={(value) => setFamilyWeights(i, parseWeights(value))}
        />
      </Field>
    </div>
  {/each}
  <div class="fields">
    <Field
      label="Family"
      placeholder="Montserrat"
      value={newFamily}
      error={newFamilyError}
      onvalue={(value) => {
        newFamily = typeof value === 'string' ? value : '';
        newFamilyError = '';
      }}
    />
    <Field
      label="Weights"
      placeholder="400, 700"
      value={newWeights}
      onvalue={(value) => (newWeights = typeof value === 'string' ? value : '')}
    />
    <Button label="Add font" onclick={addFamily} />
  </div>
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .google-fonts__name {
    @include row(var(--space-2));
    margin: 0 0 var(--space-2);
    min-height: var(--size-label);
    color: var(--c-text-strong);
    font-family: var(--f-mono);
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
    line-height: var(--lh-16);
  }
</style>
