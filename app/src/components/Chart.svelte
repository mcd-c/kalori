<script lang="ts" module>
  import {
    BarController, BarElement, CategoryScale, Chart, Legend, LineController, LineElement,
    LinearScale, PointElement, Tooltip, type ChartConfiguration, type Plugin, type TooltipItem,
  } from 'chart.js'

  Chart.register(BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend)

  export interface Series {
    label: string
    data: (number | null)[]
    /** CSS variable name, e.g. '--c-protein'. */
    color: string
    kind?: 'bar' | 'line' | 'dots'
  }
</script>

<script lang="ts">
  import { onDestroy } from 'svelte'

  let { labels, series, stacked = false, refLine, unit = '', height = 200, ariaLabel }: {
    labels: string[]
    series: Series[]
    stacked?: boolean
    /** A dashed reference line (target), named at its right end. */
    refLine?: { value: number; label: string }
    unit?: string
    height?: number
    ariaLabel: string
  } = $props()

  let canvas: HTMLCanvasElement | undefined = $state()
  let chart: Chart | null = null
  let scheme = $state(matchMedia('(prefers-color-scheme: dark)').matches)
  const mq = matchMedia('(prefers-color-scheme: dark)')
  const onScheme = () => (scheme = mq.matches)
  mq.addEventListener('change', onScheme)
  onDestroy(() => {
    mq.removeEventListener('change', onScheme)
    chart?.destroy()
  })

  const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const num = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: x >= 100 ? 0 : 1 })

  const refPlugin: Plugin = {
    id: 'refLine',
    afterDatasetsDraw(c) {
      const ref = (c.options.plugins as { refLine?: { value: number; label: string } }).refLine
      if (!ref) return
      const y = c.scales.y.getPixelForValue(ref.value)
      const { left, right } = c.chartArea
      const ctx = c.ctx
      ctx.save()
      ctx.strokeStyle = css('--muted')
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(left, y)
      ctx.lineTo(right, y)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = css('--muted')
      ctx.font = '12px -apple-system, system-ui, sans-serif'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'bottom'
      ctx.fillText(`${ref.label} ${num(ref.value)}`, right, y - 3)
      ctx.restore()
    },
  }

  function config(): ChartConfiguration {
    const surface = css('--card')
    const muted = css('--muted')
    const last = series.length - 1
    return {
      type: 'bar',
      data: {
        labels,
        datasets: series.map((s, i) => {
          const color = css(s.color)
          if (s.kind === 'line' || s.kind === 'dots') {
            return {
              type: 'line' as const,
              label: s.label,
              data: s.data,
              borderColor: color,
              backgroundColor: color,
              borderWidth: s.kind === 'dots' ? 0 : 2,
              showLine: s.kind !== 'dots',
              pointRadius: s.kind === 'dots' ? 4 : 0,
              pointHoverRadius: 6,
              pointBorderColor: surface,
              pointBorderWidth: 2,
              spanGaps: true,
              tension: 0.25,
              order: 0,
            }
          }
          return {
            type: 'bar' as const,
            label: s.label,
            data: s.data,
            backgroundColor: color,
            maxBarThickness: 24,
            // 4px rounded data end, square at the baseline; only the top segment of a stack is rounded.
            borderRadius: !stacked || i === last ? { topLeft: 4, topRight: 4 } : 0,
            borderSkipped: 'start' as const,
            borderWidth: stacked ? { top: 2 } : 0,
            borderColor: surface,
            order: 1,
          }
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            stacked,
            grid: { display: false },
            border: { color: css('--axis') },
            ticks: { color: muted, autoSkip: labels.length > 8, maxTicksLimit: labels.length > 8 ? 8 : undefined, maxRotation: 0, font: { size: 10 } },
          },
          y: {
            stacked,
            beginAtZero: !series.every((s) => s.kind === 'line' || s.kind === 'dots'),
            // Leave room above the reference line for its label.
            suggestedMax: refLine ? refLine.value * 1.12 : undefined,
            grid: { color: css('--grid'), lineWidth: 1 },
            border: { display: false },
            ticks: { color: muted, font: { size: 11 }, maxTicksLimit: 5, callback: (v) => num(Number(v)) },
          },
        },
        plugins: {
          legend: {
            display: series.length > 1,
            position: 'top',
            align: 'start',
            labels: { color: muted, usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 10, boxHeight: 10, font: { size: 12 } },
          },
          tooltip: {
            callbacks: {
              label: (item: TooltipItem<'bar'>) => (item.raw === null ? '' : `${item.dataset.label}: ${num(Number(item.raw))} ${unit}`),
            },
          },
          refLine,
        } as never,
      },
      plugins: [refPlugin],
    }
  }

  $effect(() => {
    void scheme
    void labels
    void series
    void refLine
    if (!canvas) return
    chart?.destroy()
    chart = new Chart(canvas, config())
  })
</script>

<div class="chart" style:height="{height}px" role="img" aria-label={ariaLabel}>
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  .chart {
    position: relative;
    width: 100%;
  }
</style>
