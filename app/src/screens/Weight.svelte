<script lang="ts">
  import Chart from '../components/Chart.svelte'
  import { adaptiveTdee, weightTrend } from '../lib/adaptive'
  import { db, type WeightEntry } from '../lib/db'
  import { addDays, dayLabel, parse, range, today } from '../lib/date'
  import { fmt } from '../lib/nutrients'
  import { changed, data, settings } from '../lib/store.svelte'

  let weights = $state<WeightEntry[]>([])
  let intake = $state(new Map<string, number>())
  let kg = $state<number | undefined>()
  let date = $state(today())
  let rangeDays = $state(90)

  $effect(() => {
    void data.v
    db.weights.orderBy('date').toArray().then((r) => (weights = r))
    const since = addDays(today(), -60)
    db.entries.where('date').aboveOrEqual(since).toArray().then((rows) => {
      const m = new Map<string, number>()
      for (const e of rows) m.set(e.date, (m.get(e.date) ?? 0) + (e.v.energy ?? 0))
      intake = m
    })
  })

  const trend = $derived(weightTrend(weights))
  const shown = $derived(trend.filter((p) => p.date >= addDays(today(), -rangeDays)))
  const latest = $derived(trend.at(-1))
  const estimate = $derived(adaptiveTdee(intake, weights, today()))
  const plan = $derived(settings.computed?.energy)
  const suggested = $derived(estimate && plan ? estimate.tdee + plan.adjustment : null)

  // One slot per calendar day, so gaps between weigh-ins keep their real width.
  const axisDays = $derived(shown.length ? range(shown[0].date, today()) : [])
  const byDate = $derived(new Map(shown.map((p) => [p.date, p])))
  const labels = $derived(axisDays.map((day) => { const d = parse(day); return `${d.getDate()}.${d.getMonth() + 1}` }))
  const series = $derived([
    { label: 'Tartı', data: axisDays.map((d) => byDate.get(d)?.kg ?? null), color: '--c-1', kind: 'dots' as const },
    { label: 'Eğilim', data: axisDays.map((d) => { const p = byDate.get(d); return p ? +p.trend.toFixed(2) : null }), color: '--c-carbs', kind: 'line' as const },
  ])

  async function add() {
    if (!kg || kg < 20 || kg > 400) return
    await db.weights.put({ date, kg })
    if (settings.profile && date >= (weights.at(-1)?.date ?? '')) {
      await settings.saveProfile({ ...$state.snapshot(settings.profile), weightKg: kg })
    }
    kg = undefined
    changed()
  }

  async function remove(d: string) {
    await db.weights.delete(d)
    changed()
  }

  async function applyEstimate() {
    if (!suggested) return
    await settings.saveOverrides({ ...$state.snapshot(settings.overrides), energy: { min: Math.round(suggested) } })
  }
</script>

<div class="page">
  <h1>Kilo</h1>
  <div class="card">
    <div class="grid2">
      <label class="field"><span>Kilo (kg)</span><input type="number" inputmode="decimal" step="0.1" bind:value={kg} placeholder={latest ? fmt(latest.kg) : '75,0'} /></label>
      <label class="field"><span>Tarih</span><input type="date" bind:value={date} /></label>
    </div>
    <button class="btn block" disabled={!kg} onclick={add}>Kaydet</button>
  </div>

  {#if latest}
    <div class="tiles">
      <div class="card tile"><div class="small muted">Son tartı</div><div class="v num">{fmt(latest.kg)}</div><div class="small muted">kg · {dayLabel(latest.date)}</div></div>
      <div class="card tile"><div class="small muted">Eğilim</div><div class="v num">{fmt(latest.trend)}</div><div class="small muted">kg, günlük dalgalanmasız</div></div>
    </div>
  {/if}

  {#if shown.length > 1}
    <h2>Seyir</h2>
    <div class="card">
      <div class="seg small-seg">
        {#each [30, 90, 365] as r (r)}<button class:on={rangeDays === r} onclick={() => (rangeDays = r)}>{r === 365 ? '1 yıl' : `${r} gün`}</button>{/each}
      </div>
      <Chart ariaLabel="Kilo ve eğilim" {labels} {series} unit="kg" height={220} />
    </div>
  {/if}

  <h2>Gerçek harcama (adaptif TDEE)</h2>
  <div class="card">
    {#if estimate}
      <div class="big num">{fmt(estimate.tdee)} kcal/gün</div>
      <p class="small muted">
        Son {estimate.spanDays} günde ortalama {fmt(estimate.avgIntake)} kcal yedin ({estimate.loggedDays} kayıtlı gün),
        eğilim {estimate.trendChangeKg >= 0 ? '+' : ''}{fmt(estimate.trendChangeKg)} kg değişti.
        {#if plan}Formülle hesaplanan harcama {fmt(plan.tdee)} kcal.{/if}
      </p>
      {#if suggested}
        <button class="btn secondary block" onclick={applyEstimate}>Kalori hedefini {fmt(suggested)} kcal yap</button>
      {/if}
      <p class="small muted">Tahmin, kaydettiğin gün içindeki her şeyi girdiğini varsayar.</p>
    {:else}
      <p class="small muted">
        En az 14 gün boyunca yediklerini kaydedip haftada birkaç kez tartıldığında, kilo eğilimin ve yediklerin karşılaştırılarak
        gerçek günlük harcaman hesaplanır.
      </p>
    {/if}
  </div>

  {#if weights.length}
    <h2>Kayıtlar</h2>
    <div class="list">
      {#each [...weights].reverse().slice(0, 60) as w (w.date)}
        <div class="row">
          <span class="grow">{dayLabel(w.date)}</span>
          <span class="num">{fmt(w.kg)} kg</span>
          <button class="link" onclick={() => remove(w.date)}>Sil</button>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .tiles {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .tile .v {
    font-size: 24px;
    font-weight: 700;
  }
  .big {
    font-size: 26px;
    font-weight: 700;
  }
  .small-seg {
    margin-bottom: 10px;
  }
</style>
