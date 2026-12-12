<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import { fmt } from '../lib/nutrients'
  import { closeSheet, settings } from '../lib/store.svelte'
  import { ACTIVITY_LEVELS, DEFAULT_PROFILE, computeTargets, type Profile } from '../lib/targets'

  // svelte-ignore state_referenced_locally
  let p = $state<Profile>({ ...DEFAULT_PROFILE, ...(settings.profile ?? {}) })

  const valid = $derived(p.heightCm > 100 && p.heightCm < 250 && p.weightKg > 30 && p.weightKg < 300 && !!p.birthDate)
  const preview = $derived(valid ? computeTargets(p) : null)

  async function save() {
    await settings.saveProfile($state.snapshot(p))
    closeSheet()
  }
</script>

<Sheet title="Profil">
  <div class="field">
    <span class="small muted">Cinsiyet</span>
    <div class="seg">
      <button class:on={p.sex === 'f'} onclick={() => (p.sex = 'f')}>Kadın</button>
      <button class:on={p.sex === 'm'} onclick={() => (p.sex = 'm')}>Erkek</button>
    </div>
  </div>
  <label class="field"><span>Doğum tarihi</span><input type="date" bind:value={p.birthDate} /></label>
  <div class="grid2">
    <label class="field"><span>Boy (cm)</span><input type="number" inputmode="decimal" bind:value={p.heightCm} /></label>
    <label class="field"><span>Kilo (kg)</span><input type="number" inputmode="decimal" step="0.1" bind:value={p.weightKg} /></label>
  </div>
  <label class="field">
    <span>Vücut yağ oranı % (isteğe bağlı; biliyorsan bazal metabolizma daha doğru hesaplanır)</span>
    <input type="number" inputmode="decimal" step="0.1" bind:value={p.bodyFatPct} placeholder="bilmiyorum" />
  </label>
  <label class="field">
    <span>Aktivite</span>
    <select bind:value={p.activity}>
      {#each ACTIVITY_LEVELS as a (a.value)}<option value={a.value}>{a.label} — {a.hint}</option>{/each}
    </select>
  </label>
  <div class="field">
    <span class="small muted">Hedef</span>
    <div class="seg">
      <button class:on={p.goal === 'lose'} onclick={() => (p.goal = 'lose')}>Kilo ver</button>
      <button class:on={p.goal === 'maintain'} onclick={() => (p.goal = 'maintain')}>Koru</button>
      <button class:on={p.goal === 'gain'} onclick={() => (p.goal = 'gain')}>Kilo al</button>
    </div>
  </div>
  {#if p.goal !== 'maintain'}
    <label class="field">
      <span>Haftalık hız: {fmt(p.rateKgPerWeek)} kg/hafta</span>
      <input type="range" min="0.1" max="1" step="0.05" bind:value={p.rateKgPerWeek} />
    </label>
  {/if}
  <div class="grid2">
    <label class="field"><span>Protein (g / kg)</span><input type="number" inputmode="decimal" step="0.1" bind:value={p.proteinGPerKg} /></label>
    <label class="field"><span>Yağ (enerjinin %)</span><input type="number" inputmode="decimal" bind:value={p.fatPct} /></label>
  </div>

  {#if preview}
    <div class="card">
      <div class="line"><span>Bazal metabolizma</span><span class="num">{fmt(preview.energy.bmr)} kcal</span></div>
      <div class="line"><span>Günlük harcama (TDEE)</span><span class="num">{fmt(preview.energy.tdee)} kcal</span></div>
      <div class="line"><b>Kalori hedefi</b><b class="num">{fmt(preview.energy.target)} kcal</b></div>
      <div class="line small muted">
        <span>Protein {fmt(preview.targets.protein?.min)} g · Karb. {fmt(preview.targets.carbs?.min)} g · Yağ {fmt(preview.targets.fat?.min)} g</span>
      </div>
      {#if preview.energy.floored}<div class="note warn">Bu hız güvenli alt sınırın altına iniyor; hedef {fmt(preview.energy.target)} kcal'de tutuldu.</div>{/if}
    </div>
    <p class="small muted">
      Bazal metabolizma Mifflin-St Jeor (yağ oranı girilirse Katch-McArdle) formülüyle hesaplanır. Vitamin ve mineral hedefleri
      ABD Ulusal Akademileri'nin yaş ve cinsiyete göre önerilen günlük alım (RDA/AI) değerleridir; üst limitler de uyarı olarak gösterilir.
    </p>
  {/if}

  <button class="btn block" disabled={!valid} onclick={save}>Kaydet</button>
</Sheet>

<style>
  .line {
    display: flex;
    justify-content: space-between;
    padding: 5px 0;
  }
  input[type='range'] {
    width: 100%;
    accent-color: var(--accent);
  }
</style>
