<script module>
  export const layoutFlow = $state({ n: 0 });
</script>

<script>
  import { untrack } from 'svelte';
  import { shownRows as shownRowsIn } from '../../overlay/shown-rows.js';
  import { linkOf } from '../../../render/layout/index.js';
  import { widgetType } from '../../../widgets/index.js';
  import { nameOf } from '../fields/content-groups.js';
  import { ui } from '../state/ui.svelte.js';
  import { shownSection } from '../../lib/item-section.js';
  import Field from '../fields/Field.svelte';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import { widgetTabOf } from '../../forms/widget-tabs.js';
  import Hint from '../controls/Hint.svelte';

  import { widgetAt, widgetOf } from '../../lib/widget-at.js';

  let {
    live,
    bridge,
    file: fileProp,
    at: atProp,
    id: idProp,
    widget: widgetProp,
    part: partProp = 'measure',
    f,
  } = $props();

  const loc = $derived(f ? widgetAt(live, f) : null);
  const file = $derived(fileProp || f?.file || loc?.file || '');
  const at = $derived(atProp ?? loc?.at);
  const id = $derived(idProp || loc?.id || '');
  const widget = $derived(widgetProp || (f ? widgetOf(live, f) : {}));
  const part = $derived(f?.info === 'widget-link' ? 'link' : partProp);

  const link = $derived(linkOf(widget, ui.viewport === 'phone'));
  const leader = $derived.by(() => {
    if (!link) return '';
    live.current(file);
    const widget = (shownSection(live.store, file, at)?.widgets || []).find(
      (w) => w?.id === link.to,
    );
    const label = [widgetType(widget?.type)?.label, widget?.role].filter(Boolean).join(' · ');
    return widget ? nameOf(widget) || label || widget.id : link.to;
  });

  const SETTLED_FRAMES = 10;
  const layoutShown = $derived(widgetTabOf(ui.form) === 'layout');
  const phoneNow = () => ui.viewport === 'phone';
  $effect(() => {
    void ui.previewVersion;
    void ui.viewport;
    if (!layoutShown || part !== 'measure') return;
    const doc = bridge?.doc;
    if (!doc?.documentElement) return;
    let queued = false;
    const seen = new WeakMap();
    const rowOf = (el) =>
      el.style.getPropertyValue('--fr') + '/' + el.style.getPropertyValue('--frs');
    for (const el of doc.querySelectorAll('[style*="--fr"]')) seen.set(el, rowOf(el));
    const mo = new MutationObserver((records) => {
      let changed = false;
      for (const r of records) {
        const now = rowOf(r.target);
        if (seen.get(r.target) !== now) changed = true;
        seen.set(r.target, now);
      }
      if (queued || !changed) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        untrack(() => layoutFlow.n++);
      });
    });
    mo.observe(doc.documentElement, {
      attributes: true,
      attributeFilter: ['style'],
      childList: true,
      subtree: true,
    });
    untrack(() => layoutFlow.n++);
    const win = doc.defaultView;
    let frames = 0;
    let raf = 0;
    let last = null;
    let same = 0;
    const again = () => {
      const row = shownRowsIn(doc, [id], { phone: phoneNow() })[id]?.row ?? 0;
      same = row === last ? same + 1 : 0;
      last = row;
      if (same === 0) untrack(() => layoutFlow.n++);
      if (same < SETTLED_FRAMES && ++frames < 90) raf = win.requestAnimationFrame(again);
    };
    raf = win.requestAnimationFrame(again);
    return () => {
      mo.disconnect();
      win.cancelAnimationFrame(raf);
    };
  });
</script>

{#if part === 'link'}
  <Field label="Follows">
    <Hint flush>
      {#if link}{leader}, gap {link.gap}{#if link.gap === 0}
          · edges touching{/if}{:else}Free (not linked){/if}{#if link} · typing a row unlinks it{/if}<InfoHelp label="About links"
        ><b>Linked</b>: a widget that follows another sits under it, a gap of rows apart (gap 0:
        their edges touch), and moves when it grows or moves. Leave one immediately under another
        and it is linked automatically. To link with a gap, drag the filled circle above the
        selected widget onto the empty circle under another. To unlink, use Detach on the joined
        edge or here (it stays where it is), drop the filled circle anywhere else, or click the
        line and press Delete. Desktop and Phone have their own links.</InfoHelp
      >
    </Hint>
  </Field>
{/if}
