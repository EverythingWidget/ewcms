<script>
  import Field from './Field.svelte';
  import { grow } from '../../lib/grow.js';

  let { shown: shownProp, onvalue, context = {}, f, setValue } = $props();
  const shown = $derived(shownProp || context.shown || { col: 1, span: 1, row: 1, cols: 120 });
  const put = (value) => (onvalue ? onvalue(value) : setValue?.(f, value));

  const HINT_MS = 4000;
  let snapHint = $state('');
  let snapAt = $state('');
  let hintTimer = 0;
  function showHint(text, at) {
    snapHint = text;
    snapAt = at;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (snapHint = ''), HINT_MS);
  }
  $effect(() => () => clearTimeout(hintTimer));
  let hintFor = $state(null);
  $effect(() => {
    const now = `${shown.col}:${shown.span}:${shown.row}:${shown.cols}`;
    if (hintFor !== null && hintFor !== now) snapHint = '';
    hintFor = now;
  });
  function typeColumn(v) {
    if (!Number.isFinite(v)) return;
    const max = shown.cols - shown.span + 1;
    const n = Math.round(v);
    put({ col: v });
    if (n > max) showHint(`Too wide to start at ${n}`, 'col');
    else if (n < 1) showHint('Columns start at 1', 'col');
    else snapHint = '';
  }
  function typeRow(v) {
    if (!Number.isFinite(v)) return;
    const n = Math.round(v);
    put({ row: v });
    if (n < 1) showHint('Rows start at 1', 'row');
    else snapHint = '';
  }
  function typeWidth(v) {
    if (!Number.isFinite(v)) return;
    put({ span: v });
  }
</script>

<Field label="Position" type="none">
  <div class="fields grid-position-field__position">
    <div class="is-half grid-position-field__place">
      <Field
        bare
        half
        type="number"
        label="Column"
        unit="Column"
        min={1}
        max={shown.cols - shown.span + 1}
        value={shown.col}
        onvalue={typeColumn}
      />
      {#if snapHint && snapAt === 'col'}
        <div class="grid-position-field__snap-wrap" transition:grow>
          <span class="field__hint grid-position-field__snap" aria-live="polite">{snapHint}</span>
        </div>
      {/if}
    </div>
    <div class="is-half grid-position-field__place">
      <Field
        bare
        half
        type="number"
        label="Row"
        unit="Row"
        min={1}
        value={shown.row}
        onvalue={typeRow}
      />
      {#if snapHint && snapAt === 'row'}
        <div class="grid-position-field__snap-wrap" transition:grow>
          <span class="field__hint grid-position-field__snap" aria-live="polite">{snapHint}</span>
        </div>
      {/if}
    </div>
    <Field
      bare
      half
      type="number"
      label="Width"
      unit="Width"
      min={1}
      max={shown.cols}
      value={shown.span}
      onvalue={typeWidth}
    />
  </div>
</Field>

<style lang="scss">
  .grid-position-field__place {
    display: flex;
    flex-direction: column;
    align-self: start;
    min-width: 0;
  }

  .grid-position-field__snap-wrap {
    padding-top: var(--gap-label);
  }
</style>
