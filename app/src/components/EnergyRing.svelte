<script lang="ts">
  import { fmt } from '../lib/nutrients'

  let { value, target }: { value: number; target?: number } = $props()

  const r = 52
  const c = 2 * Math.PI * r
  const frac = $derived(target ? Math.min(1, value / target) : 0)
  const over = $derived(target !== undefined && value > target)
  const remaining = $derived(target !== undefined ? target - value : undefined)
</script>

<div class="ring">
  <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">
    <circle cx="60" cy="60" r={r} fill="none" stroke="var(--track)" stroke-width="10" />
    <circle
      cx="60" cy="60" r={r} fill="none"
      stroke={over ? 'var(--warn-ink)' : 'var(--accent)'}
      stroke-width="10" stroke-linecap="round"
      stroke-dasharray="{frac * c} {c}"
      transform="rotate(-90 60 60)"
    />
  </svg>
  <div class="center">
    <div class="big num">{fmt(value)}</div>
    <div class="small muted">kcal</div>
  </div>
</div>
<div class="side">
  {#if remaining !== undefined}
    <div class="small muted">{over ? 'Hedefin üstünde' : 'Kalan'}</div>
    <div class="rem num" class:warn={over}>{fmt(Math.abs(remaining))} kcal</div>
    <div class="small muted">Hedef {fmt(target)} kcal</div>
  {:else}
    <div class="small muted">Hedef yok: profilini doldur</div>
  {/if}
</div>

<style>
  .ring {
    position: relative;
    width: 132px;
    height: 132px;
    flex: none;
  }
  .center {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    text-align: center;
  }
  .big {
    font-size: 26px;
    font-weight: 700;
    line-height: 1.1;
  }
  .side {
    flex: 1;
  }
  .rem {
    font-size: 22px;
    font-weight: 600;
    margin: 2px 0 4px;
  }
</style>
