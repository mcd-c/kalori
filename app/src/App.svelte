<script lang="ts">
  import Today from './screens/Today.svelte'
  import Stats from './screens/Stats.svelte'
  import Weight from './screens/Weight.svelte'
  import Settings from './screens/Settings.svelte'
  import ProfileForm from './screens/ProfileForm.svelte'
  import { foods, nav, openSheet, recents, settings } from './lib/store.svelte'

  type Tab = 'today' | 'stats' | 'weight' | 'settings'
  let tab = $state<Tab>('today')

  $effect(() => {
    ;(async () => {
      await Promise.all([foods.load(), settings.load()])
      await recents.refresh()
      if (!settings.profile) openSheet(ProfileForm, {})
      // Ask the browser not to evict the diary when storage runs low.
      void navigator.storage?.persist?.()
    })()
  })

  const TABS: { id: Tab; label: string; icon: string }[] = [
    { id: 'today', label: 'Bugün', icon: 'M4 11h16M4 6h16M4 16h10' },
    { id: 'stats', label: 'İstatistik', icon: 'M5 20V10M12 20V4M19 20v-7' },
    { id: 'weight', label: 'Kilo', icon: 'M4 18c3-6 6-9 8-9s5 3 8 9M8 6h8' },
    { id: 'settings', label: 'Ayarlar', icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3 12h2m14 0h2M12 3v2m0 14v2' },
  ]
</script>

<main>
  {#if tab === 'today'}
    <Today ongoto={(t) => (tab = t)} />
  {:else if tab === 'stats'}
    <Stats />
  {:else if tab === 'weight'}
    <Weight />
  {:else}
    <Settings />
  {/if}
</main>

<nav class="tabs" aria-label="Sekmeler">
  {#each TABS as t (t.id)}
    <button class:on={tab === t.id} onclick={() => (tab = t.id)} aria-current={tab === t.id ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d={t.icon} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <span>{t.label}</span>
    </button>
  {/each}
</nav>

{#each nav.sheets as s (s.id)}
  <s.component {...s.props} />
{/each}

<style>
  .tabs {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    justify-content: space-around;
    background: color-mix(in srgb, var(--card) 88%, transparent);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border-top: 0.5px solid var(--sep);
    padding: 4px 0 calc(4px + env(safe-area-inset-bottom));
    z-index: 10;
  }
  .tabs button {
    border: 0;
    background: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    font-size: 11px;
    color: var(--muted);
    padding: 4px 12px;
    min-width: 64px;
    min-height: 48px;
  }
  .tabs button.on {
    color: var(--accent);
  }
</style>
