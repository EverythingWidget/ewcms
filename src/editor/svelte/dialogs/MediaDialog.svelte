<script>
  import { plural } from '../../lib/format.js';
  import Button from '../controls/Button.svelte';
  import ConfirmRow from '../controls/ConfirmRow.svelte';
  import BusyIndicator from '../shell/BusyIndicator.svelte';
  import Field from '../fields/Field.svelte';
  import Form from '../fields/Form.svelte';
  import { tick } from 'svelte';
  import ExplorerHead from './ExplorerHead.svelte';
  import Dialog from './Dialog.svelte';
  import ExplorerSplit from './ExplorerSplit.svelte';
  import { explorerWindowWidth, isExplorerNarrow } from './explorer-split.js';
  import ListItem from '../controls/ListItem.svelte';
  import Tabs from '../controls/Tabs.svelte';
  import { ui, selectText } from '../state/ui.svelte.js';
  import { closeDialog, openDialog, openSiteSettings } from './dialogs.svelte.js';
  import {
    media,
    fallback,
    imageUrl,
    isR2,
    imageInfo,
    imageLine,
    sizeLater,
    thumbUrl,
    fileLine,
  } from '../state/media.svelte.js';
  import { editorWhere, imageKeys, imageName, imageNameParts } from '../../lib/editor-name.js';
  import { splitEdit } from '../../../render/helpers.js';
  import { imageUses } from '../../lib/image-uses.js';
  import { fileUses } from '../../lib/file-uses.js';
  import { fileIcon } from '../../../render/files.js';
  import { appendImages } from '../fields/image-list.js';
  import { parse } from '../../lib/pointer.js';
  import { filesOp, listDownloads, mediaOp, sizes, upload, uploadDownload } from '../../lib/source.js';
  import { toast } from '../state/toasts.svelte.js';
  import {
    FOOTER,
    HEADER,
    SITE,
    pageIdOf,
    pidOfFile,
    slugOfPage,
    sourceIdOf,
  } from '../../../render/content/files.js';
  import { pathOfId } from '../../../render/content/routes.js';
  import Hint from '../controls/Hint.svelte';
  import { itemsFromImages } from '../sources/source-items.js';

  const imageLabel = (k) => imageName(k, imageKeys(media));
  const imageParts = (k) => imageNameParts(k, imageKeys(media));

  let { live, bridge, actions } = $props();

  const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/tiff';
  const FILTERS = [
    ['all', 'All'],
    ['r2', 'R2'],
    ['local', 'Local'],
  ];
  const TABS = [
    ['images', 'Images'],
    ['files', 'Files'],
  ];
  const HINTS = {
    all: 'Every image the site can use. Pick one to see where it is used and to edit its alt text. Drop images on this window to upload them.',
    local:
      'Local images are saved with your site and resized to WebP (480, 960, 1600 px) with their size and color. Pick one to see where it is used and to edit its alt text.',
    r2: 'Images uploaded to Cloudflare R2 show here once it is set up. Local images are under Local.',
  };
  const FILE_HINTS = {
    all: 'Every downloadable file the site can use. Pick one to see where it is used. Drop files on this window to upload them.',
    local: 'Local files are saved with your site. Pick one to see where it is used.',
    r2: 'Files uploaded to Cloudflare R2 show here once it is set up. Local files are under Local.',
  };
  const R2_HELP = 'https://github.com/EverythingWidget/ewcms#images-on-cloudflare-r2';
  let dialog = $state();
  let confirming = $state(false);
  let busy = $state(false);
  let dropping = $state(false);
  let alt = $state('');
  let credit = $state({ name: '', source: '' });
  let busyUploads = $state([]);

  const filesTab = $derived(ui.media.tab === 'files');
  const key = $derived(ui.media.key);
  const keys = $derived(
    [
      ...Object.keys(media.images).filter(isR2),
      ...[...new Set([...Object.keys(media.manifest), ...Object.keys(media.busy)])].sort(),
    ].filter((k) =>
      ui.media.filter === 'r2' ? isR2(k) : ui.media.filter === 'local' ? !isR2(k) : true,
    ),
  );
  const setUpR2 = $derived(!media.r2 && ui.media.filter === 'r2');
  const fileKeys = $derived(
    Object.keys(media.downloads)
      .sort()
      .filter((k) =>
        ui.media.filter === 'r2'
          ? media.downloads[k]?.source === 'r2'
          : ui.media.filter === 'local'
            ? media.downloads[k]?.source === 'local'
            : true,
      ),
  );
  const known = $derived(
    filesTab
      ? !!key && !!media.downloads[key]
      : !!key && (isR2(key) || !!media.manifest[key] || !!media.busy[key]),
  );
  const imageBusy = $derived(!!key && media.busy[key] !== undefined);
  const uses = $derived.by(() => {
    if (!known) return [];
    return filesTab ? fileUses(live.files, key) : imageUses(live.files, key);
  });
  const pick = $derived(ui.media.pick ? splitEdit(ui.media.pick) : null);
  const current = $derived(pick ? live.get(pick.file, pick.ptr) : undefined);
  const currentFile = $derived(
    current && typeof current === 'object' ? current.file : typeof current === 'string' ? current : '',
  );
  const multi = $derived(ui.media.multi?.list ? ui.media.multi : null);
  let picked = $state([]);
  const n = $derived(picked.length);

  function toggle(k) {
    picked = picked.includes(k) ? picked.filter((p) => p !== k) : [...picked, k];
    select(picked.includes(k) ? k : (picked.at(-1) ?? ''));
  }

  function addPicked() {
    const { file, ptr } = splitEdit(multi.list);
    const list = multi.items
      ? itemsFromImages(live.get(file, ptr) || [], live.schema(file), picked)
      : appendImages(live.get(file, ptr), picked, multi);
    live.store.set(file, ptr, list, { source: 'panel', structure: true });
    close();
  }

  function select(next) {
    ui.media.key = next;
    confirming = false;
    alt = media.images[next]?.alt || '';
    credit = { name: '', source: '', ...media.images[next]?.credit };
  }

  async function onopen() {
    picked = [];
    if (ui.media.tab === 'files') {
      try {
        await listDownloads();
      } catch {
        /* the catalog from /content is enough to pick */
      }
    }
    select(ui.media.key);
    await tick();
    const tile =
      dialog.querySelector('.media-dialog__tile.is-selected') ||
      dialog.querySelector('.media-dialog__file.is-selected') ||
      dialog.querySelector('.media-dialog__tile') ||
      dialog.querySelector('.media-dialog__file');
    tile?.focus({ preventScroll: true });
    tile?.scrollIntoView({ block: 'nearest' });
  }

  const ready = () => live.loaded;

  const close = () => closeDialog('media');

  let narrow = $state(isExplorerNarrow(explorerWindowWidth(1040)));
  let detailOpen = $state(false);

  async function openDetail() {
    detailOpen = true;
    await tick();
    dialog
      ?.querySelector(
        `.explorer-split__detail [aria-label="${filesTab ? 'Back to downloads' : 'Back to images'}"]`,
      )
      ?.focus();
  }

  function closeDetail() {
    if (!detailOpen) return;
    detailOpen = false;
    tick().then(() =>
      dialog
        ?.querySelector(
          '.media-dialog__list .media-dialog__tile.is-selected, .media-dialog__list .media-dialog__file.is-selected, .media-dialog__list .media-dialog__tile, .media-dialog__list .media-dialog__file',
        )
        ?.focus(),
    );
  }

  let lastNarrow;
  $effect(() => {
    const now = narrow;
    if (lastNarrow === false && now && key && !multi) detailOpen = true;
    lastNarrow = now;
  });

  function pickFiles() {
    const input = document.createElement('input');
    input.type = 'file';
    if (!filesTab) input.accept = ACCEPT;
    input.multiple = true;
    input.onchange = () => add([...input.files]);
    input.click();
  }

  let nextId = 0;
  function add(files) {
    if (filesTab) return addDownloads(files);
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
    busyUploads = [...jobs, ...busyUploads];
    batch.total += jobs.length;
    run();
  }

  let batch = $state({ total: 0, done: 0, failed: 0, existing: 0 });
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
      const job = busyUploads.find((j) => j.progress === null);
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
      (busyUploads = busyUploads.map((j) => (j.id === job.id ? { ...j, progress: p } : j)));
    set(0);
    try {
      const res = await upload(job.file, set);
      if (res.local) {
        media.manifest = res.media;
        if (res.existing) URL.revokeObjectURL(job.url);
        else
          sizeLater(res.key, job.url, sizes).catch((err) =>
            toast(`${job.name}: ${err.message}`, { kind: 'error', timeout: 0 }),
          );
        if (ui.media.filter === 'r2') ui.media.filter = 'local';
      } else {
        media.images[res.key] = { ...res.image, ...media.images[res.key] };
        media.blobs[res.key] = job.url;
        if (ui.media.filter === 'local') ui.media.filter = 'all';
      }
      select(res.key);
      if (pick && !multi && batch.total < 2) return use();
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
      busyUploads = busyUploads.filter((j) => j.id !== job.id);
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

  const NO_BRIDGE = { focusEdit() {} };
  const imageForm = $derived({
    id: ['media', key].join('/'),
    title: 'Media image',
    save:
      'images.json#/images/' +
      String(key || '')
        .replace(/~/g, '~0')
        .replace(/\//g, '~1'),
    surface: 'inline',
    fields: [
      { slot: 'lead' },
      {
        pointer: '/alt',
        key: 'alt',
        label: 'Alt text (what the image shows, for screen readers)',
        type: 'multiline',
        placeholder: 'A woman in a white shirt on a balcony',
      },
      {
        pointer: '/credit/name',
        key: 'credit.name',
        label: 'Credit (photographer)',
        type: 'text',
        placeholder: '(empty: none)',
        half: true,
      },
      {
        pointer: '/credit/source',
        key: 'credit.source',
        label: 'Credit link',
        type: 'text',
        placeholder: 'https://…',
        half: true,
      },
    ],
  });
  const draftOf = (ptr) =>
    ptr.endsWith('/alt')
      ? 'alt'
      : ptr.endsWith('/credit/name')
        ? 'name'
        : ptr.endsWith('/credit/source')
          ? 'source'
          : '';
  const imageLive = {
    get: (file, ptr) => {
      const at = draftOf(ptr);
      return at === 'alt' ? alt : at ? credit[at] : undefined;
    },
    changed: () => false,
    store: {
      set(file, ptr, value) {
        const at = draftOf(ptr);
        const text = value == null ? '' : String(value);
        if (at === 'alt') alt = text;
        else if (at) credit = { ...credit, [at]: text };
      },
    },
  };

  async function saveAlt() {
    const text = String(alt ?? '')
      .replace(/\s+/g, ' ')
      .trim();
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
    const next = {
      ...was,
      name: String(credit.name ?? '').trim(),
      source: String(credit.source ?? '').trim(),
    };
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

  function askDelete() {
    confirming = true;
  }

  function use() {
    if (filesTab) return useFile();
    if (!media.images[key]?.alt)
      toast('This image has no alt text yet', {
        note: 'Add it in Media (Alt text): what the image shows, for screen readers',
      });
    live.store.set(pick.file, pick.ptr, key, { source: 'panel', structure: true });
    close();
  }

  function useFile() {
    const prev = live.get(pick.file, pick.ptr);
    const next = { file: key };
    if (prev && typeof prev === 'object' && typeof prev.newTab === 'boolean') next.newTab = prev.newTab;
    live.store.set(pick.file, pick.ptr, next, { source: 'panel', structure: true });
    close();
  }

  async function addDownloads(files) {
    for (const file of files) {
      try {
        const res = await uploadDownload(file);
        if (ui.media.filter === 'r2' && res.local) ui.media.filter = 'local';
        if (ui.media.filter === 'local' && !res.local) ui.media.filter = 'all';
        select(res.name);
        toast(res.existing ? `${file.name} is already there` : `Uploaded ${file.name}`, {
          kind: 'ok',
          note: res.name !== file.name ? res.name : '',
        });
        if (pick && !multi) return useFile();
      } catch (err) {
        toast(`${file.name}: ${err.message}`, { kind: 'error', timeout: 0 });
      }
    }
  }

  async function removeFile() {
    busy = true;
    try {
      await filesOp({ op: 'delete', name: key });
      toast(`Deleted ${key}`, { kind: 'ok' });
      select('');
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    } finally {
      busy = false;
    }
  }

  function setTab(tab) {
    ui.media.tab = tab;
    confirming = false;
    select('');
    if (tab === 'files') listDownloads().catch(() => {});
  }

  const where = (u) => editorWhere(u.file, u.ptr, live.files);

  function go(u) {
    closeDialog(ui.dialogs[0]);
    const parts = parse(u.ptr);
    if (sourceIdOf(u.file))
      return openDialog('sources', {
        file: u.file,
        index: Number(parts[1]) || 0,
        property: parts.slice(2).join('.'),
        edit: null,
      });
    if (u.file === SITE) return openSiteSettings(parts[0] === 'socialImage' ? 'seo' : '');
    if (u.file === HEADER) return actions.setPanel('header');
    if (u.file === FOOTER) return actions.setPanel('footer');
    actions.setPanel('pages');
    const id = pageIdOf(u.file, live.files);
    if (id === null) return;
    const path = pathOfId(slugOfPage(live.files, pidOfFile(u.file)) ?? id);
    const edit = `${u.file}#${u.ptr}`;
    const pickField = () => {
      const el = bridge.doc?.querySelector(`[data-edit="${CSS.escape(edit)}"]`);
      if (!el) return toast(`${where(u)} is not shown on ${path}`, { kind: 'error' });
      bridge.focusEdit(edit);
      selectText(edit);
    };
    if (bridge.path() === path) return pickField();
    const page = ui.pages.find((p) => p.kind === 'page' && p.pid === pidOfFile(u.file)) || {
      kind: 'page',
      path,
      title: id,
    };
    actions.pickTarget(page)?.then((shown) => shown && pickField());
  }
</script>

{#snippet mediaHead(back = '')}
  <ExplorerHead
    title="Media"
    icon="fa-images"
    sep="/"
    crumbs={key ? [{ label: filesTab ? key : imageLabel(key) }] : []}
    {back}
    onback={closeDetail}
    onclose={close}
  />
{/snippet}

{#snippet pickedCount()}
  <Hint flush>{n ? `${n} picked` : 'Nothing picked'}</Hint>
{/snippet}

{#snippet foot()}
  <Button onclick={close}>Cancel</Button>
  <Button variant="primary" icon="plus" disabled={!n} onclick={addPicked}>
    {multi.items
      ? n
        ? `Add ${plural(n, 'item')}`
        : 'Add items'
      : n
        ? `Add ${plural(n, 'image')}`
        : 'Add images'}
  </Button>
{/snippet}

<Dialog
  name="media"
  size="l"
  label="Media"
  flush
  class={['media-dialog', dropping && 'is-drop']}
  bind:dialog
  {onopen}
  {ready}
  note={multi ? pickedCount : undefined}
  actions={multi ? foot : undefined}
  {...drop}
>
  <ExplorerSplit columns="minmax(320px, 1fr) minmax(320px, 400px)" bind:narrow open={detailOpen}>
    {#snippet head()}{@render mediaHead()}{/snippet}
    {#snippet listHead()}{@render mediaHead()}{/snippet}
    {#snippet detailHead()}{@render mediaHead(filesTab ? 'Back to downloads' : 'Back to images')}{/snippet}
    {#snippet listPane()}
      <nav class="media-dialog__list" aria-label={filesTab ? 'Files' : 'Images'}>
        <div class="row media-dialog__list-head">
          <Tabs
            class="media-kind"
            label="Media"
            tabs={TABS}
            value={ui.media.tab || 'images'}
            onpick={setTab}
          />
        </div>
        <div class="row media-dialog__list-head">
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
              ? filesTab
                ? 'Upload files to R2 (or drop them here)'
                : 'Upload images to R2 (or drop them here)'
              : filesTab
                ? 'Upload files (or drop them here)'
                : 'Upload images (or drop them here)'}
            onclick={pickFiles}
          >
            Upload
          </Button>
        </div>
        {#if setUpR2}
          <div class="media-dialog__setup">
            <i class="fa-solid fa-cloud media-dialog__setup-icon" aria-hidden="true"></i>
            <b class="media-dialog__setup-title">R2 isn’t set up yet</b>
            <span>
              {filesTab ? 'Files' : 'Images'} on Cloudflare R2 load from your own image domain. Add these keys to
              <code>.env.local</code> in your site, then restart <code>bun run dev</code>:
            </span>
            <span class="media-dialog__setup-keys">
              <code>R2_ACCOUNT_ID</code> <code>R2_ACCESS_KEY_ID</code>
              <code>R2_SECRET_ACCESS_KEY</code> <code>R2_BUCKET</code>
            </span>
            <span>Until then, Upload saves the {filesTab ? 'files' : 'images'} locally (Local).</span>
            <a class="media-dialog__setup-link" href={R2_HELP} target="_blank" rel="noopener">
              How to set up R2 ›
            </a>
          </div>
        {/if}
        {#if filesTab}
          <ul class="media-dialog__files">
            {#each fileKeys as name (name)}
              <li>
                <button
                  type="button"
                  class={[
                    'media-dialog__file',
                    name === key && 'is-selected',
                    name === currentFile && 'is-current',
                  ]}
                  title="{name} · {fileLine(name)}"
                  aria-label={name}
                  aria-current={name === key}
                  onclick={() => {
                    select(name);
                    if (pick) return useFile();
                    if (narrow) openDetail();
                  }}
                >
                  <i class="fa-solid fa-{fileIcon(name)}" aria-hidden="true"></i>
                  <span class="media-dialog__file-name">{name}</span>
                  <span class="media-dialog__file-meta">{fileLine(name)}</span>
                </button>
              </li>
            {/each}
          </ul>
          {#if !fileKeys.length && !setUpR2}
            <Hint>No files here yet: upload some, or drop them on this window.</Hint>
          {/if}
        {:else}
        <ul class="media-dialog__grid">
          {#each busyUploads as job (job.id)}
            <li class="media-dialog__tile media-dialog__tile--busy">
              <img src={job.url} alt="" />
              <BusyIndicator overlay size="lg" />
            </li>
          {/each}
          {#each keys as k (k)}
            <li>
              <button
                type="button"
                class={[
                  'media-dialog__tile',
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
                  if (pick) return use();
                  if (narrow) openDetail();
                }}
              >
                <img src={thumbUrl(k)} alt="" loading="lazy" {@attach fallback(k)} />
                {#if media.busy[k] !== undefined}
                  <BusyIndicator overlay size="lg" />
                {/if}
                <span class="media-dialog__tile-name" aria-hidden="true"
                  >{#if imageParts(k).prefix}<span class="media-dialog__tile-dir"
                      >{imageParts(k).prefix}</span
                    >{/if}<span>{imageParts(k).base}</span></span
                >
                {#if multi && picked.includes(k)}
                  <span class="media-dialog__tile-num">{picked.indexOf(k) + 1}</span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
        {#if !keys.length && !busyUploads.length && !setUpR2}
          <Hint>No images here yet: upload some, or drop them on this window.</Hint>
        {/if}
        {/if}
      </nav>
    {/snippet}
    {#snippet detailPane()}
      <section class="media-dialog__detail">
        {#if filesTab && key && known}
          <header class="media-dialog__detail-head">
            <h4 class="media-dialog__detail-title">{key}</h4>
            {#if pick}
              <Button variant="primary" icon="check" disabled={key === currentFile} onclick={useFile}>
                Use this file
              </Button>
            {/if}
          </header>
          <div class="media-dialog__file-preview">
            <i class="fa-solid fa-{fileIcon(key)}" aria-hidden="true"></i>
          </div>
          <Hint flush>{fileLine(key)}</Hint>

          <Field label={uses.length ? `Used in ${plural(uses.length, 'place')}` : 'Not used'}>
            <ul class="list">
              {#each uses as u (`${u.file}#${u.ptr}`)}
                <ListItem
                  as="li"
                  tone="dialog"
                  icon="file-lines"
                  go
                  name={where(u)}
                  onclick={() => go(u)}
                />
              {/each}
            </ul>
          </Field>

          {#if !uses.length}
            {#if confirming}
              <ConfirmRow
                class="media-dialog__confirm"
                message={`Delete ${key}?`}
                disabled={busy}
                oncancel={() => (confirming = false)}
                onconfirm={removeFile}
              />
            {:else}
              <div class="row">
                <Button variant="danger" icon="trash" onclick={askDelete}>Delete</Button>
              </div>
            {/if}
          {/if}
        {:else if key && known}
          {@const info = imageInfo(key)}
          <header class="media-dialog__detail-head">
            <h4 class="media-dialog__detail-title">{imageLabel(key)}</h4>
            {#if pick}
              <Button variant="primary" icon="check" disabled={key === current} onclick={use}>
                Use this image
              </Button>
            {/if}
          </header>
          <img class="media-dialog__preview" src={imageUrl(key)} alt="" {@attach fallback(key)} />
          <Hint flush>{imageLine(key)}</Hint>

          <div class="media-dialog__image-form">
            {#snippet imageLead()}{#if !media.images[key]?.alt}<b class="media-dialog__alt-missing"
                  >No alt text yet: add one</b
                >{/if}{/snippet}
            <Form
              schema={imageForm}
              live={imageLive}
              bridge={NO_BRIDGE}
              at="media"
              halves
              transient={!!(pick || multi)}
              onsave={(f) => (f.key === 'alt' ? saveAlt() : saveCredit())}
              slots={media.images[key]?.alt ? {} : { lead: imageLead }}
            />
          </div>

          <Field label={uses.length ? `Used in ${plural(uses.length, 'place')}` : 'Not used'}>
            <ul class="list">
              {#each uses as u (`${u.file}#${u.ptr}`)}
                <ListItem
                  as="li"
                  tone="dialog"
                  icon="file-lines"
                  go
                  name={where(u)}
                  onclick={() => go(u)}
                />
              {/each}
            </ul>
          </Field>

          {#if !uses.length}
            {#if confirming}
              <ConfirmRow
                class="media-dialog__confirm"
                message={`Delete ${imageLabel(key)}${info.storage === 'R2' ? ' and all its sizes from R2' : ''}?`}
                disabled={busy || imageBusy}
                oncancel={() => (confirming = false)}
                onconfirm={remove}
              />
            {:else}
              <div class="row">
                <Button
                  variant="danger"
                  icon="trash"
                  disabled={imageBusy}
                  title={imageBusy ? 'Busy: still making sizes' : undefined}
                  onclick={askDelete}>Delete</Button
                >
              </div>
            {/if}
          {/if}
        {:else if key}
          <Hint flush>{filesTab ? key : imageLabel(key)} is not available any more.</Hint>
        {:else}
          <Hint flush>
            {filesTab
              ? pick
                ? 'Pick a file on the left, or upload one, then Use this file.'
                : FILE_HINTS[ui.media.filter] || FILE_HINTS.all
              : multi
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
</Dialog>

<style lang="scss">
  @use '../../styles/mixins' as *;

  :global(dialog.media-dialog.is-drop) {
    box-shadow: inset 0 0 0 2px var(--c-accent);
  }

  .media-dialog__list {
    overflow: auto;
    scrollbar-gutter: stable;
    padding: var(--space-4) var(--space-4) var(--space-5);
  }

  .media-dialog__list-head {
    justify-content: space-between;
    padding: 0 0 var(--space-3);
  }

  .media-dialog__files {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--space-1);
  }

  .media-dialog__file {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr);
    grid-template-rows: auto auto;
    column-gap: var(--space-3);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    text-align: start;
    cursor: pointer;
    color: var(--c-text);
    background: transparent;

    i {
      grid-row: 1 / span 2;
      align-self: center;
      color: var(--c-text-quiet);
    }

    &:hover {
      background: var(--c-control-hover);
    }

    &.is-selected,
    &:focus-visible {
      outline: none;
      box-shadow:
        0 0 0 2px var(--c-accent),
        0 0 0 4px color-mix(in srgb, var(--c-accent) 24%, transparent);
    }
  }

  .media-dialog__file-name {
    @include ellipsis;
    font-weight: var(--fw-medium);
  }

  .media-dialog__file-meta {
    @include ellipsis;
    @include muted;
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
  }

  .media-dialog__file-preview {
    display: grid;
    place-items: center;
    min-height: 160px;
    border-radius: var(--radius-md);
    font-size: var(--fs-3xl);
    color: var(--c-text-quiet);
    background: var(--c-surface);
  }

  .media-dialog__setup {
    @include stack(var(--space-3));
    align-items: flex-start;
    margin: var(--space-2) 0;
    padding: var(--space-6) var(--space-5);
    border-radius: var(--radius-md);
    font-size: var(--fs-sm);
    color: var(--c-text-quiet);
    background: color-mix(in srgb, var(--c-text) 4%, transparent);

    code {
      padding: 0 var(--space-1);
      border-radius: var(--radius-sm);
      color: var(--c-text);
      background: color-mix(in srgb, var(--c-text) 7%, transparent);
    }
  }

  .media-dialog__setup-icon {
    font-size: var(--fs-lg);
  }

  .media-dialog__setup-title {
    font-size: var(--fs-base);
    font-weight: var(--fw-medium);
    color: var(--c-text);
  }

  .media-dialog__setup-keys {
    line-height: var(--lh-24);
  }

  .media-dialog__setup-link {
    color: var(--c-link);
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .media-dialog__grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: var(--space-2);
  }

  .media-dialog__tile {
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

    &.is-current::after {
      content: 'in use here';
      position: absolute;
      left: 4px;
      top: 4px;
      padding: 0 var(--space-2);
      border-radius: var(--radius-pill);
      font-size: var(--fs-xs);
      line-height: var(--lh-16);
      color: var(--c-on-light);
      background: var(--c-text);
    }
  }

  .media-dialog__alt-missing {
    font-weight: var(--fw-regular);
    color: var(--c-warning);
  }

  .media-dialog__tile-name {
    position: absolute;
    inset: auto 0 0;
    padding: var(--space-4) var(--space-2) var(--space-1);
    overflow: hidden;
    font-size: var(--fs-xs);
    line-height: var(--lh-16);
    text-align: start;
    white-space: nowrap;
    color: var(--c-text);
    background: linear-gradient(transparent, var(--black-a70));
    pointer-events: none;
    display: flex;

    .media-dialog__tile-dir {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .media-dialog__tile-num {
    position: absolute;
    left: 4px;
    top: 4px;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border-radius: var(--radius-pill);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    font-variant-numeric: tabular-nums;
    color: var(--c-on-accent);
    background: var(--c-accent);
  }

  .media-dialog__tile--busy {
    cursor: default;

    img {
      filter: brightness(0.4);
    }
  }

  .media-dialog__detail {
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

  .media-dialog__detail-head {
    @include row(var(--space-3));
    position: sticky;
    top: 0;
    z-index: 1;
    min-height: var(--size-control);
    padding-top: var(--space-4);
    padding-bottom: var(--space-2);
    background: var(--c-card);

    :global(.button) {
      flex: none;
    }
  }

  .media-dialog__detail-title {
    flex: 1;
    min-width: 0;
    margin: 0;
    @include ellipsis;
    @include heading-caps;
    color: var(--c-text);
  }

  .media-dialog__preview {
    width: 100%;
    max-height: 320px;
    object-fit: contain;
    border-radius: var(--radius-md);
    background: var(--c-surface);
  }

  .media-dialog__detail :global(.media-dialog__confirm) {
    flex-wrap: wrap;
  }
</style>
