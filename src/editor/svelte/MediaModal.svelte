<!--
  Media window: every image the site can use, the ones uploaded to Cloudflare R2
  (content/images.json) and the ones in media/ (the media manifest). Like the
  Pages and Sources windows: the header with where it is, the images left (a grid, filtered
  by All / R2 / Local), the selected one right: a larger preview, its sizes, where the
  content uses it (click to go there) and its alt text, which belongs to the image.
  Upload (or drop files anywhere on the window) resizes and stores them in R2, a few at a
  time, each tile showing how far it is. Opened from an image field (openMedia, with `pick`)
  it offers "Use this image": the field gets the key, one undo step. Delete is only there for
  images nothing uses. Alt text, credit and Delete go straight to disk (source.mediaOp), like uploads.
  Where it is lives in ui.media (persist.js).
-->
<script>
  import { plural } from '../lib/format.js';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import { tick } from 'svelte';
  import ExplorerHead from './ExplorerHead.svelte';
  import ExplorerSplit from './ExplorerSplit.svelte';
  import { explorerWindowWidth, isExplorerNarrow } from '../lib/explorer-split.js';
  import ListItemRow from './ListItemRow.svelte';
  import Tabs from './Tabs.svelte';
  import { ui, selectText } from './ui.svelte.js';
  import { closeModal, modal, openModal } from './modals.svelte.js';
  import {
    media,
    fallback,
    imageUrl,
    isR2,
    imageInfo,
    imageLine,
    thumbUrl,
  } from './media.svelte.js';
  import { labelFor } from './content-groups.js';
  import { editorName, imageKeys, imageName, imageNameParts } from '../lib/editor-name.js';
  import { splitEdit } from '../../render/helpers.js';
  import { imageUses } from '../lib/image-uses.js';
  import { appendImages } from '../lib/image-list.js';
  import { parse } from '../lib/pointer.js';
  import { mediaOp, upload } from '../source.js';
  import { toast } from './toasts.svelte.js';
  import { SITE, pageIdOf, sourceIdOf } from '../../render/files.js';
  import { pathOfId } from '../../render/routes.js';
  import Hint from './Hint.svelte';

  /** An image's name in the editor: its file name, with its folder only when another has it too. */
  const imageLabel = (k) => imageName(k, imageKeys(media));
  /** The same, split into the folders in front (may be cut with “…” on a tile) and the file name. */
  const imageParts = (k) => imageNameParts(k, imageKeys(media));

  // live: reactive store (live.svelte.js); bridge: the preview; actions: setPanel, pickTarget
  let { live, bridge, actions } = $props();

  const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/tiff';
  const FILTERS = [
    ['all', 'All'],
    ['r2', 'R2'],
    ['local', 'Local'],
  ];
  // without the R2 keys (media.r2), the window's own words: Upload saves to media/
  const HINTS = {
    all: 'Every image the site can use. Pick one to see where it is used and to edit its alt text. Drop images on this window to upload them.',
    local:
      'Local images are saved with your site and resized to WebP (480, 960, 1600 px) with their size and color. Pick one to see where it is used and to edit its alt text.',
    r2: 'Images uploaded to Cloudflare R2 show here once it is set up. Local images are under Local.',
  };
  const R2_HELP = 'https://github.com/EverythingWidget/ewcms#images-on-cloudflare-r2';
  const uid = $props.id();
  let dialog = $state();
  let confirming = $state(false);
  let busy = $state(false);
  let dropping = $state(false);
  let alt = $state('');
  let credit = $state({ name: '', source: '' });
  // uploads in progress: { id, name, url, progress } (0..1 bytes sent, 1: resizing; null: waiting)
  let pending = $state([]);

  const key = $derived(ui.media.key);
  const keys = $derived(
    [...Object.keys(media.images).filter(isR2), ...Object.keys(media.manifest).sort()].filter(
      (k) => (ui.media.filter === 'r2' ? isR2(k) : ui.media.filter === 'local' ? !isR2(k) : true),
    ),
  );
  const setUpR2 = $derived(!media.r2 && ui.media.filter === 'r2');
  const known = $derived(!!key && (isR2(key) || !!media.manifest[key]));
  // where the content (with unsaved edits) uses the selected image
  const uses = $derived.by(() => {
    return known ? imageUses(live.files, key) : [];
  });
  const pick = $derived(ui.media.pick ? splitEdit(ui.media.pick) : null);
  const current = $derived(pick ? live.get(pick.file, pick.ptr) : undefined);
  // an image list's Add image (openMedia multi): clicks toggle, in pick order; Add appends them
  const multi = $derived(ui.media.multi?.list ? ui.media.multi : null);
  let picked = $state([]);
  const n = $derived(picked.length);

  function toggle(k) {
    picked = picked.includes(k) ? picked.filter((p) => p !== k) : [...picked, k];
    select(picked.includes(k) ? k : (picked.at(-1) ?? ''));
  }

  function addPicked() {
    const { file, ptr } = splitEdit(multi.list);
    const list = appendImages(live.get(file, ptr), picked, multi);
    live.store.set(file, ptr, list, { source: 'panel', structure: true });
    close();
  }

  function select(next) {
    ui.media.key = next;
    confirming = false;
    alt = media.images[next]?.alt || '';
    credit = { name: '', source: '', ...media.images[next]?.credit };
  }

  /** Shown (openMedia in media.svelte.js, a refresh: persist.js): on its image. */
  async function onopen() {
    picked = [];
    select(ui.media.key);
    await tick();
    const tile = dialog.querySelector('.mtile.is-selected') || dialog.querySelector('.mtile');
    tile?.focus({ preventScroll: true });
    tile?.scrollIntoView({ block: 'nearest' });
  }

  // it waits for the content (a refresh opens it before it is loaded)
  const ready = () => live.loaded;

  const close = () => closeModal('media');

  // ExplorerSplit (the Sources pattern): below 640px of the window's own width one pane at a
  // time; a click on an image slides its detail in, Back (or the crumb) goes back to the images
  let narrow = $state(isExplorerNarrow(explorerWindowWidth(1040)));
  let detailOpen = $state(false);

  async function openDetail() {
    detailOpen = true;
    await tick();
    dialog?.querySelector('.exsplit__detail [aria-label="Back to images"]')?.focus();
  }

  function closeDetail() {
    if (!detailOpen) return;
    detailOpen = false;
    tick().then(() =>
      dialog?.querySelector('.media-list .mtile.is-selected, .media-list .mtile')?.focus(),
    );
  }

  // wide → narrow: they were already seeing the selected image, keep it (Sources does the same)
  let lastNarrow;
  $effect(() => {
    const now = narrow;
    if (lastNarrow === false && now && key && !multi) detailOpen = true;
    lastNarrow = now;
  });

  // ---- upload: picked or dropped, two at a time
  function pickFiles() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ACCEPT;
    input.multiple = true;
    input.onchange = () => add([...input.files]);
    input.click();
  }

  let nextId = 0;
  function add(files) {
    const imageFiles = files.filter((f) => ACCEPT.split(',').includes(f.type));
    if (imageFiles.length < files.length)
      toast(
        `Skipped ${files.length - imageFiles.length} file(s): not a JPEG, PNG, WebP, AVIF, GIF or TIFF`,
        {
          kind: 'error',
        },
      );
    const jobs = imageFiles.map((file) => ({
      id: ++nextId,
      file,
      name: file.name,
      url: URL.createObjectURL(file),
      progress: null,
    }));
    pending = [...jobs, ...pending];
    // this batch (and any still running): counted for one summary at the end (F72)
    batch.total += jobs.length;
    run();
  }

  // the uploads since the window went quiet: one summary toast when the last one is done, not
  // a toast per image (F72); a single image keeps its own
  let batch = $state({ total: 0, done: 0, failed: 0, existing: 0 });
  /** One upload ended: 'new', 'existing' (already there) or 'failed'. */
  function counted(result) {
    if (result === 'failed') batch.failed++;
    else batch.done++;
    if (result === 'existing') batch.existing++;
    const { total, done, failed, existing } = batch;
    if (done + failed < total) return;
    batch = { total: 0, done: 0, failed: 0, existing: 0 };
    if (total < 2) return;
    const fresh = done - existing;
    toast(`Uploaded ${done} of ${total} images`, {
      kind: failed ? 'error' : 'ok',
      note: [
        existing && `${existing} already there`,
        failed && `${failed} failed`,
        fresh && `${fresh} new`,
      ]
        .filter(Boolean)
        .join(' · '),
      timeout: failed ? 0 : 5000,
    });
  }

  let running = 0;
  async function run() {
    while (running < 2) {
      const job = pending.find((j) => j.progress === null);
      if (!job) return;
      running++;
      send(job).finally(() => {
        running--;
        run();
      });
    }
  }

  async function send(job) {
    const set = (p) =>
      (pending = pending.map((j) => (j.id === job.id ? { ...j, progress: p } : j)));
    set(0);
    try {
      const res = await upload(job.file, set);
      if (res.local) {
        // no R2 keys: saved in media/ and resized there; the fresh list has it
        media.manifest = res.media;
        URL.revokeObjectURL(job.url);
        if (ui.media.filter === 'r2') ui.media.filter = 'local';
      } else {
        media.images[res.key] = { ...res.image, ...media.images[res.key] };
        media.blobs[res.key] = job.url;
        if (ui.media.filter === 'local') ui.media.filter = 'all';
      }
      select(res.key);
      const where = res.local ? 'Local' : 'R2';
      if (batch.total < 2)
        toast(res.existing ? `${job.name} is already in ${where}` : `Uploaded ${job.name}`, {
          kind: 'ok',
          note: imageLabel(res.key),
        });
      counted(res.existing ? 'existing' : 'new');
    } catch (err) {
      URL.revokeObjectURL(job.url);
      toast(`${job.name}: ${err.message}`, { kind: 'error', timeout: 0 });
      counted('failed');
    } finally {
      pending = pending.filter((j) => j.id !== job.id);
    }
  }

  const drop = {
    ondragover(e) {
      if (![...e.dataTransfer.types].includes('Files')) return;
      e.preventDefault();
      dropping = true;
    },
    ondragleave(e) {
      if (e.target === dialog || !dialog.contains(e.relatedTarget)) dropping = false;
    },
    ondrop(e) {
      e.preventDefault();
      dropping = false;
      add([...e.dataTransfer.files]);
    },
  };

  // ---- the selected image
  async function saveAlt() {
    const text = alt.replace(/\s+/g, ' ').trim();
    if (text === (media.images[key]?.alt || '')) return;
    try {
      await mediaOp({ op: 'alt', key, alt: text });
      toast(text ? 'Alt text saved' : 'Alt text removed', { kind: 'ok', note: imageLabel(key) });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
  }

  async function saveCredit() {
    const was = media.images[key]?.credit || {};
    const next = { ...was, name: credit.name.trim(), source: credit.source.trim() };
    if (next.name === (was.name || '') && next.source === (was.source || '')) return;
    try {
      await mediaOp({ op: 'credit', key, credit: next });
      toast(next.name ? 'Credit saved' : 'Credit removed', { kind: 'ok', note: imageLabel(key) });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
  }

  async function remove() {
    busy = true;
    try {
      await mediaOp({ op: 'delete', key });
      toast(`Deleted ${imageLabel(key)}`, { kind: 'ok' });
      delete media.blobs[key];
      select('');
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    } finally {
      busy = false;
    }
  }

  async function askDelete() {
    confirming = true;
    await tick();
    dialog.querySelector('.confirm button')?.focus();
  }

  function use() {
    // no alt text yet: say so where it is picked (live it was alt="" on every image: F74)
    if (!media.images[key]?.alt)
      toast('This image has no alt text yet', {
        note: 'Add it in Media (Alt text): what the image shows, for screen readers',
      });
    // rendered again: the image's <img> (srcset, size) is the render's; a new widget has
    // none yet (it showed only after a reload: F75)
    live.store.set(pick.file, pick.ptr, key, { source: 'panel', structure: true });
    close();
  }

  /** A use as a row: "Noor Vermeer / image 4" in "people.json" */
  const where = (u) => ({
    name: labelFor(live.store, u).replace(
      /images \/ #?(\d+)(?: \/ src)?$/,
      (_, n) => `image ${Number(n) + 1}`,
    ),
    meta: editorName(u.file),
  });

  /** Go to a use: a list item in Sources, a page's field, a setting. */
  function go(u) {
    closeModal(ui.modals[0]); // every modal: the use is behind them
    const parts = parse(u.ptr);
    if (sourceIdOf(u.file))
      return openModal('sources', {
        file: u.file,
        index: Number(parts[1]) || 0,
        property: parts.slice(2).join('.'),
        edit: null,
      });
    if (u.file === SITE) return actions.setPanel('site-settings');
    actions.setPanel('pages');
    const id = pageIdOf(u.file);
    if (id === null) return;
    const path = pathOfId(id);
    const edit = `${u.file}#${u.ptr}`;
    const pickField = () => {
      const el = bridge.doc?.querySelector(`[data-edit="${CSS.escape(edit)}"]`);
      if (!el) return toast(`${where(u).name} is not shown on ${path}`, { kind: 'error' });
      bridge.focusEdit(edit);
      selectText(edit); // the Sections tab opens its group and scrolls to it
    };
    if (bridge.path() === path) return pickField();
    // another page: pick the field once the preview has loaded it (and set itself up)
    const shown = ui.previewVersion;
    actions.pickTarget(ui.pages.find((p) => p.path === path) || { kind: 'page', path, title: id });
    let tries = 0;
    const wait = () => {
      if (ui.previewVersion !== shown && bridge.api && bridge.path() === path)
        setTimeout(pickField, 200);
      else if (++tries < 50) setTimeout(wait, 100);
    };
    wait();
  }
</script>

<!-- Esc closes a modal <dialog> by itself; a click on the backdrop lands on the dialog. -->
{#snippet mediaHead(back = '')}
  <ExplorerHead
    title="Media"
    icon="fa-images"
    sep="/"
    crumbs={key ? [{ label: imageLabel(key) }] : []}
    {back}
    onback={closeDetail}
    onclose={close}
  />
{/snippet}


<dialog
  class={['modal__box', 'media-modal', dropping && 'is-drop']}
  aria-label="Media"
  bind:this={dialog}
  {@attach modal('media', { onopen, ready })}
  onclick={(e) => e.target === dialog && close()}
  {...drop}
>
  <ExplorerSplit
    columns="minmax(320px, 1fr) minmax(320px, 400px)"
    bind:narrow
    open={detailOpen}
  >
    {#snippet head()}{@render mediaHead()}{/snippet}
    {#snippet listHead()}{@render mediaHead()}{/snippet}
    {#snippet detailHead()}{@render mediaHead('Back to images')}{/snippet}
    {#snippet listPane()}
  <nav class="media-list" aria-label="Images">
    <div class="row media-list__head">
      <Tabs
        class="media-filter"
        role="group"
        label="Show"
        tabs={FILTERS}
        value={ui.media.filter}
        onpick={(v) => (ui.media.filter = v)}
      />
      <Button
        icon="upload"
        title={media.r2
          ? 'Upload images to R2 (or drop them here)'
          : 'Upload images (or drop them here)'}
        onclick={pickFiles}
      >
        Upload
      </Button>
    </div>
    {#if setUpR2}
      <!-- R2 tab without the R2 keys: how to set it up; Upload saves to media/ meanwhile -->
      <div class="media-setup">
        <i class="fa-solid fa-cloud media-setup__icon" aria-hidden="true"></i>
        <b class="media-setup__title">R2 isn’t set up yet</b>
        <span>
          Images on Cloudflare R2 load from your own image domain. Add these keys to
          <code>.env.local</code> in your site, then restart <code>npm run dev</code>:
        </span>
        <span class="media-setup__keys">
          <code>R2_ACCOUNT_ID</code> <code>R2_ACCESS_KEY_ID</code>
          <code>R2_SECRET_ACCESS_KEY</code> <code>R2_BUCKET</code>
        </span>
        <span>Until then, Upload saves the images locally (Local).</span>
        <a class="media-setup__link" href={R2_HELP} target="_blank" rel="noopener">
          How to set up R2 ›
        </a>
      </div>
    {/if}
    <ul class="media-grid">
      {#each pending as job (job.id)}
        <li class="mtile mtile--busy">
          <img src={job.url} alt="" />
          <span class="mtile__state">
            {job.progress === null
              ? `Waiting… (${batch.done + batch.failed} of ${batch.total} done)`
              : job.progress < 1
                ? `Uploading ${Math.round(job.progress * 100)}%`
                : 'Resizing…'}
          </span>
        </li>
      {/each}
      {#each keys as k (k)}
        <li>
          <button
            type="button"
            class={[
              'mtile',
              (multi ? picked.includes(k) : k === key) && 'is-selected',
              k === current && 'is-current',
            ]}
            title="{imageLabel(k)} · {imageLine(k)}"
            aria-label={imageLabel(k)}
            aria-current={!multi && k === key}
            aria-pressed={multi ? picked.includes(k) : undefined}
            onclick={() => {
              if (multi) return toggle(k);
              select(k);
              if (narrow) openDetail();
            }}
          >
            <img src={thumbUrl(k)} alt="" loading="lazy" {@attach fallback(k)} />
            <!-- its file name, over the image's foot (the tile's size stays): F74 -->
            <span class="mtile__name" aria-hidden="true"
              >{#if imageParts(k).prefix}<span class="mtile__dir">{imageParts(k).prefix}</span
                >{/if}<span>{imageParts(k).base}</span></span
            >
            {#if multi && picked.includes(k)}
              <span class="mtile__num">{picked.indexOf(k) + 1}</span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
    {#if !keys.length && !pending.length && !setUpR2}
      <Hint>No images here yet: upload some, or drop them on this window.</Hint>
    {/if}
  </nav>
    {/snippet}
    {#snippet detailPane()}
  <section class="media-detail">
    {#if key && known}
      {@const info = imageInfo(key)}
      <header class="media-detail__head">
        <h4 class="media-detail__title">{imageLabel(key)}</h4>
        {#if pick}
          <Button
            variant="primary"
            icon="check"
            disabled={key === current}
            onclick={use}
          >
            Use this image
          </Button>
        {/if}
      </header>
      <img class="media-preview" src={imageUrl(key)} alt="" {@attach fallback(key)} />
      <Hint flush>{imageLine(key)}</Hint>

      <Field label="Alt text (what the image shows, for screen readers)" wrap>
        {#snippet actions()}{#if !media.images[key]?.alt}<b class="media-alt-missing"
              >None yet: please add one</b
            >{/if}{/snippet}
        <textarea
          id="{uid}-alt"
          class="tf__input"
          placeholder="e.g. A woman in a white shirt on a balcony"
          bind:value={alt}
          onchange={saveAlt}></textarea>
      </Field>
      <div class="media-credit">
        <Field label="Credit (photographer)" wrap>
          <input
            id="{uid}-credit"
            class="tf__input"
            placeholder="empty: none"
            bind:value={credit.name}
            onchange={saveCredit}
          />
        </Field>
        <Field label="Credit link" wrap>
          <input
            id="{uid}-credit-src"
            class="tf__input"
            placeholder="https://…"
            bind:value={credit.source}
            onchange={saveCredit}
          />
        </Field>
      </div>

      <Field label={uses.length ? `Used in ${plural(uses.length, 'place')}` : 'Not used'}>
        <ul class="list">
          {#each uses as u (`${u.file}#${u.ptr}`)}
            {@const w = where(u)}
            <li>
              <ListItemRow
                tone="modal"
                icon="file-lines"
                go
                name={w.name}
                meta={w.meta}
                onclick={() => go(u)}
              />
            </li>
          {/each}
        </ul>
      </Field>

      {#if !uses.length}
        {#if confirming}
          <div class="confirm">
            Delete {imageLabel(key)}{info.storage === 'R2'
              ? ' and all its sizes from R2'
              : ''}?
            <Button onclick={() => (confirming = false)}>Cancel</Button>
            <Button variant="danger" icon="trash" disabled={busy} onclick={remove}>
              Delete
            </Button>
          </div>
        {:else}
          <div class="row">
            <Button variant="danger" icon="trash" onclick={askDelete}>Delete</Button>
          </div>
        {/if}
      {/if}
    {:else if key}
      <Hint flush>{imageLabel(key)} is not available any more.</Hint>
    {:else}
      <Hint flush>
        {multi
          ? 'Pick the images to add, in order: each one you click gets its number. Click it again to leave it out.'
          : pick
            ? 'Pick an image on the left, or upload one, then Use this image.'
            : media.r2
              ? 'Every image the site can use: uploaded to R2, or local. Pick one to see where it is used and to edit its alt text. Drop images on this window to upload them.'
              : HINTS[ui.media.filter] || HINTS.all}
      </Hint>
    {/if}
  </section>
    {/snippet}
  </ExplorerSplit>

  {#if multi}
    <!-- a fixed height: the count left, the buttons right -->
    <footer class="media-foot">
      <Hint flush class="media-foot__count">{n ? `${n} picked` : 'None picked'}</Hint>
      <Button onclick={close}>Cancel</Button>
      <Button variant="primary" icon="plus" disabled={!n} onclick={addPicked}>
        {n ? `Add ${plural(n, 'image')}` : 'Add images'}
      </Button>
    </footer>
  {/if}
</dialog>

<style lang="scss">
  @use '../styles/mixins' as *;

  // like the Pages and Sources windows: ExplorerSplit (below 640px of its own width one pane at
  // a time, the selected image sliding in over the images); under it the multi-pick footer
  dialog.media-modal {
    width: min(1040px, 92vw);
    height: min(720px, calc(100vh - 64px));
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto; // the last: the multi-pick footer
    padding: 0;
    overflow: hidden;

    &:not([open]) {
      display: none;
    }

    // files dragged over the window
    &.is-drop {
      box-shadow: inset 0 0 0 2px var(--c-accent);
    }
  }

  .media-list {
    overflow: auto;
    scrollbar-gutter: stable; // the R2 set-up note, short, must not move Upload
    padding: var(--space-4) var(--space-4) var(--space-5);
  }

  .media-list__head {
    justify-content: space-between;
    padding: 0 0 var(--space-3);
  }

  // the R2 tab without the R2 keys (setUpR2)
  .media-setup {
    @include stack(var(--space-3));
    align-items: flex-start;
    margin: var(--space-2) 0;
    padding: var(--space-6) var(--space-5);
    border-radius: var(--radius-md);
    font-size: var(--fs-sm);
    color: var(--c-text-muted);
    background: color-mix(in srgb, var(--c-text) 4%, transparent);

    code {
      padding: 0 var(--space-1);
      border-radius: var(--radius-sm);
      color: var(--c-text);
      background: color-mix(in srgb, var(--c-text) 7%, transparent);
    }
  }

  .media-setup__icon {
    font-size: var(--fs-lg);
  }

  .media-setup__title {
    font-size: var(--fs-base);
    font-weight: 500;
    color: var(--c-text);
  }

  .media-setup__keys {
    line-height: var(--space-5);
  }

  .media-setup__link {
    color: var(--c-link);
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .media-grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: var(--space-2);
  }

  .mtile {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    overflow: hidden;
    cursor: pointer;
    background: var(--c-control);
    box-shadow: inset 0 0 0 1px var(--c-line);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: filter var(--dur-fast);
    }

    &:hover img {
      filter: brightness(1.15);
    }

    &.is-selected,
    &:focus-visible {
      outline: none;
      box-shadow:
        0 0 0 2px var(--c-accent),
        0 0 0 4px color-mix(in srgb, var(--c-accent) 24%, transparent);
    }

    // the field's image now (top left: its name is at the foot)
    &.is-current::after {
      content: 'in use here';
      position: absolute;
      left: 4px;
      top: 4px;
      padding: 0 var(--space-2);
      border-radius: var(--radius-pill);
      font-size: var(--fs-xs);
      line-height: 16px;
      color: var(--c-on-light);
      background: var(--c-text);
    }
  }

  .media-alt-missing {
    font-weight: 400;
    color: var(--c-warning);
  }

  // the file name: one line over the image's foot, cut with an ellipsis
  .mtile__name {
    position: absolute;
    inset: auto 0 0;
    padding: var(--space-4) var(--space-2) var(--space-1);
    overflow: hidden;
    font-size: var(--fs-xs);
    line-height: 16px;
    text-align: start;
    white-space: nowrap;
    color: var(--c-text);
    background: linear-gradient(transparent, rgb(0 0 0 / 0.7));
    pointer-events: none;
    // too narrow for both: the folders in front shorten with “…”, the file name stays whole
    display: flex;

    .mtile__dir {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  // the pick order (multi-pick): a solid accent badge, top left
  .mtile__num {
    position: absolute;
    left: 4px;
    top: 4px;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border-radius: var(--radius-pill);
    font-size: var(--fs-sm);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--c-on-accent);
    background: var(--c-accent);
  }

  // the multi-pick footer: a fixed height, the count left, the buttons right
  .media-foot {
    @include row(var(--space-3));
    justify-content: flex-end;
    height: 56px;
    padding: 0 var(--space-4);
    border-top: 1px solid var(--c-line);
  }

  :global(.media-foot__count) {
    margin-right: auto;
  }

  // an upload: the file itself, dimmed, with how far it is
  .mtile--busy {
    cursor: default;

    img {
      filter: brightness(0.4);
    }
  }

  .mtile__state {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-size: var(--fs-sm);
    color: var(--c-text);
  }

  // one column as wide as the pane (minmax(0, 1fr): a long name, key or use never widens it;
  // they cut or wrap), scrolling up and down only; its head (the name and Use this image)
  // stays at the top while it scrolls, so the button is always there
  .media-detail {
    min-width: 0;
    overflow: hidden auto;
    padding: 0 var(--space-5) var(--space-5);
    @include stack(var(--space-3));
    grid-template-columns: minmax(0, 1fr);
    align-content: start;

    > :global(*) {
      min-width: 0;
    }
  }

  .media-detail__head {
    @include row(var(--space-3));
    position: sticky;
    top: 0;
    z-index: 1;
    min-height: var(--size-control);
    padding-top: var(--space-4);
    padding-bottom: var(--space-2);
    background: var(--c-card); // the window's (.modal__box)

    :global(.btn) {
      flex: none;
    }
  }

  .media-detail__title {
    flex: 1;
    min-width: 0;
    margin: 0;
    @include ellipsis;
    font-size: var(--fs-base);
    font-weight: 500;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--c-text);
  }

  .media-preview {
    width: 100%;
    max-height: 320px;
    object-fit: contain;
    border-radius: var(--radius-md);
    background: var(--c-surface);
  }

  .confirm {
    flex-wrap: wrap;
  }

  .media-credit {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }
</style>
