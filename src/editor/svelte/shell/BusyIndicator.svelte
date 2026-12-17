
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
