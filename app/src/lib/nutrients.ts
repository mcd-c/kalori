// Every nutrient the app tracks. Keys match app/public/data/foods.json (tools/build_food_db.py).
export const NUTRIENT_KEYS = [
  'energy', 'protein', 'carbs', 'sugar', 'fiber', 'fat',
  'satFat', 'mufa', 'pufa', 'transFat', 'omega3', 'omega6', 'cholesterol',
  'vitA', 'vitD', 'vitE', 'vitK', 'vitC', 'thiamin', 'riboflavin', 'niacin', 'pantothenic',
  'vitB6', 'biotin', 'folate', 'vitB12', 'choline',
  'calcium', 'iron', 'magnesium', 'phosphorus', 'potassium', 'sodium', 'zinc', 'copper',
  'manganese', 'selenium', 'iodine', 'fluoride',
  'water', 'alcohol', 'caffeine',
] as const

export type NutrientKey = (typeof NUTRIENT_KEYS)[number]
/** Amounts per nutrient; a missing key means the value is unknown, not zero. */
export type Values = Partial<Record<NutrientKey, number>>

export type Group = 'makro' | 'yag' | 'vitamin' | 'mineral' | 'diger'

export interface NutrientDef {
  key: NutrientKey
  label: string
  unit: 'kcal' | 'g' | 'mg' | 'µg'
  group: Group
}

export const GROUP_LABELS: Record<Group, string> = {
  makro: 'Enerji ve makrolar',
  yag: 'Yağ türleri',
  vitamin: 'Vitaminler',
  mineral: 'Mineraller',
  diger: 'Diğer',
}

const d = (key: NutrientKey, label: string, unit: NutrientDef['unit'], group: Group): NutrientDef =>
  ({ key, label, unit, group })

export const NUTRIENTS: NutrientDef[] = [
  d('energy', 'Enerji', 'kcal', 'makro'),
  d('protein', 'Protein', 'g', 'makro'),
  d('carbs', 'Karbonhidrat', 'g', 'makro'),
  d('sugar', 'Şeker', 'g', 'makro'),
  d('fiber', 'Lif', 'g', 'makro'),
  d('fat', 'Yağ', 'g', 'makro'),
  d('satFat', 'Doymuş yağ', 'g', 'yag'),
  d('mufa', 'Tekli doymamış yağ', 'g', 'yag'),
  d('pufa', 'Çoklu doymamış yağ', 'g', 'yag'),
  d('transFat', 'Trans yağ', 'g', 'yag'),
  d('omega3', 'Omega-3', 'g', 'yag'),
  d('omega6', 'Omega-6', 'g', 'yag'),
  d('cholesterol', 'Kolesterol', 'mg', 'yag'),
  d('vitA', 'A vitamini (RAE)', 'µg', 'vitamin'),
  d('vitD', 'D vitamini', 'µg', 'vitamin'),
  d('vitE', 'E vitamini', 'mg', 'vitamin'),
  d('vitK', 'K vitamini', 'µg', 'vitamin'),
  d('vitC', 'C vitamini', 'mg', 'vitamin'),
  d('thiamin', 'B1 (tiamin)', 'mg', 'vitamin'),
  d('riboflavin', 'B2 (riboflavin)', 'mg', 'vitamin'),
  d('niacin', 'B3 (niasin)', 'mg', 'vitamin'),
  d('pantothenic', 'B5 (pantotenik asit)', 'mg', 'vitamin'),
  d('vitB6', 'B6', 'mg', 'vitamin'),
  d('biotin', 'B7 (biyotin)', 'µg', 'vitamin'),
  d('folate', 'B9 (folat, DFE)', 'µg', 'vitamin'),
  d('vitB12', 'B12', 'µg', 'vitamin'),
  d('choline', 'Kolin', 'mg', 'vitamin'),
  d('calcium', 'Kalsiyum', 'mg', 'mineral'),
  d('iron', 'Demir', 'mg', 'mineral'),
  d('magnesium', 'Magnezyum', 'mg', 'mineral'),
  d('phosphorus', 'Fosfor', 'mg', 'mineral'),
  d('potassium', 'Potasyum', 'mg', 'mineral'),
  d('sodium', 'Sodyum', 'mg', 'mineral'),
  d('zinc', 'Çinko', 'mg', 'mineral'),
  d('copper', 'Bakır', 'mg', 'mineral'),
  d('manganese', 'Manganez', 'mg', 'mineral'),
  d('selenium', 'Selenyum', 'µg', 'mineral'),
  d('iodine', 'İyot', 'µg', 'mineral'),
  d('fluoride', 'Florür', 'µg', 'mineral'),
  d('water', 'Su (yiyeceklerden)', 'g', 'diger'),
  d('alcohol', 'Alkol', 'g', 'diger'),
  d('caffeine', 'Kafein', 'mg', 'diger'),
]

export const NUTRIENT_BY_KEY = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n])) as Record<NutrientKey, NutrientDef>

/** Every nutrient at zero: what a fasting day adds. */
export function zeroValues(): Values {
  return Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, 0])) as Values
}

/** Salt on Turkish labels ("Tuz") is sodium × 2.5. */
export const saltToSodiumMg = (saltG: number) => (saltG / 2.5) * 1000
export const sodiumMgToSalt = (sodiumMg: number) => (sodiumMg * 2.5) / 1000

export function fmt(x: number | undefined, unit?: string): string {
  if (x === undefined || Number.isNaN(x)) return '–'
  const abs = Math.abs(x)
  const digits = abs >= 100 || unit === 'kcal' ? 0 : abs >= 10 ? 1 : abs >= 1 ? 1 : 2
  const s = x.toLocaleString('tr-TR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })
  return unit ? `${s} ${unit}` : s
}
