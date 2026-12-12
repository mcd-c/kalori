import type { NutrientKey } from './nutrients'

export type Sex = 'm' | 'f'
export type Goal = 'lose' | 'maintain' | 'gain'

export interface Profile {
  sex: Sex
  birthDate: string // YYYY-MM-DD
  heightCm: number
  weightKg: number
  /** Optional; switches BMR to Katch-McArdle. */
  bodyFatPct?: number
  activity: number // multiplier, see ACTIVITY_LEVELS
  goal: Goal
  /** kg per week, positive number; direction comes from goal. */
  rateKgPerWeek: number
  proteinGPerKg: number
  fatPct: number // share of energy from fat, %
}

export const ACTIVITY_LEVELS = [
  { value: 1.2, label: 'Hareketsiz', hint: 'Masa başı, egzersiz yok' },
  { value: 1.375, label: 'Hafif aktif', hint: 'Haftada 1–3 gün hafif egzersiz' },
  { value: 1.55, label: 'Orta aktif', hint: 'Haftada 3–5 gün egzersiz' },
  { value: 1.725, label: 'Çok aktif', hint: 'Haftada 6–7 gün yoğun egzersiz' },
  { value: 1.9, label: 'Aşırı aktif', hint: 'Fiziksel iş + günlük antrenman' },
]

export const DEFAULT_PROFILE: Profile = {
  sex: 'm',
  birthDate: '1990-01-01',
  heightCm: 175,
  weightKg: 75,
  activity: 1.375,
  goal: 'maintain',
  rateKgPerWeek: 0.5,
  proteinGPerKg: 1.6,
  fatPct: 30,
}

/** A daily target. min: aim to reach (RDA/AI or goal), max: stay below (upper limit). */
export interface Target {
  min?: number
  max?: number
}
export type Targets = Partial<Record<NutrientKey, Target>>
export type TargetOverrides = Partial<Record<NutrientKey, Target>>

export const KCAL_PER_KG = 7700

export function ageOn(birthDate: string, on: Date = new Date()): number {
  const b = new Date(birthDate + 'T00:00:00')
  let age = on.getFullYear() - b.getFullYear()
  const m = on.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && on.getDate() < b.getDate())) age--
  return age
}

/** Basal metabolic rate, kcal/day: Mifflin-St Jeor, or Katch-McArdle when body fat is known. */
export function bmr(p: Profile, age: number): number {
  if (p.bodyFatPct && p.bodyFatPct > 0 && p.bodyFatPct < 70) {
    const lbm = p.weightKg * (1 - p.bodyFatPct / 100)
    return 370 + 21.6 * lbm
  }
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * age
  return p.sex === 'm' ? base + 5 : base - 161
}

export interface EnergyPlan {
  bmr: number
  tdee: number
  target: number
  /** Daily kcal deficit (negative) or surplus (positive) for the goal. */
  adjustment: number
  /** True when the goal would push intake below the safe floor. */
  floored: boolean
}

export function energyPlan(p: Profile, age: number): EnergyPlan {
  const b = bmr(p, age)
  const tdee = b * p.activity
  const perDay = (p.rateKgPerWeek * KCAL_PER_KG) / 7
  const adjustment = p.goal === 'lose' ? -perDay : p.goal === 'gain' ? perDay : 0
  const floor = p.sex === 'm' ? 1500 : 1200
  let target = tdee + adjustment
  const floored = target < floor
  if (floored) target = floor
  return { bmr: b, tdee, target, adjustment, floored }
}

type ByAge = { upTo: number; m: number; f: number }[]
/** Pick the value for an age from bands sorted by upper age bound. */
const band = (bands: ByAge, age: number, sex: Sex) => {
  const b = bands.find((x) => age <= x.upTo) ?? bands[bands.length - 1]
  return b[sex]
}
const all = (m: number, f: number = m): ByAge => [{ upTo: 200, m, f }]

/**
 * Adult Dietary Reference Intakes (US National Academies): RDA, or AI where no RDA exists.
 * Units match nutrients.ts. Age bands: 19–30, 31–50, 51–70, 70+.
 */
const DRI: Partial<Record<NutrientKey, ByAge>> = {
  vitA: all(900, 700),
  vitC: all(90, 75),
  vitD: [{ upTo: 70, m: 15, f: 15 }, { upTo: 200, m: 20, f: 20 }],
  vitE: all(15),
  vitK: all(120, 90),
  thiamin: all(1.2, 1.1),
  riboflavin: all(1.3, 1.1),
  niacin: all(16, 14),
  pantothenic: all(5),
  vitB6: [{ upTo: 50, m: 1.3, f: 1.3 }, { upTo: 200, m: 1.7, f: 1.5 }],
  biotin: all(30),
  folate: all(400),
  vitB12: all(2.4),
  choline: all(550, 425),
  calcium: [{ upTo: 50, m: 1000, f: 1000 }, { upTo: 70, m: 1000, f: 1200 }, { upTo: 200, m: 1200, f: 1200 }],
  iron: [{ upTo: 50, m: 8, f: 18 }, { upTo: 200, m: 8, f: 8 }],
  magnesium: [{ upTo: 30, m: 400, f: 310 }, { upTo: 200, m: 420, f: 320 }],
  phosphorus: all(700),
  potassium: all(3400, 2600),
  zinc: all(11, 8),
  copper: all(0.9),
  manganese: all(2.3, 1.8),
  selenium: all(55),
  iodine: all(150),
  fluoride: all(4000, 3000),
}

/**
 * Tolerable upper intake levels that apply to total food intake. Limits that apply only to
 * supplements or fortified foods (magnesium, niacin, folate, vitamin E) are left out on purpose,
 * since a food diary would raise false alarms with them.
 */
const UL: Partial<Record<NutrientKey, ByAge>> = {
  vitA: all(3000),
  vitD: all(100),
  vitC: all(2000),
  vitB6: all(100),
  choline: all(3500),
  calcium: [{ upTo: 50, m: 2500, f: 2500 }, { upTo: 200, m: 2000, f: 2000 }],
  iron: all(45),
  phosphorus: [{ upTo: 70, m: 4000, f: 4000 }, { upTo: 200, m: 3000, f: 3000 }],
  zinc: all(40),
  copper: all(10),
  manganese: all(11),
  selenium: all(400),
  iodine: all(1100),
  fluoride: all(10000),
  // Sodium: 2300 mg is the chronic disease risk reduction intake (above it, cut down).
  sodium: all(2300),
  caffeine: all(400),
}

export interface ComputedTargets {
  targets: Targets
  energy: EnergyPlan
  age: number
  waterMl: number
}

export function computeTargets(p: Profile, on: Date = new Date()): ComputedTargets {
  const age = Math.max(19, ageOn(p.birthDate, on))
  const energy = energyPlan(p, age)
  const kcal = energy.target
  const protein = p.proteinGPerKg * p.weightKg
  const fat = (kcal * p.fatPct) / 100 / 9
  const carbs = Math.max(0, (kcal - protein * 4 - fat * 9) / 4)
  const t: Targets = {
    energy: { min: kcal },
    protein: { min: protein },
    fat: { min: fat },
    carbs: { min: carbs },
    fiber: { min: (kcal / 1000) * 14 },
    satFat: { max: (kcal * 0.1) / 9 },
    transFat: { max: (kcal * 0.01) / 9 },
    // Adequate intakes for linoleic (omega-6) and alpha-linolenic (omega-3) acid.
    omega3: { min: p.sex === 'm' ? 1.6 : 1.1 },
    omega6: { min: age <= 50 ? (p.sex === 'm' ? 17 : 12) : p.sex === 'm' ? 14 : 11 },
  }
  for (const [k, bands] of Object.entries(DRI) as [NutrientKey, ByAge][]) {
    t[k] = { ...t[k], min: band(bands, age, p.sex) }
  }
  for (const [k, bands] of Object.entries(UL) as [NutrientKey, ByAge][]) {
    t[k] = { ...t[k], max: band(bands, age, p.sex) }
  }
  // Total water AI is 3.7 L (men) / 2.7 L (women) with ~20% coming from food: the rest is to drink.
  const waterMl = p.sex === 'm' ? 3000 : 2200
  return { targets: t, energy, age, waterMl }
}

/** Manual overrides replace the computed value for that nutrient, min and max separately. */
export function applyOverrides(t: Targets, o: TargetOverrides): Targets {
  const out: Targets = { ...t }
  for (const [k, v] of Object.entries(o) as [NutrientKey, Target][]) {
    out[k] = { ...out[k], ...v }
    if (v.min === undefined && 'min' in v) delete out[k]!.min
    if (v.max === undefined && 'max' in v) delete out[k]!.max
  }
  return out
}

export type Status = 'none' | 'low' | 'ok' | 'high'

/** Where an intake stands against its target. */
export function status(value: number | undefined, t: Target | undefined): Status {
  if (!t || value === undefined) return 'none'
  if (t.max !== undefined && value > t.max) return 'high'
  if (t.min !== undefined && value < t.min) return 'low'
  return 'ok'
}
