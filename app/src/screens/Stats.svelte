<script lang="ts">
  import Chart from '../components/Chart.svelte'
  import { sum } from '../lib/calc'
  import { db, type Entry } from '../lib/db'
  import { weightTrend, type WeightPoint } from '../lib/adaptive'
  import {
    addDays, addMonths, addYears, monthEnd, monthLabel, monthShort, monthStart, parse, range, rangeLabel,
    shortDay, today, weekStart, yearEnd, yearStart,
  } from '../lib/date'
  import { GROUP_LABELS, NUTRIENTS, fmt, type Group, type Values } from '../lib/nutrients'
  import { FAST_ID, data, settings } from '../lib/store.svelte'

  let period = $state<'week' | 'month' | 'year'>('week')
  let anchor = $state(today())
  let entries = $state<Entry[]>([])
  let water = $state(new Map<string, number>())
  /** Year view: last year's average daily energy, and the weight trend at the year's first and last weigh-in. */
  let prevYearAvg = $state<number | null>(null)
  let weightChange = $state<{ from: WeightPoint & { trend: number }; to: WeightPoint & { trend: number } } | null>(null)

  const start = $derived(period === 'week' ? weekStart(anchor) : period === 'month' ? monthStart(anchor) : yearStart(anchor))
  const end = $derived(period === 'week' ? addDays(start, 6) : period === 'month' ? monthEnd(anchor) : yearEnd(anchor))
  const days = $derived(range(start, end))

  $effect(() => {
    const [a, b] = [start, end]
    void data.v
    db.entries.where('date').between(a, b, true, true).toArray().then((r) => (entries = r))
    db.water.where('date').between(a, b, true, true).toArray().then((r) => (water = new Map(r.map((w) => [w.date, w.ml]))))
  })

  $effect(() => {
    if (period !== 'year') return
    const [a, b] = [start, end]
    void data.v
    const prev = addYears(a, -1)
    db.entries.where('date').between(prev, yearEnd(prev), true, true).toArray().then((rows) => {
      const perDay = new Map<string, number>()
      for (const e of rows) perDay.set(e.date, (perDay.get(e.date) ?? 0) + (e.v.energy ?? 0))
      prevYearAvg = perDay.size ? [...perDay.values()].reduce((s, x) => s + x, 0) / perDay.size : null
    })
    // Trend uses earlier weigh-ins too, so January starts from a settled value.
    db.weights.where('date').belowOrEqual(b).toArray().then((ws) => {
      const inYear = weightTrend(ws).filter((p) => p.date >= a)
      weightChange = inYear.length >= 2 ? { from: inYear[0], to: inYear[inYear.length - 1] } : null
    })
  })

  const byDay = $derived.by(() => {
    const m = new Map<string, Entry[]>()
    for (const e of entries) m.set(e.date, [...(m.get(e.date) ?? []), e])
    const out = new Map<string, Values>()
    for (const [d, list] of m) out.set(d, sum(list.map((e) => e.v)).v)
    return out
  })
  const logged = $derived(days.filter((d) => byDay.has(d)))
  const total = $derived(sum(logged.map((d) => byDay.get(d)!)))
  const avg = $derived.by(() => {
    const n = logged.length || 1
    const out: Values = {}
    for (const [k, x] of Object.entries(total.v)) out[k as keyof Values] = x / n
    return out
  })
  const t = $derived(settings.targets)
  const fastDays = $derived(new Set(entries.filter((e) => e.foodId === FAST_ID).map((e) => e.date)).size)

  // One bar per day; in the year view one bar per month, holding the average of its logged days.
  const buckets = $derived(
    period === 'year'
      ? Array.from({ length: 12 }, (_, m) => {
          const ms = `${start.slice(0, 4)}-${String(m + 1).padStart(2, '0')}-01`
          return { label: monthShort(ms), days: range(ms, monthEnd(ms)) }
        })
      : days.map((d) => ({ label: period === 'week' ? shortDay(d) : String(parse(d).getDate()), days: [d] })),
  )
  const bucketAvg = (b: { days: string[] }, get: (d: string) => number | undefined): number | null => {
    const xs = b.days.map(get).filter((x): x is number => x !== undefined)
    return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null
  }
  const yearly = $derived(period === 'year')
  const perBucket = $derived(yearly ? 'kcal/gün' : 'kcal')
  const labels = $derived(buckets.map((b) => b.label))
  const kcalSeries = $derived([{ label: 'Enerji', data: buckets.map((b) => bucketAvg(b, (d) => byDay.get(d)?.energy)), color: '--c-1' }])
  const macroSeries = $derived([
    { label: 'Protein', data: buckets.map((b) => bucketAvg(b, (d) => byDay.get(d)?.protein)), color: '--c-protein' },
    { label: 'Karbonhidrat', data: buckets.map((b) => bucketAvg(b, (d) => byDay.get(d)?.carbs)), color: '--c-carbs' },
    { label: 'Yağ', data: buckets.map((b) => bucketAvg(b, (d) => byDay.get(d)?.fat)), color: '--c-fat' },
  ])
  const waterSeries = $derived([{ label: 'Su', data: buckets.map((b) => bucketAvg(b, (d) => water.get(d) || undefined)), color: '--c-1' }])
  const shortDate = (d: string) => `${parse(d).getDate()} ${monthShort(d)}`
  const change = (from: number, to: number) => {
    const pct = ((to - from) / from) * 100
    return `${pct >= 0 ? '▲' : '▼'} %${fmt(Math.abs(pct))}`
  }
  const waterLogged = $derived(days.filter((d) => (water.get(d) ?? 0) > 0))
  const waterTotal = $derived(waterLogged.reduce((s, d) => s + water.get(d)!, 0))

  const split = $derived.by(() => {
    const p = (avg.protein ?? 0) * 4, c = (avg.carbs ?? 0) * 4, f = (avg.fat ?? 0) * 9
    const all = p + c + f
    return all ? { p: (p / all) * 100, c: (c / all) * 100, f: (f / all) * 100 } : null
  })

  function shift(n: number) {
    anchor = period === 'week' ? addDays(start, 7 * n) : period === 'month' ? addMonths(start, n) : addYears(start, n)
  }

  const groups: Group[] = ['makro', 'yag', 'vitamin', 'mineral', 'diger']
  const pct = (x: number | undefined, goal: number | undefined) => (x !== undefined && goal ? Math.round((x / goal) * 100) : undefined)
</script>

<div class="page">
  <h1>İstatistik</h1>
  <div class="seg">
    <button class:on={period === 'week'} onclick={() => (period = 'week')}>Hafta</button>
    <button class:on={period === 'month'} onclick={() => (period = 'month')}>Ay</button>
    <button class:on={period === 'year'} onclick={() => (period = 'year')}>Yıl</button>
  </div>
  <div class="nav">
    <button class="link" aria-label="Önceki" onclick={() => shift(-1)}>‹</button>
    <b>{period === 'week' ? rangeLabel(start, end) : period === 'month' ? monthLabel(start) : start.slice(0, 4)}</b>
    <button class="link" aria-label="Sonraki" onclick={() => shift(1)}>›</button>
  </div>

  <div class="tiles">
    <div class="card tile"><div class="small muted">Günlük ortalama</div><div class="v num">{fmt(avg.energy)}</div><div class="small muted">kcal</div></div>
    <div class="card tile"><div class="small muted">{period === 'week' ? 'Haftalık' : period === 'month' ? 'Aylık' : 'Yıllık'} toplam</div><div class="v num">{fmt(total.v.energy)}</div><div class="small muted">kcal</div></div>
    <div class="card tile"><div class="small muted">Kayıtlı gün</div><div class="v num">{logged.length}</div><div class="small muted">/ {days.length}{fastDays ? ` · ${fastDays} oruç` : ''}</div></div>
  </div>

  {#if yearly && (logged.length || weightChange)}
    <h2>Yıllık değişim</h2>
    <div class="card">
      {#if logged.length}
        <div class="line">
          <span>Günlük ortalama kalori</span>
          <b class="num">{fmt(avg.energy)} kcal</b>
        </div>
        <div class="small muted">
          {#if prevYearAvg !== null && avg.energy !== undefined}
            {`${Number(start.slice(0, 4)) - 1}: ${fmt(prevYearAvg)} kcal · ${change(prevYearAvg, avg.energy)}`}
          {:else}
            {Number(start.slice(0, 4)) - 1} yılında kayıt yok
          {/if}
        </div>
      {/if}
      {#if weightChange}
        {@const diff = Math.round((weightChange.to.trend - weightChange.from.trend) * 10) / 10}
        <div class="line">
          <span>Kilo (eğilim)</span>
          <b class="num">{`${diff > 0 ? '+' : diff < 0 ? '−' : ''}${fmt(Math.abs(diff))} kg`}</b>
        </div>
        <div class="small muted">
          {`${fmt(weightChange.from.trend)} → ${fmt(weightChange.to.trend)} kg · ${shortDate(weightChange.from.date)} – ${shortDate(weightChange.to.date)}`}
        </div>
      {/if}
    </div>
  {/if}

  {#if logged.length === 0}
    <div class="note">Bu dönemde kayıt yok.</div>
  {:else}
    <h2>{yearly ? 'Aylık ortalama kalori (günlük)' : 'Günlük kalori'}</h2>
    <div class="card">
      <Chart ariaLabel={yearly ? 'Aylara göre günlük ortalama kalori' : 'Günlük kalori'} {labels} series={kcalSeries} unit={perBucket} refLine={t.energy?.min ? { value: t.energy.min, label: 'Hedef' } : undefined} />
      {#if yearly}<div class="small muted split">Her ay, o ayda kayıt girilen günlerin ortalaması.</div>{/if}
    </div>

    <h2>{yearly ? 'Makrolar (aylık günlük ortalama, g)' : 'Makrolar (g)'}</h2>
    <div class="card">
      <Chart ariaLabel={yearly ? 'Aylara göre günlük ortalama protein, karbonhidrat ve yağ' : 'Günlük protein, karbonhidrat ve yağ'} {labels} series={macroSeries} stacked unit={yearly ? 'g/gün' : 'g'} height={220} />
      {#if split}
        <div class="small muted split">
          Enerjinin %{Math.round(split.p)}'i proteinden, %{Math.round(split.c)}'i karbonhidrattan, %{Math.round(split.f)}'i yağdan.
        </div>
      {/if}
    </div>
  {/if}

  {#if waterLogged.length}
    <h2>{yearly ? 'Su (aylık günlük ortalama, ml)' : 'Su (ml)'}</h2>
    <div class="card">
      <Chart ariaLabel={yearly ? 'Aylara göre günlük ortalama su' : 'Günlük su'} {labels} series={waterSeries} unit={yearly ? 'ml/gün' : 'ml'} height={160} refLine={{ value: settings.water, label: 'Hedef' }} />
      <div class="small muted split">Toplam {fmt(waterTotal)} ml · ortalama {fmt(waterTotal / waterLogged.length)} ml/gün</div>
    </div>
  {/if}

  {#if logged.length}
    <h2>Tüm değerler</h2>
    <p class="small muted">Ortalama, kayıt girilen {logged.length} gün üzerinden. "Hedef %" ortalamanın günlük hedefe oranıdır.</p>
    {#each groups as g (g)}
      <div class="list table">
        <div class="trow head">
          <span>{GROUP_LABELS[g]}</span><span>Toplam</span><span>Ort./gün</span><span>Hedef %</span>
        </div>
        {#each NUTRIENTS.filter((n) => n.group === g) as n (n.key)}
          {@const goal = t[n.key]?.min ?? t[n.key]?.max}
          {@const p = pct(avg[n.key], goal)}
          {@const over = t[n.key]?.max !== undefined && (avg[n.key] ?? 0) > t[n.key]!.max!}
          <div class="trow">
            <span>{n.label}<span class="muted small">{` ${n.unit}`}</span>{#if total.incomplete.has(n.key) && total.v[n.key] !== undefined}<span class="muted" title="bazı yiyeceklerde veri yok">{" *"}</span>{/if}</span>
            <span class="num">{fmt(total.v[n.key])}</span>
            <span class="num">{fmt(avg[n.key])}</span>
            <span class="num" class:warn={over}>{over ? '▲ ' : ''}{p === undefined ? '–' : `${p}`}</span>
          </div>
        {/each}
      </div>
    {/each}
    <p class="small muted">* bazı yiyeceklerde bu değer bilinmiyor; toplam bilinenlerin toplamıdır.</p>
  {/if}
</div>

<style>
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 8px 0;
  }
  .nav .link {
    font-size: 26px;
    width: 48px;
    padding: 0;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .tile {
    padding: 12px;
    margin-bottom: 0;
  }
  .tile .v {
    font-size: 22px;
    font-weight: 700;
  }
  .split {
    margin-top: 8px;
  }
  .line {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0 2px;
  }
  .line ~ .line {
    border-top: 0.5px solid var(--sep);
    margin-top: 8px;
    padding-top: 10px;
  }
  .table {
    padding: 4px 0;
  }
  .trow {
    display: grid;
    grid-template-columns: 1fr 72px 72px 58px;
    gap: 6px;
    padding: 7px 14px;
    font-size: 14px;
    align-items: baseline;
  }
  .trow > span:not(:first-child) {
    text-align: right;
  }
  .trow + .trow {
    border-top: 0.5px solid var(--sep);
  }
  .head {
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
  }
</style>
