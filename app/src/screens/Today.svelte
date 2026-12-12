<script lang="ts">
  import EnergyRing from '../components/EnergyRing.svelte'
  import Meter from '../components/Meter.svelte'
  import NutrientList from '../components/NutrientList.svelte'
  import AddFood from './AddFood.svelte'
  import AmountSheet from './AmountSheet.svelte'
  import ProfileForm from './ProfileForm.svelte'
  import { scale, sum, type Food } from '../lib/calc'
  import { db, type Entry } from '../lib/db'
  import { addDays, dayLabel, today } from '../lib/date'
  import { fmt } from '../lib/nutrients'
  import { FAST_ID, addFastDay, addWater, data, deleteEntry, foods, openSheet, settings } from '../lib/store.svelte'

  let { ongoto }: { ongoto: (tab: 'settings') => void } = $props()

  let date = $state(today())
  let entries = $state<Entry[]>([])
  let waterMl = $state(0)
  let showAll = $state(false)
  let entryCount = $state(0)

  $effect(() => {
    const d = date
    void data.v
    db.entries.where('date').equals(d).sortBy('ts').then((r) => (entries = r))
    db.water.get(d).then((w) => (waterMl = w?.ml ?? 0))
    db.entries.count().then((n) => (entryCount = n))
  })

  const totals = $derived(sum(entries.map((e) => e.v)))
  const t = $derived(settings.targets)
  const backupDays = $derived(
    settings.lastBackup ? Math.floor((Date.now() - Date.parse(settings.lastBackup)) / 86_400_000) : null,
  )

  function edit(e: Entry) {
    const food: Food = foods.byId.get(e.foodId) ?? {
      // The food was deleted: edit the entry from its own snapshot.
      id: e.foodId, n: e.name, s: 'ready', u: e.unit, src: 'custom', v: scale(e.v, 100 / e.amount),
    }
    openSheet(AmountSheet, { food, entry: e })
  }

  function pickDate(ev: Event) {
    const v = (ev.target as HTMLInputElement).value
    if (v) date = v
  }
</script>

<div class="page">
  <div class="datebar">
    <button class="link" aria-label="Önceki gün" onclick={() => (date = addDays(date, -1))}>‹</button>
    <label class="datelabel">
      <span>{dayLabel(date)}</span>
      <input type="date" value={date} onchange={pickDate} aria-label="Tarih seç" />
    </label>
    <button class="link" aria-label="Sonraki gün" onclick={() => (date = addDays(date, 1))}>›</button>
  </div>

  {#if settings.loaded && !settings.profile}
    <div class="card">
      <b>Hedeflerini hesaplayalım</b>
      <p class="small muted">Boy, kilo, yaş ve aktiviteye göre günlük kalori, makro, vitamin ve mineral hedeflerin hesaplanır.</p>
      <button class="btn block" onclick={() => openSheet(ProfileForm, {})}>Profilimi doldur</button>
    </div>
  {/if}

  {#if entryCount > 20 && (backupDays === null || backupDays >= 14)}
    <button class="card backup" onclick={() => ongoto('settings')}>
      <span aria-hidden="true">⚠︎</span>
      <span class="grow small">{backupDays === null ? 'Henüz yedek almadın.' : `Son yedek ${backupDays} gün önce.`} Uygulama silinirse kayıtlar da silinir. <b>Yedek al</b></span>
    </button>
  {/if}

  <div class="card energy">
    <EnergyRing value={totals.v.energy ?? 0} target={t.energy?.min} />
  </div>

  <div class="card">
    <Meter label="Protein" value={totals.v.protein ?? 0} target={t.protein} unit="g" color="var(--c-protein)" />
    <Meter label="Karbonhidrat" value={totals.v.carbs ?? 0} target={t.carbs} unit="g" color="var(--c-carbs)" />
    <Meter label="Yağ" value={totals.v.fat ?? 0} target={t.fat} unit="g" color="var(--c-fat)" />
    <Meter label="Lif" value={totals.v.fiber ?? 0} target={t.fiber} unit="g" color="var(--c-1)" incomplete={totals.incomplete.has('fiber')} />
  </div>

  <div class="card water">
    <div class="grow">
      <div class="small muted">Su</div>
      <div class="num"><b>{fmt(waterMl)}</b> / {fmt(settings.water)} ml</div>
      <div class="track"><div class="fill" style:width="{Math.min(100, (waterMl / settings.water) * 100)}%"></div></div>
    </div>
    <div class="wbtns">
      <button class="btn secondary" onclick={() => addWater(date, 250)}>+250</button>
      <button class="btn secondary" onclick={() => addWater(date, 500)}>+500</button>
      <button class="btn plain" aria-label="250 ml geri al" onclick={() => addWater(date, -250)}>−</button>
    </div>
  </div>

  <h2>Yediklerim</h2>
  <div class="list">
    {#each entries as e (e.id)}
      {#if e.foodId === FAST_ID}
        <div class="row fast">
          <div class="grow">
            <div>Oruç günü</div>
            <div class="sub">Hiçbir şey yenmedi · istatistiklerde 0 kcal'lik gün sayılır</div>
          </div>
          <button class="link" onclick={() => deleteEntry(e.id!)}>Kaldır</button>
        </div>
      {:else}
        <button class="row" onclick={() => edit(e)}>
          <div class="grow">
            <div class="ellipsis">{e.name}</div>
            <div class="sub ellipsis">{e.detail ?? `${fmt(e.amount)} ${e.unit}`}</div>
          </div>
          <span class="num">{fmt(e.v.energy)} kcal</span>
        </button>
      {/if}
    {:else}
      <div class="row muted small">Bu güne henüz bir şey eklemedin.</div>
      <button class="row link" onclick={() => addFastDay(date)}>Oruç günü olarak işaretle (0 kcal)</button>
    {/each}
  </div>

  {#if entries.length}
    <button class="link" onclick={() => (showAll = !showAll)}>{showAll ? 'Ayrıntıları gizle' : 'Tüm vitamin ve mineraller'}</button>
    {#if showAll}
      <NutrientList values={totals.v} targets={t} incomplete={totals.incomplete} />
    {/if}
  {/if}
</div>

<button class="fab btn" onclick={() => openSheet(AddFood, { date })} aria-label="Yiyecek ekle">+ Yiyecek ekle</button>

<style>
  .datebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 4px 0 10px;
  }
  .datebar .link {
    font-size: 28px;
    width: 48px;
    height: 44px;
    padding: 0;
  }
  .datelabel {
    position: relative;
    font-size: 20px;
    font-weight: 700;
  }
  .datelabel input {
    position: absolute;
    inset: 0;
    opacity: 0;
  }
  .energy {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .water {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .water .grow {
    flex: 1;
  }
  .wbtns {
    display: flex;
    gap: 6px;
  }
  .wbtns .btn {
    padding: 8px 10px;
    min-height: 40px;
  }
  .track {
    height: 8px;
    background: var(--track);
    border-radius: 99px;
    margin-top: 6px;
    overflow: hidden;
  }
  .fill {
    height: 100%;
    background: var(--c-1);
    border-radius: 99px;
  }
  .backup {
    display: flex;
    gap: 10px;
    align-items: center;
    width: 100%;
    border: 0;
    text-align: left;
    color: var(--warn-ink);
  }
  .backup .grow {
    flex: 1;
  }
  .fab {
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(72px + env(safe-area-inset-bottom));
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.2);
    border-radius: 99px;
    padding: 12px 22px;
    z-index: 5;
  }
</style>
