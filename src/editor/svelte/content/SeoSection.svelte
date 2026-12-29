<script>
  import PageSlug from './PageSlug.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { imageSrcset, imageUrl, media } from '../state/media.svelte.js';
  import { DESCRIPTION_MAX, TITLE_MAX, seoOf } from '../../../render/seo.js';
  import { contentFromFiles, pidOfFile } from '../../../render/content/files.js';
  import Hint from '../controls/Hint.svelte';

  let { live, file: fileProp, actions: actionsProp, part: partProp = 'all', f, context = {} } = $props();
  const file = $derived(fileProp || f?.file || context.file || '');
  const actions = $derived(actionsProp || context.actions);
  const part = $derived(f?.info === 'seo-previews' ? 'previews' : partProp);

  const uid = $props.id();

  const seo = $derived.by(() => {
    const pid = pidOfFile(file);
    const route = (pid && live.routes.find((r) => r.pid === pid)) || live.routeOf(ui.path);
    if (!route) return null;
    const content = contentFromFiles(live.files);
    const ctx = { ...content, media: media.manifest, images: media.images };
    return { ...seoOf(ctx, route), src: route.image || content.site?.socialImage || '' };
  });
  const host = $derived(seo ? seo.url.replace(/^\w+:\/\//, '').replace(/\/$/, '') : '');
</script>

{#if part === 'all'}
  <PageSlug {live} {file} {actions} />
{/if}

  {#if seo && part !== 'hint'}
    <h4 class="seo-section__head" id="{uid}-serp">Search result</h4>
    <div class="seo-section__serp" aria-labelledby="{uid}-serp">
      <span class="seo-section__url">{host.replaceAll('/', ' › ')}</span>
      <span class="seo-section__title">{seo.title}</span>
      <span class="seo-section__desc">{seo.description || 'No description'}</span>
    </div>
    <Hint flush>
      Title <span class={[seo.title.length > TITLE_MAX && 'seo-section__over']}
        >{seo.title.length} / {TITLE_MAX}</span
      >
      · Description
      <span class={[seo.description.length > DESCRIPTION_MAX && 'seo-section__over']}
        >{seo.description.length} / {DESCRIPTION_MAX}</span
      >
      {#if seo.noindex}· <span class="seo-section__over">noindex: not in search</span>{/if}
    </Hint>
    <h4 class="seo-section__head" id="{uid}-card">Social card</h4>
    <div class="seo-section__card" aria-labelledby="{uid}-card">
      {#if seo.src}
        <img
          class="seo-section__img"
          src={imageUrl(seo.src)}
          srcset={imageSrcset(seo.src) || undefined}
          sizes="368px"
          alt=""
        />
      {/if}
      <span class="seo-section__domain">{host.split('/')[0]}</span>
      <span class="seo-section__title">{seo.title}</span>
      <span class="seo-section__desc">{seo.description}</span>
    </div>
  {/if}

  {#if part !== 'previews'}
    <Hint flush>Noindex: search engines skip it and it leaves sitemap.xml.</Hint>
  {/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .seo-section__head {
    margin: 0;
    color: var(--c-text-quiet);
    @include heading-caps;
  }

  .seo-section__serp,
  .seo-section__card {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    @include surface(var(--c-surface-2), $quiet: 45%);
    background: var(--c-surface-2);
  }

  .seo-section__url,
  .seo-section__domain {
    @include muted;
  }

  .seo-section__title {
    @include ellipsis;
    color: var(--c-link);
    font-size: var(--fs-md);
  }

  .seo-section__desc {
    display: -webkit-box;
    overflow: hidden;
    color: var(--c-text);
    font-size: var(--fs-base);
    line-height: 1.5;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .seo-section__card {
    padding: 0 0 var(--space-3);
    overflow: hidden;

    > :not(img) {
      padding: 0 var(--space-3);
    }
  }

  .seo-section__img {
    width: 100%;
    aspect-ratio: 1.91;
    object-fit: cover;
  }

  .seo-section__over {
    color: var(--c-notice);
  }
</style>
