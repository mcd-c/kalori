<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import { GROUP_LABELS, NUTRIENTS, fmt, type Group, type NutrientKey } from '../lib/nutrients'
  import { closeSheet, settings } from '../lib/store.svelte'
  import type { TargetOverrides } from '../lib/targets'

  const computed = $derived(settings.computed?.targets ?? {})
  // svelte-ignore state_referenced_locally
  let o = $state<TargetOverrides>(structuredClone($state.snapshot(settings.overrides)))
  // svelte-ignore state_referenced_locally
  let water = $state<number | undefined>(settings.waterTargetMl ?? undefined)

  const groups: Group[] = ['makro', 'yag', 'vitamin', 'mineral', 'diger']

  function isManual(k: NutrientKey) {
    return k in o
  }

  function toggle(k: NutrientKey) {
    if (isManual(k)) delete o[k]
    else o[k] = { ...(computed[k] ?? {}) }
  }

  function setVal(k: NutrientKey, which: 'min' | 'max', ev: Event) {
    const raw = (ev.target as HTMLInputElement).value.replace(',', '.')
    const x = parseFloat(raw)
    o[k] = { ...o[k], [which]: Number.isFinite(x) ? x : undefined }
  }

  async function save() {
    await settings.saveOverrides($state.snapshot(o))
    await settings.saveWaterTarget(water && water > 0 ? water : null)
    closeSheet()
  }
</script>

<Sheet title="Günlük hedefler">
  {#snippet action()}<button class="link" onclick={save}>Kaydet</button>{/snippet}
  <p class="small muted">
    Hedefler profilinden hesaplanır. Bir besini elle ayarlamak için "Elle"yi aç; "En az" ulaşılacak miktar, "En çok" aşılmaması gereken sınırdır.
  </p>

  <h2>Su</h2>
  <div class="card">
    <label class="nrow">
      <span>İçme suyu (ml) <span class="small muted">· hesaplanan {fmt(settings.computed?.waterMl ?? 2500)}</span></span>
      <input type="number" inputmode="decimal" bind:value={water} placeholder="otomatik" />
    </label>
  </div>

  {#each groups as g (g)}
    <h2>{GROUP_LABELS[g]}</h2>
    <div class="list">
      {#each NUTRIENTS.filter((n) => n.group === g) as n (n.key)}
        {@const c = computed[n.key]}
        {@const m = o[n.key]}
        <div class="item">
          <div class="head">
            <span class="grow">{n.label} <span class="small muted">({n.unit})</span></span>
            <button class="toggle" class:on={isManual(n.key)} onclick={() => toggle(n.key)}>{isManual(n.key) ? 'Elle' : 'Otomatik'}</button>
          </div>
          {#if isManual(n.key)}
            <div class="grid2">
              <label class="field"><span>En az</span><input type="number" inputmode="decimal" step="any" value={m?.min ?? ''} oninput={(e) => setVal(n.key, 'min', e)} /></label>
              <label class="field"><span>En çok</span><input type="number" inputmode="decimal" step="any" value={m?.max ?? ''} oninput={(e) => setVal(n.key, 'max', e)} /></label>
            </div>
          {:else}
            <div class="small muted">
              {#if c?.min === undefined && c?.max === undefined}Hedef yok{/if}
              {#if c?.min !== undefined}En az {fmt(c.min)} {n.unit}{/if}
              {#if c?.min !== undefined && c?.max !== undefined} · {/if}
              {#if c?.max !== undefined}En çok {fmt(c.max)} {n.unit}{/if}
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {/each}
  <button class="btn block" onclick={save}>Kaydet</button>
</Sheet>

<style>
  .item {
    padding: 10px 16px;
  }
  .item + .item {
    border-top: 0.5px solid var(--sep);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }
  .grow {
    flex: 1;
  }
  .toggle {
    border: 0;
    border-radius: 99px;
    padding: 5px 12px;
    font-size: 13px;
    background: var(--card-2);
    color: var(--muted);
  }
  .toggle.on {
    background: var(--accent-weak);
    color: var(--accent);
    font-weight: 600;
  }
  .nrow {
    display: grid;
    grid-template-columns: 1fr 120px;
    gap: 8px;
    align-items: center;
  }
  .field {
    margin-bottom: 0;
  }
</style>
