<script lang="ts">
  import type { Snippet } from 'svelte'
  import { closeSheet } from '../lib/store.svelte'

  let { title, children, action, onclose }: {
    title: string
    children: Snippet
    action?: Snippet
    onclose?: () => void
  } = $props()

  function close() {
    if (onclose) onclose()
    else closeSheet()
  }
</script>

<div class="sheet" role="dialog" aria-label={title}>
  <header>
    <button class="link" onclick={close} aria-label="Kapat">Kapat</button>
    <div class="title ellipsis">{title}</div>
    <div class="action">{@render action?.()}</div>
  </header>
  <div class="body">
    {@render children()}
  </div>
</div>

<style>
  .sheet {
    position: fixed;
    inset: 0;
    background: var(--bg);
    z-index: 20;
    display: flex;
    flex-direction: column;
    padding-top: env(safe-area-inset-top);
    animation: up 0.22s ease-out;
  }
  @keyframes up {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding: 6px 8px;
    min-height: 48px;
    border-bottom: 0.5px solid var(--sep);
    background: var(--bg);
  }
  header .link {
    justify-self: start;
  }
  .title {
    font-weight: 600;
    max-width: 60vw;
  }
  .action {
    justify-self: end;
  }
  .body {
    flex: 1;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding: 12px 16px calc(24px + env(safe-area-inset-bottom));
  }
</style>
