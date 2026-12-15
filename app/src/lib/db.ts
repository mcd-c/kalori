import Dexie, { type Table } from 'dexie'
import type { Food, Unit, WeightState } from './calc'
import type { Values } from './nutrients'

/** One food eaten on a day. Nutrients are copied in, so editing the food later does not rewrite history. */
export interface Entry {
  id?: number
  date: string
  ts: number
  foodId: string
  eatenAsId: string
  name: string
  amount: number
  unit: Unit
  weightState: WeightState
  /** Set when logged as packages or servings; amount then holds the grams/ml they came to. */
  measure?: 'pk' | 'sv' | 'pc'
  count?: number
  detail?: string
  v: Values
}

export interface WaterDay {
  date: string
  ml: number
}

export interface WeightEntry {
  date: string
  kg: number
}

export interface KV {
  key: string
  value: unknown
}

class KaloriDB extends Dexie {
  entries!: Table<Entry, number>
  /** User's own foods and recipes. Built-in foods live in data/foods.json. */
  foods!: Table<Food, string>
  water!: Table<WaterDay, string>
  weights!: Table<WeightEntry, string>
  kv!: Table<KV, string>

  constructor() {
    super('kalori')
    this.version(1).stores({
      entries: '++id, date, foodId',
      foods: 'id, bc',
      water: 'date',
      weights: 'date',
      kv: 'key',
    })
  }
}

export const db = new KaloriDB()

export async function getKV<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return row ? (row.value as T) : fallback
}

export async function setKV(key: string, value: unknown): Promise<void> {
  await db.kv.put({ key, value })
}

export interface Backup {
  app: 'kalori'
  format: 1
  exportedAt: string
  entries: Entry[]
  foods: Food[]
  water: WaterDay[]
  weights: WeightEntry[]
  kv: KV[]
}

export async function exportAll(): Promise<Backup> {
  const [entries, foods, water, weights, kv] = await Promise.all([
    db.entries.toArray(), db.foods.toArray(), db.water.toArray(), db.weights.toArray(), db.kv.toArray(),
  ])
  return { app: 'kalori', format: 1, exportedAt: new Date().toISOString(), entries, foods, water, weights, kv }
}

/** Replaces everything with the backup's contents. */
export async function importAll(b: Backup): Promise<void> {
  if (b.app !== 'kalori' || b.format !== 1) throw new Error('Bu dosya bir Kalori yedeği değil.')
  await db.transaction('rw', [db.entries, db.foods, db.water, db.weights, db.kv], async () => {
    await Promise.all([db.entries.clear(), db.foods.clear(), db.water.clear(), db.weights.clear(), db.kv.clear()])
    await db.entries.bulkAdd(b.entries)
    await db.foods.bulkAdd(b.foods)
    await db.water.bulkAdd(b.water)
    await db.weights.bulkAdd(b.weights)
    await db.kv.bulkAdd(b.kv)
  })
}
