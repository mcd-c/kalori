<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import AmountSheet from './AmountSheet.svelte'
  import type { Food, FoodState, Unit } from '../lib/calc'
  import { NUTRIENTS, fmt, saltToSodiumMg, sodiumMgToSalt, type NutrientKey, type Values } from '../lib/nutrients'
  import { closeSheet, deleteFood, newId, openSheet, saveFood } from '../lib/store.svelte'

  let { food, prefill, barcode, date, closeCount = 1 }: {
    /** Existing custom food to edit. */
    food?: Food
    /** Values read from a label. */
    prefill?: { v: Values; perMl?: boolean }
    barcode?: string
    /** When set, logging continues on this day after saving. */
    date?: string
    closeCount?: number
  } = $props()

  // svelte-ignore state_referenced_locally
  const start = food ?? {
    id: newId('c'), n: '', s: 'ready' as FoodState, u: (prefill?.perMl ? 'ml' : 'g') as Unit,
    src: 'custom' as const, v: { ...(prefill?.v ?? {}) }, bc: barcode,
  }

  let name = $state(start.n)
  let brand = $state(start.b ?? '')
  let bc = $state(start.bc ?? '')
  let unit = $state<Unit>(start.u)
  let foodState = $state<FoodState>(start.s)
  let yieldText = $state(start.y ? String(start.y) : '')
  let densityText = $state(start.d ? String(start.d) : '')
  let packText = $state(start.pk ? String(start.pk) : '')
  let servingText = $state(start.sv ? String(start.sv) : '')
  let vals = $state<Partial<Record<NutrientKey, number | undefined>>>({ ...start.v })
  let salt = $state<number | undefined>(start.v.sodium !== undefined ? +sodiumMgToSalt(start.v.sodium).toFixed(2) : undefined)
  let more = $state(false)

  const MAIN: NutrientKey[] = ['energy', 'protein', 'carbs', 'sugar', 'fiber', 'fat', 'satFat']
  const others = NUTRIENTS.filter((n) => !MAIN.includes(n.key) && n.key !== 'sodium')
  const label = (k: NutrientKey) => NUTRIENTS.find((n) => n.key === k)!

  const num = (s: string) => {
    const x = parseFloat(s.replace(',', '.'))
    return Number.isFinite(x) && x > 0 ? x : undefined
  }
  const valid = $derived(name.trim().length > 0 && typeof vals.energy === 'number' && vals.energy >= 0)
  const kcalCheck = $derived.by(() => {
    const p = vals.protein ?? 0, c = vals.carbs ?? 0, f = vals.fat ?? 0, fib = vals.fiber ?? 0
    const est = 4 * p + 4 * c + 9 * f + 2 * fib
    if (!vals.energy || est === 0) return null
    return Math.abs(est - vals.energy) > 0.2 * vals.energy + 15 ? est : null
  })

  async function save() {
    const v: Values = {}
    for (const [k, x] of Object.entries(vals) as [NutrientKey, number | undefined][]) {
      if (typeof x === 'number' && Number.isFinite(x)) v[k] = x
    }
    if (salt !== undefined && Number.isFinite(salt)) v.sodium = saltToSodiumMg(salt)
    const f: Food = {
      id: start.id, n: name.trim(), s: foodState, u: unit, src: 'custom', v,
      b: brand.trim() || undefined, bc: bc.trim() || undefined,
      y: foodState !== 'ready' ? num(yieldText) : undefined,
      d: unit === 'ml' ? (num(densityText) ?? 1) : num(densityText),
      pk: num(packText),
      sv: num(servingText),
    }
    await saveFood(f)
    closeSheet(closeCount)
    if (date && !food) openSheet(AmountSheet, { food: f, date })
  }

  async function remove() {
    await deleteFood(start.id)
    closeSheet(closeCount)
  }
</script>

<Sheet title={food ? 'Besini düzenle' : 'Yeni besin'}>
  <label class="field"><span>Ad</span><input type="text" bind:value={name} placeholder="ör. Ev yapımı granola" /></label>
  <div class="grid2">
    <label class="field"><span>Marka (isteğe bağlı)</span><input type="text" bind:value={brand} /></label>
    <label class="field"><span>Barkod (isteğe bağlı)</span><input type="text" inputmode="numeric" bind:value={bc} /></label>
  </div>

  <div class="field">
    <span class="small muted">Değerler</span>
    <div class="seg"><button class:on={unit === 'g'} onclick={() => (unit = 'g')}>100 g için</button><button class:on={unit === 'ml'} onclick={() => (unit = 'ml')}>100 ml için</button></div>
  </div>

  <div class="field">
    <span class="small muted">Bu değerler hangi hal için?</span>
    <div class="seg">
      <button class:on={foodState === 'ready'} onclick={() => (foodState = 'ready')}>Olduğu gibi</button>
      <button class:on={foodState === 'raw'} onclick={() => (foodState = 'raw')}>Çiğ</button>
      <button class:on={foodState === 'cooked'} onclick={() => (foodState = 'cooked')}>Pişmiş</button>
    </div>
  </div>
  {#if foodState !== 'ready'}
    <label class="field">
      <span>Pişme verimi: pişmiş ağırlık ÷ çiğ ağırlık (isteğe bağlı, ör. pirinç 2,8 · tavuk 0,75)</span>
      <input type="text" inputmode="decimal" bind:value={yieldText} placeholder="boş bırakılırsa yalnızca {foodState === 'raw' ? 'çiğ' : 'pişmiş'} ağırlık girilir" />
    </label>
  {/if}
  <label class="field">
    <span>Yoğunluk g/ml (isteğe bağlı; gram ve ml arasında çevirmek için)</span>
    <input type="text" inputmode="decimal" bind:value={densityText} placeholder={unit === 'ml' ? '1 (su gibi)' : 'ör. süt 1,03 · yağ 0,92'} />
  </label>

  <div class="grid2">
    <label class="field">
      <span>1 paket ({unit}, isteğe bağlı)</span>
      <input type="text" inputmode="decimal" bind:value={packText} placeholder="ör. 90" />
    </label>
    <label class="field">
      <span>1 porsiyon / adet ({unit}, isteğe bağlı)</span>
      <input type="text" inputmode="decimal" bind:value={servingText} placeholder="ör. 30" />
    </label>
  </div>

  <h2>100 {unit} için besin değerleri</h2>
  <div class="card">
    {#each MAIN as k (k)}
      <label class="nrow">
        <span>{label(k).label}</span>
        <input type="number" inputmode="decimal" step="any" min="0" bind:value={vals[k]} placeholder="–" />
        <span class="unit muted">{label(k).unit}</span>
      </label>
    {/each}
    <label class="nrow">
      <span>Tuz</span>
      <input type="number" inputmode="decimal" step="any" min="0" bind:value={salt} placeholder="–" />
      <span class="unit muted">g</span>
    </label>
  </div>
  {#if kcalCheck}
    <div class="note warn">Makrolardan hesaplanan enerji ≈ {fmt(kcalCheck)} kcal; girdiğin {fmt(vals.energy)} kcal ile uyuşmuyor. Etiketi kontrol et.</div>
  {/if}

  <button class="link" onclick={() => (more = !more)}>{more ? 'Diğer değerleri gizle' : 'Vitamin, mineral ve diğer değerler'}</button>
  {#if more}
    <div class="card">
      {#each others as n (n.key)}
        <label class="nrow">
          <span>{n.label}</span>
          <input type="number" inputmode="decimal" step="any" min="0" bind:value={vals[n.key]} placeholder="–" />
          <span class="unit muted">{n.unit}</span>
        </label>
      {/each}
    </div>
  {/if}
  <p class="small muted">Boş bıraktığın değerler "veri yok" sayılır, sıfır sayılmaz.</p>

  <div class="actions">
    <button class="btn block" disabled={!valid} onclick={save}>Kaydet</button>
    {#if food}<button class="btn danger block" onclick={remove}>Besini sil</button>{/if}
  </div>
</Sheet>

<style>
  .nrow {
    display: grid;
    grid-template-columns: 1fr 110px 36px;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
  }
  .nrow input {
    text-align: right;
    min-height: 38px;
    padding: 8px 10px;
  }
  .unit {
    font-size: 13px;
  }
  .actions {
    display: grid;
    gap: 8px;
    margin-top: 12px;
  }
</style>
