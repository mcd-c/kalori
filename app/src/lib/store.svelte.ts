import type { Component } from 'svelte'
import type { Food } from './calc'
import { db, getKV, setKV, type Entry } from './db'
import { addDays, today } from './date'
import { zeroValues } from './nutrients'
import { buildIndex, type IndexedFood } from './search'
import { applyOverrides, computeTargets, type Profile, type TargetOverrides } from './targets'

interface FoodsFile {
  version: string
  sources: Record<string, string>
  foods: Food[]
}

/** Built-in foods plus the user's own. Raw state: these arrays are large and never mutated in place. */
class FoodStore {
  all = $state.raw<Food[]>([])
  byId = $state.raw(new Map<string, Food>())
  index = $state.raw<IndexedFood[]>([])
  meta = $state.raw<{ version: string; sources: Record<string, string> } | null>(null)
  error = $state<string | null>(null)
  #builtin: Food[] = []

  async load() {
    try {
      const res = await fetch('data/foods.json')
      const file = (await res.json()) as FoodsFile
      this.#builtin = file.foods
      this.meta = { version: file.version, sources: file.sources }
    } catch (e) {
      this.error = `Besin veritabanı yüklenemedi: ${e}`
    }
    await this.refreshCustom()
  }

  async refreshCustom() {
    const custom = await db.foods.toArray()
    this.all = [...custom, ...this.#builtin]
    const byId = new Map(this.all.map((f) => [f.id, f]))
    // Duplicate products were merged into one entry: their old ids still lead to it,
    // so diary entries and recents saved before the merge keep their food.
    for (const f of this.#builtin) {
      for (const code of f.bx ?? []) if (!byId.has(`o${code}`)) byId.set(`o${code}`, f)
    }
    this.byId = byId
    this.index = buildIndex(this.all)
  }

  byBarcode(code: string): Food | undefined {
    return this.all.find((f) => f.bc === code || f.bx?.includes(code))
  }
}

export const foods = new FoodStore()

class Settings {
  profile = $state<Profile | null>(null)
  overrides = $state<TargetOverrides>({})
  waterTargetMl = $state<number | null>(null)
  lastBackup = $state<string | null>(null)
  loaded = $state(false)

  async load() {
    this.profile = await getKV<Profile | null>('profile', null)
    this.overrides = await getKV<TargetOverrides>('overrides', {})
    this.waterTargetMl = await getKV<number | null>('waterTargetMl', null)
    this.lastBackup = await getKV<string | null>('lastBackup', null)
    this.loaded = true
  }

  get computed() {
    return this.profile ? computeTargets(this.profile) : null
  }

  get targets() {
    return applyOverrides(this.computed?.targets ?? {}, this.overrides)
  }

  get water(): number {
    return this.waterTargetMl ?? this.computed?.waterMl ?? 2500
  }

  async saveProfile(p: Profile) {
    this.profile = p
    await setKV('profile', $state.snapshot(p))
  }

  async saveOverrides(o: TargetOverrides) {
    this.overrides = o
    await setKV('overrides', $state.snapshot(o))
  }

  async saveWaterTarget(ml: number | null) {
    this.waterTargetMl = ml
    await setKV('waterTargetMl', ml)
  }

  async markBackup() {
    this.lastBackup = new Date().toISOString()
    await setKV('lastBackup', this.lastBackup)
  }
}

export const settings = new Settings()

/** Bumped after every write, so screens reload what they show. */
export const data = $state({ v: 0 })
export const changed = () => data.v++

/** Foods eaten often and lately rank higher in search. */
class Recents {
  boost = $state.raw(new Map<string, number>())
  list = $state.raw<string[]>([])

  async refresh() {
    const since = addDays(today(), -60)
    const recent = await db.entries.where('date').aboveOrEqual(since).toArray()
    const count = new Map<string, number>()
    const last = new Map<string, number>()
    for (const e of recent) {
      const id = foods.byId.get(e.foodId)?.id ?? e.foodId
      count.set(id, (count.get(id) ?? 0) + 1)
      last.set(id, Math.max(last.get(id) ?? 0, e.ts))
    }
    const week = Date.now() - 7 * 86_400_000
    const boost = new Map<string, number>()
    for (const [id, n] of count) boost.set(id, Math.min(15, n * 1.5) + ((last.get(id) ?? 0) > week ? 5 : 0))
    this.boost = boost
    this.list = [...last.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 30)
  }
}

export const recents = new Recents()

/** Food id of the marker entry that records a fasting day: a logged day with nothing eaten. */
export const FAST_ID = 'fast'

export async function addEntry(e: Omit<Entry, 'id' | 'ts'>) {
  // Eating something ends the fast: drop that day's fasting marker.
  if (e.foodId !== FAST_ID) await db.entries.where('date').equals(e.date).filter((x) => x.foodId === FAST_ID).delete()
  await db.entries.add({ ...e, ts: Date.now() })
  changed()
  void recents.refresh()
}

export async function addFastDay(date: string) {
  await addEntry({
    date, foodId: FAST_ID, eatenAsId: FAST_ID, name: 'Oruç günü', amount: 0, unit: 'g',
    weightState: 'as', detail: 'Hiçbir şey yenmedi · 0 kcal', v: zeroValues(),
  })
}

export async function updateEntry(id: number, e: Partial<Entry>) {
  await db.entries.update(id, e)
  changed()
}

export async function deleteEntry(id: number) {
  await db.entries.delete(id)
  changed()
}

export async function addWater(date: string, deltaMl: number) {
  // One transaction per tap: quick repeated taps queue up instead of overwriting each other.
  await db.transaction('rw', db.water, async () => {
    const row = await db.water.get(date)
    await db.water.put({ date, ml: Math.max(0, (row?.ml ?? 0) + deltaMl) })
  })
  changed()
}

export async function saveFood(f: Food) {
  await db.foods.put($state.snapshot(f) as Food)
  await foods.refreshCustom()
  changed()
}

export async function deleteFood(id: string) {
  await db.foods.delete(id)
  await foods.refreshCustom()
  changed()
}

// Sheets: full-screen panels stacked over the tabs.
export interface SheetSpec {
  id: number
  component: Component<any>
  props: Record<string, unknown>
}

let sheetId = 0
export const nav = $state({ sheets: [] as SheetSpec[] })

export function openSheet<P extends Record<string, unknown>>(component: Component<P>, props: P) {
  nav.sheets.push({ id: ++sheetId, component, props })
}

export function closeSheet(count = 1) {
  nav.sheets.splice(nav.sheets.length - count, count)
}

export function closeAllSheets() {
  nav.sheets.length = 0
}

export function newId(prefix: string) {
  // randomUUID only exists in secure contexts; the dev server on a LAN address is not one.
  const rand = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
  return prefix + rand.replace(/-/g, '').slice(0, 12)
}
