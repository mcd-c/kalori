import { describe, expect, it } from 'vitest'
import { adaptiveTdee, weightTrend } from './adaptive'
import { addDays, addYears, dayLabel, monthEnd, monthShort, range, weekStart, yearEnd } from './date'
import { parseLabel } from './labelParser'
import { buildIndex, norm, search } from './search'
import type { Food } from './calc'

describe('date', () => {
  it('handles weeks, months and ranges', () => {
    expect(weekStart('2026-12-12')).toBe('2026-12-07') // Saturday -> Monday
    expect(monthEnd('2026-02-10')).toBe('2026-02-28')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(range('2026-12-30', '2027-01-02')).toHaveLength(4)
    expect(dayLabel('2026-12-11', '2026-12-12')).toBe('Dün')
    expect(yearEnd('2026-12-12')).toBe('2026-12-31')
    expect(addYears('2026-06-01', -1)).toBe('2025-01-01')
    expect(range('2024-01-01', '2024-12-31')).toHaveLength(366)
    expect(monthShort('2026-08-15')).toBe('Ağu')
  })
})

describe('search', () => {
  const foods: Food[] = [
    { id: 'u1', n: 'Çilek', s: 'raw', u: 'g', src: 'usda', v: {} },
    { id: 'u2', n: 'Süzme yoğurt, tam yağlı', a: ['greek yoğurt'], s: 'ready', u: 'g', src: 'usda', v: {} },
    { id: 'u3', n: 'Yoğurt, tam yağlı', s: 'ready', u: 'g', src: 'usda', v: {} },
    { id: 'o1', n: 'Çikolatalı Gofret', b: 'Ülker', bc: '8690504020509', bx: ['8690504020516'], s: 'ready', u: 'g', src: 'off', v: {} },
    { id: 'u4', n: 'Iğdır kayısısı', s: 'raw', u: 'g', src: 'usda', v: {} },
  ]
  const idx = buildIndex(foods)

  it('folds Turkish letters both ways', () => {
    expect(norm('İSTANBUL Iğdır')).toBe('istanbul igdir')
    expect(search(idx, 'cilek')[0].id).toBe('u1')
    expect(search(idx, 'ÇİLEK')[0].id).toBe('u1')
    expect(search(idx, 'igdir')[0].id).toBe('u4')
  })

  it('ranks names that start with the query first', () => {
    expect(search(idx, 'yogurt').map((f) => f.id)).toEqual(['u3', 'u2'])
  })

  it('puts an exact alias match before a longer name that merely starts with the word', () => {
    const idx2 = buildIndex([
      { id: 'o9', n: 'Pilavlık Bulgur', b: 'Göze', s: 'ready', u: 'g', src: 'off', v: {} },
      { id: 'y1', n: 'Pirinç pilavı', a: ['pilav'], s: 'ready', u: 'g', src: 'dish', v: {} },
    ])
    expect(search(idx2, 'pilav')[0].id).toBe('y1')
  })

  it('ranks a whole-word match above a word that only starts the same', () => {
    const idx3 = buildIndex([
      { id: 'y2', n: 'Sütlaç', a: ['tatlı'], s: 'ready', u: 'g', src: 'dish', v: {} },
      { id: 'u9', n: 'Süt, yağsız', s: 'ready', u: 'g', src: 'usda', v: {} },
    ])
    expect(search(idx3, 'süt')[0].id).toBe('u9')
  })

  it('matches aliases, brands and barcodes', () => {
    expect(search(idx, 'greek').map((f) => f.id)).toEqual(['u2'])
    expect(search(idx, 'ulker gof')[0].id).toBe('o1')
    expect(search(idx, '8690504020509')[0].id).toBe('o1')
    expect(search(idx, '8690504020516')[0].id).toBe('o1')
  })
})

describe('weight trend and adaptive TDEE', () => {
  it('smooths daily swings', () => {
    const t = weightTrend([{ date: '2026-01-01', kg: 80 }, { date: '2026-01-02', kg: 82 }])
    expect(t[1].trend).toBeCloseTo(80.2)
  })

  it('recovers expenditure from intake and a falling trend', () => {
    // Eating 2000 kcal while losing 0.5 kg/week steadily -> TDEE ≈ 2000 + 550
    const intake = new Map<string, number>()
    const weights = []
    for (let i = 0; i < 60; i++) {
      const d = addDays('2026-01-01', i)
      intake.set(d, 2000)
      weights.push({ date: d, kg: 80 - (0.5 / 7) * i })
    }
    const est = adaptiveTdee(intake, weights, addDays('2026-01-01', 59))!
    expect(est.loggedDays).toBe(28)
    expect(est.tdee).toBeGreaterThan(2450)
    expect(est.tdee).toBeLessThan(2650)
  })

  it('counts fasting days (0 kcal) as logged', () => {
    const intake = new Map<string, number>()
    const weights = []
    for (let i = 0; i < 28; i++) {
      const d = addDays('2026-01-01', i)
      intake.set(d, i % 7 === 0 ? 0 : 2333) // one fasting day a week: average 2000
      weights.push({ date: d, kg: 80 })
    }
    const est = adaptiveTdee(intake, weights, addDays('2026-01-01', 27))!
    expect(est.loggedDays).toBe(28)
    expect(est.avgIntake).toBeCloseTo(2000, -1)
  })

  it('waits for enough data', () => {
    const intake = new Map([['2026-01-01', 2000]])
    expect(adaptiveTdee(intake, [{ date: '2026-01-01', kg: 80 }], '2026-01-10')).toBeNull()
  })
})

describe('parseLabel', () => {
  it('reads a Turkish nutrition table', () => {
    const text = `Besin Değerleri 100 g için   1 porsiyon (30 g)
Enerji 2271 kJ / 543 kcal   681 kJ / 163 kcal
Yağ 31 g   9,3 g
Doymuş Yağ 15 g   4,5 g
Karbonhidrat 58 g   17 g
Şekerler 35 g   11 g
Lif 2,1 g   0,6 g
Protein 6,5 g   2 g
Tuz 0,30 g   0,09 g`
    const { v, perMl } = parseLabel(text)
    expect(v.energy).toBe(543)
    expect(v.fat).toBe(31)
    expect(v.satFat).toBe(15)
    expect(v.carbs).toBe(58)
    expect(v.sugar).toBe(35)
    expect(v.fiber).toBe(2.1)
    expect(v.protein).toBe(6.5)
    expect(v.sodium).toBeCloseTo(120)
    expect(perMl).toBe(false)
  })

  it('leaves impossible OCR numbers empty', () => {
    const { v, rejected } = parseLabel('Enerji 2271kJ/543kcal\nLif 2149 0,6 g\nProtein 6,5 g 29')
    expect(v.fiber).toBeUndefined()
    expect(rejected).toEqual(['Lif'])
    expect(v.protein).toBe(6.5)
  })

  it('falls back to kJ and notices per 100 ml', () => {
    const { v, perMl } = parseLabel('100 ml için\nEnerji 180 kJ\nKarbonhidrat 10,6 g\nŞeker 10,6 g\nProtein 0 g\nYağ 0 g')
    expect(v.energy).toBeCloseTo(43, 0)
    expect(v.sugar).toBe(10.6)
    expect(perMl).toBe(true)
  })
})
