<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import NutrientList from '../components/NutrientList.svelte'
  import FoodForm from './FoodForm.svelte'
  import RecipeForm from './RecipeForm.svelte'
  import {
    STATE_LABEL, WEIGHT_LABEL, canUseUnit, countWord, eatenOptions, entryValues, isCount, measureLabel, measureToAmount,
    prepGroup, weightStates, type Food, type Measure, type RecipeIngredient, type WeightState,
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

  /** Packaged foods open on "1 package" when the pack is a single-sitting size; fruit, eggs and
   *  bread on one piece; dishes on a serving. Tiny pieces (a nut, an olive) stay in grams. */
  function startMeasure(): { measure: Measure; qty: number } {
    if (entry?.measure && food[entry.measure]) return { measure: entry.measure, qty: entry.count ?? 1 }
    if (entry) return { measure: entry.unit, qty: entry.amount }
    if (food.pk && food.pk <= 350) return { measure: 'pk', qty: 1 }
    if (food.pc && food.pc >= 10 && food.src !== 'dish') return { measure: 'pc', qty: 1 }
    if (food.sv) return { measure: 'sv', qty: 1 }
    return { measure: food.u, qty: food.u === 'ml' ? 200 : 100 }
  }
  // svelte-ignore state_referenced_locally
  const start = startMeasure()
  let measure = $state<Measure>(start.measure)
  let qty = $state<number | undefined>(start.qty)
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
  // A piece weighs what it weighs in the state the weight refers to: 1 chicken fillet is 200 g raw, 153 g grilled.
  const pieceFood = $derived(
    weightState === 'raw' && group.raw?.pc ? group.raw : weightState === 'cooked' && eatenAs?.s === 'cooked' && eatenAs.pc ? eatenAs : food,
  )
  const mf = $derived<Food>({ ...food, pc: pieceFood.pc ?? food.pc, pcn: pieceFood.pcn ?? food.pcn })
  const resolved = $derived(qty && qty > 0 ? measureToAmount(mf, measure, qty) : null)
  const amount = $derived(resolved?.amount)
  const unit = $derived(resolved?.unit ?? food.u)
  const values = $derived(eatenAs && amount ? entryValues(eatenAs, amount, unit, weightState) : null)
  const unitOk = $derived(eatenAs ? canUseUnit(eatenAs, unit) : true)
  const measures = $derived(
    (['g', 'ml', 'pc', 'pk', 'sv'] as Measure[]).filter((m) => (isCount(m) ? !!mf[m] : canUseUnit(food, m))),
  )

  function setMeasure(m: Measure) {
    if (m === measure) return
    const fromCount = isCount(measure)
    if (isCount(m)) qty = 1
    // Leaving packages for grams shows what the packages came to; g ↔ ml keeps the number typed.
    else if (fromCount) qty = m === unit && amount ? Math.round(amount) : m === 'ml' ? 200 : 100
    measure = m
  }

  function optionLabel(o: Food): string {
    if (weightState === 'raw' && o.s === 'raw') return 'Çiğ yenecek'
    return o.n
  }

  function detail(): string {
    const parts = [
      isCount(measure)
        ? `${fmt(qty)} ${countWord(mf, measure)} (${fmt(amount)} ${unit})`
        : `${fmt(amount)} ${unit}`,
    ]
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
      measure: isCount(measure) ? measure : undefined,
      count: isCount(measure) ? qty : undefined,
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
      {#if food.b}{`${food.b} · `}{/if}{STATE_LABEL[food.s]} · 100 {food.u}: {fmt(food.v.energy)} kcal
      {#if food.src === 'custom' || food.src === 'recipe'}
        · <button class="link inline" onclick={edit}>Düzenle</button>
      {/if}
    </div>
    {#if food.note}<div class="note">{food.note}</div>{/if}
    {#if food.rc}
      <details class="small muted rc">
        <summary>Hesaplamada kullanılan tarif</summary>
        <p>{food.rc}</p>
      </details>
    {/if}
  </div>

  <div class="card">
    <input class="qty" type="number" inputmode="decimal" min="0" step="any" bind:value={qty} aria-label="Miktar" />
    {#if measures.length > 1}
      <div class="seg units">
        {#each measures as m (m)}
          <button class:on={measure === m} onclick={() => setMeasure(m)}>{measureLabel(mf, m)}</button>
        {/each}
      </div>
    {:else}
      <div class="small muted label">{measureLabel(mf, measures[0] ?? food.u)}</div>
    {/if}
    {#if food.pk || food.sv || mf.pc}
      <div class="small muted sizes">
        {[
          mf.pc ? `1 ${mf.pcn ?? 'adet'} ≈ ${fmt(mf.pc)} ${food.u}${pieceFood.s === 'raw' && weightState === 'raw' && food.s !== 'raw' ? ' (çiğ)' : ''}` : '',
          food.pk ? `1 paket = ${fmt(food.pk)} ${food.u}` : '',
          food.sv ? `1 porsiyon = ${fmt(food.sv)} ${food.u}` : '',
        ].filter(Boolean).join(' · ')}
        {#if isCount(measure) && amount}{` → toplam ${fmt(amount)} ${unit}`}{/if}
      </div>
    {/if}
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
  .rc summary {
    color: var(--accent);
    padding: 4px 0;
  }
  .rc p {
    margin: 4px 0 0;
  }
  .qty {
    font-size: 24px;
    font-weight: 600;
  }
  .units {
    margin-top: 10px;
  }
  .sizes {
    margin: 8px 2px 0;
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
