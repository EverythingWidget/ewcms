<!--
  The Custom code editor: the only place that talks to prism-code-editor. HTML with
  embedded <script>, caret and wrap already handled. Colours are existing editor tokens
  (no new hex). Used inside SettingsPopup by CustomCodeSlots.svelte.
-->
<script>
  import { onMount } from 'svelte';
  import { createEditor } from 'prism-code-editor';
  import 'prism-code-editor/layout.css';
  import 'prism-code-editor/prism/languages/markup';
  import 'prism-code-editor/languages/html';

  let { value = '', onvalue, label = 'Custom code' } = $props();

  let root = $state();
  let editor;

  onMount(() => {
    let opened = false;
    const initial = value ?? '';
    editor = createEditor(root, {
      language: 'html',
      value: initial,
      lineNumbers: false,
      wordWrap: true,
      onUpdate(v) {
        // prism may call onUpdate as it opens; don't write the same text back
        if (!opened) {
          opened = true;
          if (v === initial) return;
        }
        onvalue?.(v);
      },
    });
    editor.textarea.setAttribute('aria-label', label);
    return () => {
      editor?.remove();
      editor = null;
    };
  });

  $effect(() => {
    const v = value ?? '';
    if (editor && v !== editor.value) editor.setOptions({ value: v });
  });
</script>

<div class="code" bind:this={root}></div>

<style lang="scss">
  .code {
    display: grid;
    min-height: 260px;
    border-radius: var(--radius-md);
    overflow: auto;
    background: var(--c-control-hover);
    color: var(--c-text);
    font-family: var(--f-mono);
    font-size: var(--fs-base);
    line-height: 18px;
    --pce-bg: var(--c-control-hover);
    --pce-cursor: var(--c-accent);
    --pce-selection: var(--c-lirow-sel);
  }

  .code :global(.prism-code-editor) {
    font-family: var(--f-mono);
    font-size: var(--fs-base);
    min-height: 260px;
  }

  .code :global(.token.comment),
  .code :global(.token.prolog),
  .code :global(.token.doctype) {
    color: var(--c-text-muted);
  }

  .code :global(.token.tag) {
    color: var(--c-link);
  }

  .code :global(.token.attr-name) {
    color: var(--c-widget-accent);
  }

  .code :global(.token.attr-value),
  .code :global(.token.string) {
    color: var(--c-warning);
  }

  .code :global(.token.keyword) {
    color: var(--c-accent);
  }

  .code :global(.token.function) {
    color: var(--c-success);
  }

  .code :global(.token.punctuation),
  .code :global(.token.operator) {
    color: var(--c-text-soft);
  }
</style>
