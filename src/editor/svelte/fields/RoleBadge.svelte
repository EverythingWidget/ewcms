<!-- A role colors' badge: a small box in its background color with "Aa" (the title color), a line (the text color) and a dot (the accent). Theme › Colors and the role colors picker draw it; `theme` is the site's theme, `name` one of the 5 role colors. -->
<script>
  import { previewOf } from '../../lib/role-colors.js';

  let { theme, name } = $props();

  const p = $derived(previewOf(theme || {}, name));
</script>

<span
  class={['role-badge', !p.background && 'is-transparent']}
  style:--chip-bg={p.background || 'transparent'}
  style:--chip-fg={p.title || 'currentColor'}
  style:--tx={p.text || 'currentColor'}
  style:--ac={p.accent || 'currentColor'}
  aria-hidden="true"
>
  <b>Aa</b><span class="role-badge__line"></span><span class="role-badge__dot"></span>
</span>

<style lang="scss">
  .role-badge {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--space-1);
    box-sizing: border-box;
    width: 64px;
    height: 20px;
    margin-inline-start: auto;
    padding: 0 var(--space-1);
    border-radius: var(--radius-sm);
    background: var(--chip-bg);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--white) 24%, transparent);
    font-size: var(--fs-sm);
    line-height: var(--lh-20);
    letter-spacing: 0;
    text-transform: none;

    &.is-transparent {
      outline: 1px dashed var(--c-text-faint);
      outline-offset: -1px;
    }

    b {
      color: var(--chip-fg);
      font-weight: var(--fw-medium);
    }
  }

  .role-badge__line {
    flex: 1;
    height: 1px;
    background: color-mix(in srgb, var(--tx) 70%, transparent);
  }

  .role-badge__dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: var(--radius-round);
    background: var(--ac);
  }
</style>
