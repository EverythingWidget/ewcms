<!--
  The busy spinner (#33): a spinner only, no text, wherever something hasn't taken effect yet
  (an upload's sizes being made, the preview still loading). docs/building-blocks.md "busy".

  <BusyIndicator />                          inline, 16px
  <BusyIndicator overlay size="lg" />        over its positioned parent (a Media tile, a thumbnail)
-->
<script>
  let { overlay = false, size = 'sm' } = $props();
</script>

<span
  class={['busy', size === 'lg' && 'busy--lg', overlay && 'busy--overlay']}
  role="status"
  aria-label="Busy"
>
  <i class="busy__spinner" aria-hidden="true"></i>
</span>
