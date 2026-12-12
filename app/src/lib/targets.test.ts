import { describe, expect, it } from 'vitest'
import { ageOn, applyOverrides, bmr, computeTargets, energyPlan, status, type Profile } from './targets'

const man: Profile = {
  sex: 'm', birthDate: '1990-06-15', heightCm: 180, weightKg: 80, activity: 1.55,
  goal: 'maintain', rateKgPerWeek: 0.5, proteinGPerKg: 1.6, fatPct: 30,
}
const on = new Date('2026-12-12T12:00:00')

describe('energy', () => {
  it('computes age from the birth date', () => {
    expect(ageOn('1990-06-15', on)).toBe(36)
    expect(ageOn('1990-12-13', on)).toBe(35)
  })

  it('uses Mifflin-St Jeor', () => {
    // 10*80 + 6.25*180 - 5*36 + 5 = 1750
    expect(bmr(man, 36)).toBeCloseTo(1750)
    expect(bmr({ ...man, sex: 'f' }, 36)).toBeCloseTo(1584)
  })

  it('uses Katch-McArdle when body fat is known', () => {
    // LBM 64 kg -> 370 + 21.6*64 = 1752.4
    expect(bmr({ ...man, bodyFatPct: 20 }, 36)).toBeCloseTo(1752.4)
  })

  it('applies the activity factor and goal', () => {
    const maintain = energyPlan(man, 36)
    expect(maintain.tdee).toBeCloseTo(2712.5)
    const lose = energyPlan({ ...man, goal: 'lose', rateKgPerWeek: 0.5 }, 36)
    expect(lose.target).toBeCloseTo(2712.5 - 550)
  })

  it('never goes below the safe floor', () => {
    const p = energyPlan({ ...man, sex: 'f', weightKg: 45, heightCm: 150, activity: 1.2, goal: 'lose', rateKgPerWeek: 1 }, 36)
    expect(p.target).toBe(1200)
    expect(p.floored).toBe(true)
  })
})

describe('computeTargets', () => {
  const { targets: t, waterMl } = computeTargets(man, on)

  it('splits energy into macros', () => {
    expect(t.protein!.min).toBeCloseTo(128)
    expect(t.fat!.min).toBeCloseTo((2712.5 * 0.3) / 9)
    const kcal = t.protein!.min! * 4 + t.fat!.min! * 9 + t.carbs!.min! * 4
    expect(kcal).toBeCloseTo(2712.5)
    expect(t.fiber!.min).toBeCloseTo(38, 0)
  })

  it('uses sex and age specific reference intakes', () => {
    expect(t.iron!.min).toBe(8)
    expect(t.magnesium!.min).toBe(420)
    const woman = computeTargets({ ...man, sex: 'f' }, on).targets
    expect(woman.iron!.min).toBe(18)
    const older = computeTargets({ ...man, birthDate: '1950-01-01' }, on).targets
    expect(older.vitD!.min).toBe(20)
    expect(older.calcium!.min).toBe(1200)
  })

  it('adds upper limits and the sodium ceiling', () => {
    expect(t.sodium!.max).toBe(2300)
    expect(t.vitA).toEqual({ min: 900, max: 3000 })
    expect(t.magnesium!.max).toBeUndefined()
    expect(waterMl).toBe(3000)
  })
})

describe('overrides and status', () => {
  it('replaces computed values', () => {
    const t = applyOverrides({ energy: { min: 2500 }, sodium: { max: 2300 } }, { energy: { min: 2000 } })
    expect(t.energy!.min).toBe(2000)
    expect(t.sodium!.max).toBe(2300)
  })

  it('reports where an intake stands', () => {
    expect(status(50, { min: 100 })).toBe('low')
    expect(status(150, { min: 100, max: 200 })).toBe('ok')
    expect(status(250, { min: 100, max: 200 })).toBe('high')
    expect(status(undefined, { min: 100 })).toBe('none')
  })
})
