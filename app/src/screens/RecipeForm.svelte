<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import AddFood from './AddFood.svelte'
  import { recipeFood, sum, type Food, type RecipeIngredient } from '../lib/calc'
  import { fmt } from '../lib/nutrients'
  import { closeSheet, deleteFood, newId, openSheet, saveFood } from '../lib/store.svelte'

  let { recipe }: { recipe?: Food } = $props()

  // svelte-ignore state_referenced_locally
  let name = $state(recipe?.n ?? '')
  // svelte-ignore state_referenced_locally
  let ingredients = $state<RecipeIngredient[]>(recipe?.ingredients ? [...recipe.ingredients] : [])
  // svelte-ignore state_referenced_locally
  let totalWeight = $state<number | undefined>(recipe?.totalWeight)

  const total = $derived(sum(ingredients.map((i) => i.v)).v)
  const rawSum = $derived(ingredients.reduce((s, i) => s + i.amount, 0))
  const valid = $derived(name.trim() && ingredients.length > 0 && totalWeight && totalWeight > 0)
  const per100 = $derived(totalWeight ? (x: number | undefined) => (x === undefined ? undefined : (x * 100) / totalWeight!) : null)

  function addIngredient() {
    openSheet(AddFood, { onPick: (ing: RecipeIngredient) => ingredients.push(ing) })
  }

  async function save() {
    if (!valid) return
    const f = recipeFood(recipe?.id ?? newId('r'), name.trim(), $state.snapshot(ingredients) as RecipeIngredient[], totalWeight!)
    await saveFood(f)
    closeSheet()
  }

  async function remove() {
    if (!recipe) return
    await deleteFood(recipe.id)
    closeSheet()
  }
</script>

<Sheet title={recipe ? 'Tarifi düzenle' : 'Yeni tarif'}>
  <label class="field"><span>Tarif adı</span><input type="text" bind:value={name} placeholder="ör. Annemin mercimek çorbası" /></label>

  <h2>Malzemeler</h2>
  <div class="list">
    {#each ingredients as ing, i (i)}
      <div class="row">
        <div class="grow">
          <div class="ellipsis">{ing.name}</div>
          <div class="sub">{fmt(ing.amount)} {ing.unit}{ing.weightState === 'raw' ? ' · çiğ' : ing.weightState === 'cooked' ? ' · pişmiş' : ''}</div>
        </div>
        <span class="num small">{fmt(ing.v.energy)} kcal</span>
        <button class="link" aria-label="Malzemeyi çıkar" onclick={() => ingredients.splice(i, 1)}>Çıkar</button>
      </div>
    {/each}
    <button class="row link" onclick={addIngredient}>+ Malzeme ekle</button>
  </div>

  <label class="field">
    <span>Pişmiş yemeğin toplam ağırlığı (g) — tencereyi darasıyla tart, darayı düş</span>
    <input type="number" inputmode="decimal" step="any" min="0" bind:value={totalWeight} placeholder={rawSum ? `malzemeler toplamı ${fmt(rawSum)} g` : ''} />
  </label>

  {#if ingredients.length}
    <div class="card">
      <div class="small muted">Tüm tencere: {fmt(total.energy)} kcal · P {fmt(total.protein)} g · K {fmt(total.carbs)} g · Y {fmt(total.fat)} g</div>
      {#if per100}
        <div class="per100">100 g pişmiş: <b class="num">{fmt(per100(total.energy))} kcal</b></div>
        <div class="small muted">Protein {fmt(per100(total.protein))} g · Karbonhidrat {fmt(per100(total.carbs))} g · Yağ {fmt(per100(total.fat))} g</div>
      {/if}
    </div>
  {/if}
  <p class="small muted">Kaydedince tarif besin listende çıkar; porsiyonu pişmiş gramla kaydedersin.</p>

  <div class="actions">
    <button class="btn block" disabled={!valid} onclick={save}>Tarifi kaydet</button>
    {#if recipe}<button class="btn danger block" onclick={remove}>Tarifi sil</button>{/if}
  </div>
</Sheet>

<style>
  .per100 {
    margin-top: 8px;
    font-size: 17px;
  }
  .actions {
    display: grid;
    gap: 8px;
    margin-top: 12px;
  }
</style>
