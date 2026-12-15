<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import AmountSheet from './AmountSheet.svelte'
  import FoodForm from './FoodForm.svelte'
  import RecipeForm from './RecipeForm.svelte'
  import BarcodeScanner from './BarcodeScanner.svelte'
  import LabelScan from './LabelScan.svelte'
  import { STATE_LABEL, type Food, type RecipeIngredient } from '../lib/calc'
  import { fmt } from '../lib/nutrients'
  import { search } from '../lib/search'
  import { foods, openSheet, recents } from '../lib/store.svelte'

  let { date, onPick }: { date?: string; onPick?: (ing: RecipeIngredient) => void } = $props()

  let query = $state('')
  let input: HTMLInputElement | undefined = $state()

  $effect(() => {
    input?.focus()
  })

  const results = $derived(query.trim() ? search(foods.index, query, { boost: recents.boost }) : [])
  const recentFoods = $derived(recents.list.map((id) => foods.byId.get(id)).filter((f): f is Food => !!f))
  const myFoods = $derived(foods.all.filter((f) => f.src === 'custom' || f.src === 'recipe'))

  function pick(food: Food) {
    openSheet(AmountSheet, { food, date, onPick, closeCount: 2 })
  }

  const SRC: Record<Food['src'], string> = { usda: 'USDA', off: 'Paketli', dish: 'Yemek', custom: 'Benim', recipe: 'Tarif' }
</script>

{#snippet foodRow(f: Food)}
  <button class="row" onclick={() => pick(f)}>
    <div class="grow">
      <div class="ellipsis">{f.n}</div>
      <div class="sub ellipsis">
        {#if f.b}{`${f.b} · `}{/if}<span class="pill">{SRC[f.src]}</span>
        {#if f.s !== 'ready'}{STATE_LABEL[f.s]} ·{/if} 100 {f.u}: {fmt(f.v.energy)} kcal
        {#if f.pk}{` · paket ${fmt(f.pk)} ${f.u}`}{/if}
      </div>
    </div>
  </button>
{/snippet}

<Sheet title={onPick ? 'Malzeme seç' : 'Yiyecek ekle'}>
  <input
    type="search" bind:this={input} bind:value={query}
    placeholder="Ara: ör. yoğurt, tavuk göğsü, ülker" autocomplete="off" enterkeyhint="search"
  />
  {#if !onPick}
    <div class="tools">
      <button class="btn plain" onclick={() => openSheet(BarcodeScanner, { date })}>Barkod</button>
      <button class="btn plain" onclick={() => openSheet(LabelScan, { date })}>Etiket</button>
      <button class="btn plain" onclick={() => openSheet(FoodForm, { date, closeCount: 2 })}>Yeni besin</button>
      <button class="btn plain" onclick={() => openSheet(RecipeForm, {})}>Tarif</button>
    </div>
  {/if}

  {#if foods.error}<div class="note warn">{foods.error}</div>{/if}

  {#if query.trim()}
    {#if results.length}
      <div class="list">{#each results as f (f.id)}{@render foodRow(f)}{/each}</div>
    {:else}
      <div class="note">
        "{query}" için sonuç yok.
        {#if !onPick}<button class="link" onclick={() => openSheet(FoodForm, { date, closeCount: 2 })}>Yeni besin olarak ekle</button>{/if}
      </div>
    {/if}
  {:else}
    {#if recentFoods.length}
      <h2>Son kullanılanlar</h2>
      <div class="list">{#each recentFoods as f (f.id)}{@render foodRow(f)}{/each}</div>
    {/if}
    {#if myFoods.length}
      <h2>Besinlerim ve tariflerim</h2>
      <div class="list">{#each myFoods as f (f.id)}{@render foodRow(f)}{/each}</div>
    {/if}
    {#if !recentFoods.length && !myFoods.length}
      <p class="small muted">{foods.all.length.toLocaleString('tr-TR')} besin içinde Türkçe arayabilirsin; ç/c, ş/s farkı önemli değil.</p>
    {/if}
  {/if}
</Sheet>

<style>
  .tools {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    margin: 10px 0 4px;
  }
  .tools .btn {
    padding: 10px 4px;
    font-size: 14px;
    min-height: 42px;
  }
  .pill {
    margin-right: 2px;
  }
</style>
