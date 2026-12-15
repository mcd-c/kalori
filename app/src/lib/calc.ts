import { NUTRIENT_KEYS, type NutrientKey, type Values } from './nutrients'

export type FoodState = 'raw' | 'cooked' | 'ready'
export type Unit = 'g' | 'ml'
/** usda: basic foods, off: packaged products, dish: Turkish dishes computed from standard recipes. */
export type FoodSource = 'usda' | 'off' | 'dish' | 'custom' | 'recipe'

/** A food as stored in foods.json, or added by the user. Values are per 100 g (or 100 ml when u = 'ml'). */
export interface Food {
  id: string
  n: string
  a?: string[]
  b?: string
  bc?: string
  /** More barcodes of the same product (other pack sizes). */
  bx?: string[]
  s: FoodState
  /** Pair key: raw and cooked versions of the same food share it. */
  p?: string
  /** Yield, cooked weight / raw weight. On a cooked entry: relative to its raw pair. On a raw entry with no cooked pair: typical yield. */
  y?: number
  u: Unit
  /** Density in g/ml, when known. */
  d?: number
  /** One package, in the food's own unit (g or ml). */
  pk?: number
  /** One serving or piece, in the food's own unit. */
  sv?: number
  /** One piece by average weight ("1 adet elma", "1 dilim ekmek"), grams. */
  pc?: number
  /** What a piece is called: "adet (orta boy)", "dilim", "diş", "tane". */
  pcn?: string
  src: FoodSource
  v: Values
  note?: string
  /** Dish only: the standard recipe its values were computed from. */
  rc?: string
  ingredients?: RecipeIngredient[]
  /** Recipe only: weight of the whole cooked dish, grams. */
  totalWeight?: number
}

export interface RecipeIngredient {
  foodId: string
  name: string
  amount: number
  unit: Unit
  weightState: WeightState
  eatenAsId: string
  v: Values
}

/** How the amount was typed: grams, millilitres, packages, servings or pieces. */
export type Measure = Unit | 'pk' | 'sv' | 'pc'
export type CountMeasure = 'pk' | 'sv' | 'pc'

export const isCount = (m: Measure): m is CountMeasure => m === 'pk' || m === 'sv' || m === 'pc'

/** Button label: "Paket", "Porsiyon", or the piece word ("Adet", "Dilim", "Diş"). */
export function measureLabel(food: Food, m: Measure): string {
  if (m === 'pc') {
    const word = (food.pcn ?? 'adet').split(' ')[0]
    return word.charAt(0).toLocaleUpperCase('tr-TR') + word.slice(1)
  }
  return { g: 'g', ml: 'ml', pk: 'Paket', sv: 'Porsiyon' }[m]
}

/** The word used after a count in the diary: "2 adet", "1 dilim", "1 porsiyon". */
export function countWord(food: Food, m: CountMeasure): string {
  return m === 'pk' ? 'paket' : m === 'sv' ? 'porsiyon' : (food.pcn ?? 'adet').split(' ')[0]
}

/** Count of packages, servings or pieces → amount in the food's own unit; g and ml pass through. */
export function measureToAmount(food: Food, measure: Measure, qty: number): { amount: number; unit: Unit } | null {
  if (isCount(measure)) {
    const size = food[measure]
    return size ? { amount: qty * size, unit: food.u } : null
  }
  return { amount: qty, unit: measure }
}

/** What the weight the user typed refers to. 'as' = the food as it is listed (no conversion). */
export type WeightState = 'raw' | 'cooked' | 'as'

export function scale(v: Values, f: number): Values {
  const out: Values = {}
  for (const k of NUTRIENT_KEYS) {
    const x = v[k]
    if (x !== undefined) out[k] = x * f
  }
  return out
}

/** Sum of values. A nutrient missing from some items keeps the known part and is listed in `incomplete`. */
export function sum(list: Values[]): { v: Values; incomplete: Set<NutrientKey> } {
  const v: Values = {}
  const incomplete = new Set<NutrientKey>()
  for (const k of NUTRIENT_KEYS) {
    let total = 0
    let known = 0
    for (const item of list) {
      const x = item[k]
      if (x === undefined) incomplete.add(k)
      else {
        total += x
        known++
      }
    }
    if (known > 0) v[k] = total
  }
  return { v, incomplete }
}

/** Amount expressed in the food's own unit (g or ml), or null when the unit cannot be converted. */
export function toBaseAmount(food: Food, amount: number, unit: Unit): number | null {
  if (unit === food.u) return amount
  if (!food.d) return null
  return unit === 'ml' ? amount * food.d : amount / food.d
}

export function canUseUnit(food: Food, unit: Unit): boolean {
  return unit === food.u || !!food.d
}

/**
 * Nutrients for `amount` of food `eatenAs`, where the weight was taken in state `weightState`.
 * Raw weight of a cooked food is converted with the yield (cooked = raw × y), and the other way round.
 */
export function entryValues(eatenAs: Food, amount: number, unit: Unit, weightState: WeightState): Values | null {
  let base = toBaseAmount(eatenAs, amount, unit)
  if (base === null) return null
  if (weightState !== 'as' && eatenAs.s !== 'ready' && weightState !== eatenAs.s) {
    if (!eatenAs.y) return null
    base = weightState === 'raw' ? base * eatenAs.y : base / eatenAs.y
  }
  return scale(eatenAs.v, base / 100)
}

export interface PrepGroup {
  raw?: Food
  cooked: Food[]
}

/** Raw and cooked versions of a food, so the user can weigh either and pick how it was cooked. */
export function prepGroup(food: Food, all: Iterable<Food>): PrepGroup {
  if (!food.p) {
    if (food.s === 'raw') return { raw: food, cooked: [] }
    if (food.s === 'cooked') return { cooked: [food] }
    return { cooked: [] }
  }
  const g: PrepGroup = { cooked: [] }
  for (const f of all) {
    if (f.p !== food.p) continue
    if (f.s === 'raw') g.raw = f
    else if (f.s === 'cooked') g.cooked.push(f)
  }
  return g
}

/** Which weight states make sense for this food. */
export function weightStates(food: Food, group: PrepGroup): WeightState[] {
  if (food.s === 'ready') return ['as']
  const hasRaw = !!group.raw
  const hasCooked = group.cooked.length > 0
  const rawYield = !!group.raw?.y
  const cookedYield = group.cooked.some((c) => c.y)
  const states: WeightState[] = []
  if (hasRaw || cookedYield) states.push('raw')
  if (hasCooked || rawYield) states.push('cooked')
  return states
}

/** Ways the food can be eaten, given what the weight refers to. */
export function eatenOptions(group: PrepGroup, weightState: WeightState): Food[] {
  if (weightState === 'raw') {
    const opts = group.cooked.filter((c) => c.y)
    return group.raw ? [group.raw, ...opts] : opts
  }
  if (weightState === 'cooked') {
    if (group.cooked.length) return group.cooked
    return group.raw?.y ? [group.raw] : []
  }
  return []
}

/** A recipe becomes a food: per 100 g of the cooked dish, yield = cooked weight / sum of raw ingredient weights. */
export function recipeFood(
  id: string,
  name: string,
  ingredients: RecipeIngredient[],
  totalWeight: number,
): Food {
  const total = sum(ingredients.map((i) => i.v)).v
  const rawGrams = ingredients.reduce((s, i) => s + (i.unit === 'g' ? i.amount : 0), 0)
  return {
    id,
    n: name,
    s: 'cooked',
    u: 'g',
    src: 'recipe',
    v: scale(total, 100 / totalWeight),
    y: rawGrams > 0 ? totalWeight / rawGrams : undefined,
    ingredients,
    totalWeight,
  }
}

export function round(x: number, digits = 1): number {
  const f = 10 ** digits
  return Math.round(x * f) / f
}

export const STATE_LABEL: Record<FoodState, string> = { raw: 'çiğ', cooked: 'pişmiş', ready: 'hazır' }
export const WEIGHT_LABEL: Record<WeightState, string> = { raw: 'Çiğ ağırlık', cooked: 'Pişmiş ağırlık', as: 'Ağırlık' }
