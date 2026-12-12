import { addDays, daysBetween, range } from './date'
import { KCAL_PER_KG } from './targets'

export interface WeightPoint {
  date: string
  kg: number
}

/**
 * Smoothed weight: an exponential moving average over calendar days, so daily water swings
 * do not read as fat gain or loss. Missing days carry the trend forward.
 */
export function weightTrend(weights: WeightPoint[], alpha = 0.1): (WeightPoint & { trend: number })[] {
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date))
  const out: (WeightPoint & { trend: number })[] = []
  let trend: number | undefined
  let last: string | undefined
  for (const w of sorted) {
    if (trend === undefined || last === undefined) trend = w.kg
    else {
      const gap = Math.max(1, daysBetween(last, w.date))
      const a = 1 - (1 - alpha) ** gap
      trend = trend + a * (w.kg - trend)
    }
    last = w.date
    out.push({ ...w, trend })
  }
  return out
}

/** Trend value on a given day: the last trend point on or before it. */
function trendOn(points: { date: string; trend: number }[], day: string): number | undefined {
  let v: number | undefined
  for (const p of points) {
    if (p.date <= day) v = p.trend
    else break
  }
  return v
}

export interface AdaptiveEstimate {
  tdee: number
  avgIntake: number
  trendChangeKg: number
  loggedDays: number
  spanDays: number
}

/**
 * Real daily energy expenditure from what was eaten and how the weight trend moved:
 * TDEE = average intake − (trend change × 7700 kcal/kg) / days.
 * A day counts as logged when it has any entry, fasting days (0 kcal) included.
 * Needs at least `minDays` logged days and weigh-ins near both ends of the window.
 */
export function adaptiveTdee(
  intake: Map<string, number>,
  weights: WeightPoint[],
  end: string,
  windowDays = 28,
  minDays = 14,
): AdaptiveEstimate | null {
  const start = addDays(end, -(windowDays - 1))
  const trend = weightTrend(weights)
  const inWindow = trend.filter((p) => p.date >= start && p.date <= end)
  if (inWindow.length < 2) return null
  const first = inWindow[0].date
  const lastW = inWindow[inWindow.length - 1].date
  if (daysBetween(first, lastW) < minDays) return null
  const days = range(first, lastW).filter((d) => intake.has(d))
  if (days.length < minDays) return null
  const avgIntake = days.reduce((s, d) => s + intake.get(d)!, 0) / days.length
  const t0 = trendOn(trend, first)!
  const t1 = trendOn(trend, lastW)!
  const spanDays = daysBetween(first, lastW)
  const change = t1 - t0
  return {
    tdee: avgIntake - (change * KCAL_PER_KG) / spanDays,
    avgIntake,
    trendChangeKg: change,
    loggedDays: days.length,
    spanDays,
  }
}
