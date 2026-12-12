<script lang="ts">
  import { fmt } from '../lib/nutrients'
  import { status, type Target } from '../lib/targets'

  let { label, value, target, unit, color = 'var(--accent)', incomplete = false }: {
    label: string
    value: number | undefined
    target?: Target
    unit: string
    color?: string
    incomplete?: boolean
  } = $props()

  const st = $derived(status(value, target))
  const goal = $derived(target?.min ?? target?.max)
  const pct = $derived(value !== undefined && goal ? Math.min(100, (value / goal) * 100) : 0)
  const statusText = $derived(
    value === undefined ? 'veri yok' : st === 'high' ? 'üst sınırın üstünde' : st === 'low' ? '' : st === 'ok' && target?.min !== undefined ? 'tamam' : '',
  )
</script>

<div class="meter">
  <div class="top">
    <span class="label">{label}</span>
    <span class="val num">
      {fmt(value)}{#if goal !== undefined}<span class="muted">{` / ${fmt(goal)}`}</span>{/if}
      <span class="muted">{unit}</span>
    </span>
  </div>
  <div class="track" aria-hidden="true">
    <div class="fill" class:high={st === 'high'} style:width="{pct}%" style:background={st === 'high' ? undefined : color}></div>
  </div>
  {#if statusText || incomplete}
    <div class="status small" class:warn={st === 'high'}>
      {#if st === 'high'}<span aria-hidden="true">▲</span>{/if}
      {statusText}{#if incomplete && value !== undefined}{statusText ? ' · ' : ''}bazı yiyeceklerde veri yok{/if}
    </div>
  {/if}
</div>

<style>
  .meter {
    padding: 8px 0;
  }
  .top {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: baseline;
  }
  .label {
    font-size: 15px;
  }
  .val {
    font-size: 14px;
    white-space: nowrap;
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
    border-radius: 99px;
  }
  .fill.high {
    background: var(--warn-ink);
  }
  .status {
    color: var(--muted);
    margin-top: 3px;
  }
  .status.warn {
    color: var(--warn-ink);
  }
</style>
