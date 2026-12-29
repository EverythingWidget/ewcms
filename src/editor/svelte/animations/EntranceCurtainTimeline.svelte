<script module>
  import { clampTo, fmtS } from './entrance-curtain.js';

  const ENDS = [
    {
      row: 'c',
      field: 'in/duration',
      label: 'Curtain in',
      at: (p) => p.curtainIn[1],
      value: (x) => x,
    },
    {
      row: 'c',
      field: 'outStart',
      label: 'Curtain out starts',
      at: (p) => p.curtainOut[0],
      value: (x) => x,
    },
    {
      row: 't',
      label: 'Text in',
      start: 'textDelay',
      duration: 'labelIn/duration',
      at: (p) => p.textIn[0],
      span: (p) => p.textIn,
      min: () => 0,
    },
    {
      row: 't',
      field: 'labelIn/duration',
      label: 'Text in',
      at: (p) => p.textIn[1],
      value: (x, p) => x - p.textIn[0],
    },
    {
      row: 't',
      label: 'Text out',
      start: 'textOutStart',
      duration: 'labelOut/duration',
      at: (p) => p.textOut[0],
      span: (p) => p.textOut,
      min: (p) => p.textIn[1],
    },
    {
      row: 't',
      field: 'labelOut/duration',
      label: 'Text out',
      at: (p) => p.textOut[1],
      value: (x, p) => x - p.textOut[0],
    },
  ];

  const MOVES = [
    { field: 'textDelay', label: 'Text in', span: (p) => p.textIn },
    { field: 'textOutStart', label: 'Text out', span: (p) => p.textOut },
  ];

  const snap = (x, step) => Math.round(x / step) * step;

  function moveEnd(edit, end, x, p0) {
    if (end.span) {
      const stop = end.span(p0)[1];
      const start = Number(Math.min(stop, Math.max(end.min(p0), x)).toFixed(2));
      edit.setResize(end.start, start, end.duration, Number((stop - start).toFixed(2)));
    } else edit.setField(end.field, clampTo(end.field, end.value(x, p0), p0));
  }
</script>

<script>
  import { curtainEdits } from './entrance-curtain.js';

  let { plan: planProp, edit: editProp, f, live } = $props();
  const edit = $derived(editProp || (live && f ? curtainEdits(live.store, f.file, f.ptr) : null));
  const plan = $derived(planProp || edit?.plan() || { total: 1 });

  let width = $state(0);
  let drag = $state.raw(null);

  const total = $derived(Math.max(0.01, plan.total));
  const pct = (v) => (v / total) * 100 + '%';
  const rows = $derived([
    {
      id: 'c',
      name: 'Curtain',
      bars: [
        { ...place(plan.curtainIn), title: `Comes in: 0 to ${fmtS(plan.curtainIn[1])}s` },
        {
          ...place(plan.curtainOut),
          title: `Leaves: ${fmtS(plan.curtainOut[0])} to ${fmtS(plan.curtainOut[1])}s`,
        },
      ],
      gap: { ...place([plan.curtainIn[1], plan.curtainOut[0]]), title: 'Closed' },
    },
    {
      id: 't',
      name: 'Text',
      bars: [
        { ...place(plan.textIn), title: `Text in @ ${fmtS(plan.textIn[0])}s`, move: MOVES[0] },
        { ...place(plan.textOut), title: `Text out @ ${fmtS(plan.textOut[0])}s`, move: MOVES[1] },
      ],
      gap: { ...place([plan.textIn[1], plan.textOut[0]]), title: 'Stays' },
    },
  ]);
  const marks = $derived.by(() => {
    const every = total <= 3 ? 0.5 : total <= 6 ? 1 : 2;
    const out = [];
    for (let t = 0; t <= total + 1e-6; t += every) out.push(t);
    return out;
  });

  function place([a, b]) {
    const from = Math.max(0, a);
    const len = Math.max(0, b - from);
    const fits = len > 0 && !(width > 0 && (len / total) * width < 28);
    return {
      from,
      left: pct(from),
      width: pct(len),
      len: fmtS(Number(len.toFixed(2))) + 's',
      fits,
    };
  }

  function endsNear(row, e) {
    const r = e.currentTarget.getBoundingClientRect();
    const tol = e.pointerType === 'touch' ? 16 : 8;
    const hits = ENDS.filter((end) => end.row === row)
      .map((end) => [end, Math.abs((end.at(plan) / total) * r.width - (e.clientX - r.left))])
      .filter(([, d]) => d <= tol);
    const best = Math.min(...hits.map(([, d]) => d));
    return hits.filter(([, d]) => d - best < 2).map(([end]) => end);
  }
  function barAt(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * total;
    return MOVES.find((m) => {
      const [a, b] = m.span(plan);
      return b - a > 1e-6 && x >= a - 1e-6 && x <= b + 1e-6;
    });
  }

  function down(row, e) {
    if (e.button !== 0) return;
    const ends = endsNear(row, e);
    const bar = ends.length || row !== 't' ? null : barAt(e);
    if (!ends.length && !bar) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = ends.length
      ?
        {
          kind: 'end',
          id: e.pointerId,
          x0: e.clientX,
          p0: plan,
          ends,
          end: ends.length === 1 ? ends[0] : null,
        }
      : { kind: 'move', id: e.pointerId, x0: e.clientX, p0: plan, bar, start0: bar.span(plan)[0] };
  }

  function move(row, e) {
    const track = e.currentTarget;
    if (!drag) {
      track.style.cursor = endsNear(row, e).length
        ? 'ew-resize'
        : row === 't' && barAt(e)
          ? 'grab'
          : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    const r = track.getBoundingClientRect();
    const step = e.shiftKey ? 0.1 : 0.01;
    if (drag.kind === 'move') {
      const x = drag.start0 + ((e.clientX - drag.x0) / r.width) * total;
      edit.setField(drag.bar.field, clampTo(drag.bar.field, snap(x, step), drag.p0));
      return;
    }
    if (!drag.end) {
      const dx = e.clientX - drag.x0;
      if (Math.abs(dx) < 3) return;
      drag = { ...drag, end: dx > 0 ? drag.ends.at(-1) : drag.ends[0] };
    }
    moveEnd(edit, drag.end, snap(((e.clientX - r.left) / r.width) * total, step), drag.p0);
  }

  function up(e) {
    if (drag && e.pointerId === drag.id) drag = null;
  }

  const arrow = (e) => (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0);

  function nudgeBar(bar, e) {
    const dir = arrow(e);
    if (!dir) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.01;
    edit.setField(bar.field, clampTo(bar.field, snap(bar.span(plan)[0] + dir * step, step), plan));
  }

  function nudgeEnd(end, e) {
    const dir = arrow(e);
    if (!dir) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.01;
    if (end.span) return moveEnd(edit, end, snap(end.at(plan) + dir * step, step), plan);
    const now = end.value(end.at(plan), plan);
    edit.setField(end.field, clampTo(end.field, snap(now + dir * step, step), plan));
  }
</script>

<div
  class={['entrance-curtain-timeline', drag && 'is-dragging', drag?.kind === 'move' && 'is-moving']}
  style:--tick={pct(0.5)}
>
  {#each rows as row (row.id)}
    <div class="entrance-curtain-timeline__row">
      <span class="entrance-curtain-timeline__name">{row.name}</span>
      <div
        class="entrance-curtain-timeline__track"
        role="group"
        aria-label={row.name}
        bind:clientWidth={width}
        onpointerdown={(e) => down(row.id, e)}
        onpointermove={(e) => move(row.id, e)}
        onpointerup={up}
        onpointercancel={up}
        onlostpointercapture={up}
      >
        <div class="entrance-curtain-timeline__bars">
          {#each row.bars as b, i (i)}
            {#if b.move}
              <i
                class="entrance-curtain-timeline__bar is-move is-text"
                style:left={b.left}
                style:width={b.width}
                title={b.title}
                tabindex="0"
                role="slider"
                aria-label="Move {b.move.label}"
                aria-valuenow={b.from}
                aria-valuemin="0"
                aria-valuemax={plan.total}
                onkeydown={(e) => nudgeBar(b.move, e)}
              >
                <span class="entrance-curtain-timeline__len" aria-hidden="true" hidden={!b.fits}
                  >{b.len}</span
                >
              </i>
            {:else}
              <i
                class="entrance-curtain-timeline__bar is-move"
                style:left={b.left}
                style:width={b.width}
                title={b.title}
              >
                <span class="entrance-curtain-timeline__len" aria-hidden="true" hidden={!b.fits}
                  >{b.len}</span
                >
              </i>
            {/if}
          {/each}
          <span
            class="entrance-curtain-timeline__gap"
            style:left={row.gap.left}
            style:width={row.gap.width}
            title="{row.gap.title} {row.gap.len}"
            aria-hidden="true"
          >
            <span class="entrance-curtain-timeline__len" hidden={!row.gap.fits}>{row.gap.len}</span>
          </span>
        </div>
        {#each ENDS.filter((end) => end.row === row.id) as end, i (i)}
          <button
            type="button"
            class={['entrance-curtain-timeline__handle', drag?.end === end && 'is-active']}
            style:left={pct(Math.min(total, Math.max(0, end.at(plan))))}
            title="{end.label} (drag, or arrow keys)"
            aria-label={end.label}
            onkeydown={(e) => nudgeEnd(end, e)}
          ></button>
        {/each}
      </div>
    </div>
  {/each}
  <div class="entrance-curtain-timeline__axis">
    {#each marks as t (t)}<span style:left={pct(t)}>{fmtS(t)}s</span>{/each}
  </div>
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .entrance-curtain-timeline {
    @include stack(var(--space-3));
    padding: 0;
    background: none;
    box-shadow: none;
  }

  .entrance-curtain-timeline.is-dragging {
    user-select: none;
    cursor: ew-resize;
  }

  .entrance-curtain-timeline__row {
    @include stack(var(--space-1));
  }

  .entrance-curtain-timeline__name {
    @include label-caps;
    color: var(--c-text-quiet);
  }

  .entrance-curtain-timeline__track {
    position: relative;
    height: 28px;
    touch-action: none;
  }

  .entrance-curtain-timeline__bars {
    position: absolute;
    inset: 0;
    border-radius: var(--radius-sm);
    pointer-events: none;
    overflow: hidden;
    background: var(--white-a04);

    &::after {
      content: '';
      position: absolute;
      inset: 0;
      background: repeating-linear-gradient(
        to right,
        var(--c-fill-active) 0 1px,
        transparent 1px var(--tick, 25%)
      );
    }
  }

  .entrance-curtain-timeline__bar {
    position: absolute;
    top: 0;
    bottom: 0;
    @include row;
    justify-content: center;
    overflow: hidden;
    box-sizing: border-box;
  }

  .entrance-curtain-timeline__len {
    font-size: var(--fs-2xs);
    line-height: 1;
    letter-spacing: var(--ls-02);
    font-variant-numeric: tabular-nums;
    color: var(--c-on-bar);
    pointer-events: none;
    white-space: nowrap;
    user-select: none;
    transform: translateY(1px);
  }

  .entrance-curtain-timeline__bar.is-text.is-move .entrance-curtain-timeline__len {
    color: var(--c-on-bar-active);
  }

  .entrance-curtain-timeline__gap {
    position: absolute;
    top: 0;
    bottom: 0;
    @include row;
    justify-content: center;
    overflow: hidden;
    pointer-events: none;
    box-sizing: border-box;

    .entrance-curtain-timeline__len {
      color: var(--c-text-soft);
    }
  }

  .entrance-curtain-timeline__bar.is-move {
    background: var(--white-a55);
  }

  .entrance-curtain-timeline__bar.is-text.is-move {
    background: var(--c-link);
  }

  .entrance-curtain-timeline__bar.is-text {
    pointer-events: auto;
    cursor: grab;
    outline: none;

    &:focus-visible {
      box-shadow: inset 0 0 0 1px var(--c-accent);
    }
  }

  .entrance-curtain-timeline.is-moving .entrance-curtain-timeline__bar.is-text {
    cursor: grabbing;
  }

  .entrance-curtain-timeline__handle {
    position: absolute;
    z-index: 2;
    top: -4px;
    bottom: -4px;
    width: 16px;
    margin-left: -8px;
    padding: 0;
    border: 0;
    background: none;
    cursor: ew-resize;
    outline: none;

    &::before {
      content: '';
      position: absolute;
      left: 4px;
      top: 0;
      bottom: 0;
      width: 4px;
      border-radius: var(--radius-sm);
      background: var(--c-text-dim);
      box-shadow: 0 0 0 1px var(--black-a70);
      opacity: 1;
      transition:
        background var(--dur-fast),
        box-shadow var(--dur-fast);
    }

    .entrance-curtain-timeline:hover &::before {
      background: var(--c-text);
    }

    &:hover::before,
    &:focus-visible::before,
    &.is-active::before {
      opacity: 1;
      background: var(--c-accent);
      box-shadow:
        0 0 0 1px var(--black-a60),
        0 0 0 4px color-mix(in srgb, var(--c-accent) 18%, transparent);
    }
  }

  .entrance-curtain-timeline__axis {
    position: relative;
    height: 12px;
    font-size: var(--fs-xs);
    color: var(--c-text-faint);

    span {
      position: absolute;
      top: 0;
      transform: translateX(-50%);
      white-space: nowrap;
    }

    span:first-child {
      transform: none;
    }
  }
</style>
