<script lang="ts">
  import Meter from './Meter.svelte'
  import { GROUP_LABELS, NUTRIENTS, fmt, type Group, type NutrientKey, type Values } from '../lib/nutrients'
  import type { Targets } from '../lib/targets'

  let { values, targets = {}, incomplete = new Set(), groups = ['makro', 'yag', 'vitamin', 'mineral', 'diger'], meters = true }: {
    values: Values
    targets?: Targets
    incomplete?: Set<NutrientKey>
    groups?: Group[]
    /** false: plain value rows (a single food), true: progress against daily targets. */
    meters?: boolean
  } = $props()
</script>

{#each groups as g (g)}
  <h2>{GROUP_LABELS[g]}</h2>
  <div class="card">
    {#each NUTRIENTS.filter((n) => n.group === g) as n (n.key)}
      {#if meters}
        <Meter label={n.label} value={values[n.key]} target={targets[n.key]} unit={n.unit} incomplete={incomplete.has(n.key)} />
      {:else}
        <div class="line">
          <span>{n.label}</span>
          <span class="num" class:muted={values[n.key] === undefined}>
            {values[n.key] === undefined ? 'veri yok' : fmt(values[n.key], n.unit)}
          </span>
        </div>
      {/if}
    {/each}
  </div>
{/each}

<style>
  .line {
    display: flex;
    justify-content: space-between;
    padding: 7px 0;
    font-size: 15px;
  }
  .line + .line {
    border-top: 0.5px solid var(--sep);
  }
</style>
