<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import NutrientList from '../components/NutrientList.svelte'
  import FoodForm from './FoodForm.svelte'
  import RecipeForm from './RecipeForm.svelte'
  import {
    STATE_LABEL, WEIGHT_LABEL, canUseUnit, eatenOptions, entryValues, prepGroup, weightStates,
    type Food, type RecipeIngredient, type Unit, type WeightState,
  } from '../lib/calc'
  import type { Entry } from '../lib/db'
  import { fmt } from '../lib/nutrients'
  import { addEntry, closeSheet, deleteEntry, foods, openSheet, settings, updateEntry } from '../lib/store.svelte'

  let { food, date, entry, onPick, closeCount = 1 }: {
    food: Food
    date?: string
    /** Editing an existing diary entry. */
    entry?: Entry
    /** Picking an ingredient for a recipe instead of logging. */
    onPick?: (ing: RecipeIngredient) => void
    /** How many sheets to close when done (search + this one). */
    closeCount?: number
  } = $props()

  const group = $derived(prepGroup(food, foods.all))
  const states = $derived(weightStates(food, group))

  // svelte-ignore state_referenced_locally
  let amount = $state<number | undefined>(entry?.amount ?? (food.u === 'ml' ? 200 : 100))
  // svelte-ignore state_referenced_locally
  let unit = $state<Unit>(entry?.unit ?? food.u)
  // svelte-ignore state_referenced_locally
  let weightState = $state<WeightState>(entry?.weightState ?? (food.s === 'ready' ? 'as' : food.s))
  // svelte-ignore state_referenced_locally
  let eatenAsId = $state<string>(entry?.eatenAsId ?? food.id)
  let showAll = $state(false)

  $effect(() => {
    if (!states.includes(weightState)) weightState = states[0]
  })

  const options = $derived(weightState === 'as' ? [food] : eatenOptions(group, weightState))
  const eatenAs = $derived(options.find((o) => o.id === eatenAsId) ?? options[0])
  const values = $derived(eatenAs && amount && amount > 0 ? entryValues(eatenAs, amount, unit, weightState) : null)
  const unitOk = $derived(eatenAs ? canUseUnit(eatenAs, unit) : true)

  function optionLabel(o: Food): string {
    if (weightState === 'raw' && o.s === 'raw') return 'Çiğ yenecek'
    return o.n
  }

  function detail(): string {
    const parts = [`${fmt(amount)} ${unit}`]
    if (weightState === 'raw' && eatenAs.s === 'cooked') parts.push(`çiğ ağırlık → ${eatenAs.n.toLocaleLowerCase('tr-TR')}`)
    else if (weightState === 'cooked' && eatenAs.s === 'raw') parts.push('pişmiş ağırlık')
    else if (weightState !== 'as') parts.push(`${STATE_LABEL[weightState]} ağırlık`)
    return parts.join(' · ')
  }

  async function save() {
    if (!values || !amount) return
    const base = {
      foodId: food.id, eatenAsId: eatenAs.id, name: eatenAs.id === food.id ? food.n : eatenAs.n,
      amount, unit, weightState, detail: detail(), v: values,
    }
    if (onPick) {
      onPick({ foodId: food.id, eatenAsId: eatenAs.id, name: base.name, amount, unit, weightState, v: values })
      closeSheet(closeCount)
      return
    }
    if (entry?.id !== undefined) await updateEntry(entry.id, base)
    else await addEntry({ ...base, date: date! })
    closeSheet(closeCount)
  }

  async function remove() {
    if (entry?.id === undefined) return
    await deleteEntry(entry.id)
    closeSheet(closeCount)
  }

  function edit() {
    if (food.src === 'recipe') openSheet(RecipeForm, { recipe: food })
    else openSheet(FoodForm, { food })
  }
</script>

<Sheet title={entry ? 'Kaydı düzenle' : onPick ? 'Malzeme miktarı' : 'Miktar'}>
  <div class="card">
    <div class="name">{food.n}</div>
    <div class="small muted">
      {#if food.b}{food.b} · {/if}{STATE_LABEL[food.s]} · 100 {food.u}: {fmt(food.v.energy)} kcal
      {#if food.src === 'custom' || food.src === 'recipe'}
        · <button class="link inline" onclick={edit}>Düzenle</button>
      {/if}
    </div>
    {#if food.note}<div class="note">{food.note}</div>{/if}
  </div>

  <div class="card">
    <div class="amount">
      <input type="number" inputmode="decimal" min="0" step="any" bind:value={amount} aria-label="Miktar" />
      <div class="seg units">
        <button class:on={unit === 'g'} disabled={!canUseUnit(food, 'g')} onclick={() => (unit = 'g')}>g</button>
        <button class:on={unit === 'ml'} disabled={!canUseUnit(food, 'ml')} onclick={() => (unit = 'ml')}>ml</button>
      </div>
    </div>
    {#if !unitOk}<div class="note warn">Bu besinin yoğunluğu bilinmiyor; {unit} ile girilemez.</div>{/if}

    {#if states.length > 1}
      <div class="label small muted">Tarttığın ağırlık</div>
      <div class="seg">
        {#each states as s (s)}
          <button class:on={weightState === s} onclick={() => (weightState = s)}>{WEIGHT_LABEL[s]}</button>
        {/each}
      </div>
    {:else if states[0] !== 'as'}
      <div class="small muted label">{WEIGHT_LABEL[states[0]]}</div>
    {/if}

    {#if options.length > 1}
      <div class="label small muted">{weightState === 'raw' ? 'Nasıl yenecek?' : 'Pişirme şekli'}</div>
      <div class="opts">
        {#each options as o (o.id)}
          <button class="opt" class:on={eatenAs?.id === o.id} onclick={() => (eatenAsId = o.id)}>
            <span class="radio" aria-hidden="true"></span>
            <span class="grow">{optionLabel(o)}</span>
            {#if o.y && weightState === 'raw' && o.s === 'cooked'}<span class="small muted">×{fmt(o.y)}</span>{/if}
          </button>
        {/each}
      </div>
    {/if}
    {#if weightState === 'cooked' && eatenAs?.s === 'raw'}
      <div class="note">Pişmiş kaydı yok; pişmiş ağırlık yaklaşık ×{fmt(eatenAs.y)} verimle çiğe çevrilir.</div>
    {/if}
  </div>

  {#if values}
    <div class="card macros">
      <div><div class="big num">{fmt(values.energy)}</div><div class="small muted">kcal</div></div>
      <div><div class="big num">{fmt(values.protein)}</div><div class="small muted">protein g</div></div>
      <div><div class="big num">{fmt(values.carbs)}</div><div class="small muted">karb. g</div></div>
      <div><div class="big num">{fmt(values.fat)}</div><div class="small muted">yağ g</div></div>
    </div>
    <button class="link" onclick={() => (showAll = !showAll)}>{showAll ? 'Değerleri gizle' : 'Tüm vitamin ve mineraller'}</button>
    {#if showAll}
      <NutrientList values={values} targets={settings.targets} />
    {/if}
  {/if}

  <div class="actions">
    <button class="btn block" disabled={!values} onclick={save}>{entry ? 'Kaydet' : onPick ? 'Tarife ekle' : 'Ekle'}</button>
    {#if entry}<button class="btn danger block" onclick={remove}>Kaydı sil</button>{/if}
  </div>
</Sheet>

<style>
  .name {
    font-size: 18px;
    font-weight: 600;
  }
  .inline {
    padding: 0;
  }
  .amount {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .amount input {
    font-size: 24px;
    font-weight: 600;
    flex: 1;
  }
  .units {
    width: 120px;
  }
  .label {
    margin: 14px 2px 6px;
  }
  .opts {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .opt {
    display: flex;
    gap: 10px;
    align-items: center;
    border: 0;
    background: none;
    padding: 10px 4px;
    text-align: left;
    min-height: 44px;
  }
  .radio {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--sep);
    flex: none;
  }
  .opt.on .radio {
    border: 6px solid var(--accent);
  }
  .macros {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    text-align: center;
  }
  .big {
    font-size: 20px;
    font-weight: 700;
  }
  .actions {
    margin-top: 16px;
    display: grid;
    gap: 8px;
  }
</style>
