import { describe, expect, it } from 'vitest'
import {
  countWord, entryValues, eatenOptions, measureLabel, measureToAmount, prepGroup, recipeFood, sum, toBaseAmount,
  weightStates, type Food,
} from './calc'

const rawRice: Food = { id: 'u1', n: 'Pirinç, çiğ', s: 'raw', p: 'rice', u: 'g', d: 0.78, src: 'usda', v: { energy: 365, protein: 7.1 } }
const cookedRice: Food = { id: 'u2', n: 'Pirinç, haşlanmış', s: 'cooked', p: 'rice', y: 2.8, u: 'g', src: 'usda', v: { energy: 130, protein: 2.7 } }
const redLentil: Food = { id: 'u3', n: 'Kırmızı mercimek, çiğ', s: 'raw', p: 'rl', y: 2.4, u: 'g', src: 'usda', v: { energy: 358 } }
const milk: Food = { id: 'u4', n: 'Süt', s: 'ready', u: 'g', d: 1.03, src: 'usda', v: { energy: 61, calcium: 113 } }
const cola: Food = { id: 'o1', n: 'Kola', s: 'ready', u: 'ml', d: 1, src: 'off', v: { energy: 42 } }
const all = [rawRice, cookedRice, redLentil, milk, cola]

describe('entryValues', () => {
  it('scales a food weighed as listed', () => {
    expect(entryValues(milk, 200, 'g', 'as')!.energy).toBeCloseTo(122)
  })

  it('converts millilitres with density for gram-based foods', () => {
    // 200 ml milk = 206 g
    expect(entryValues(milk, 200, 'ml', 'as')!.energy).toBeCloseTo(61 * 2.06)
  })

  it('uses label values per 100 ml for drinks', () => {
    expect(entryValues(cola, 330, 'ml', 'as')!.energy).toBeCloseTo(138.6)
  })

  it('uses cooked values directly for cooked weight', () => {
    expect(entryValues(cookedRice, 150, 'g', 'cooked')!.energy).toBeCloseTo(195)
  })

  it('turns raw weight into cooked weight with the yield', () => {
    // 100 g raw rice -> 280 g cooked -> 364 kcal
    expect(entryValues(cookedRice, 100, 'g', 'raw')!.energy).toBeCloseTo(364)
  })

  it('turns cooked weight into raw weight when only the raw entry exists', () => {
    // 240 g cooked red lentils came from 100 g raw
    expect(entryValues(redLentil, 240, 'g', 'cooked')!.energy).toBeCloseTo(358)
  })

  it('refuses a conversion it cannot make', () => {
    expect(entryValues(rawRice, 100, 'g', 'cooked')).toBeNull()
    expect(entryValues({ ...cookedRice, d: undefined }, 100, 'ml', 'cooked')).toBeNull()
  })
})

describe('packages and servings', () => {
  const choc: Food = { id: 'o2', n: 'Çikolata', s: 'ready', u: 'g', pk: 90, sv: 30, src: 'off', v: { energy: 550 } }
  it('turns a count of packages or servings into grams', () => {
    expect(measureToAmount(choc, 'pk', 1)).toEqual({ amount: 90, unit: 'g' })
    expect(measureToAmount(choc, 'sv', 2)).toEqual({ amount: 60, unit: 'g' })
    expect(measureToAmount(choc, 'g', 45)).toEqual({ amount: 45, unit: 'g' })
    expect(measureToAmount(milk, 'pk', 1)).toBeNull()
    expect(entryValues(choc, 90, 'g', 'as')!.energy).toBeCloseTo(495)
  })
  it('turns pieces into grams by average weight', () => {
    const egg: Food = { id: 'u5', n: 'Yumurta', s: 'raw', u: 'g', pc: 50, pcn: 'adet', src: 'usda', v: { energy: 143 } }
    expect(measureToAmount(egg, 'pc', 2)).toEqual({ amount: 100, unit: 'g' })
    expect(measureLabel(egg, 'pc')).toBe('Adet')
    expect(measureLabel({ ...egg, pcn: 'diş' }, 'pc')).toBe('Diş')
    expect(countWord({ ...egg, pcn: 'dilim (kibrit kutusu)' }, 'pc')).toBe('dilim')
  })

  it('keeps drinks in millilitres', () => {
    expect(measureToAmount({ ...cola, pk: 330 }, 'pk', 1)).toEqual({ amount: 330, unit: 'ml' })
  })
})

describe('prep groups', () => {
  it('collects raw and cooked versions by pair key', () => {
    const g = prepGroup(cookedRice, all)
    expect(g.raw?.id).toBe('u1')
    expect(g.cooked.map((c) => c.id)).toEqual(['u2'])
    expect(weightStates(cookedRice, g)).toEqual(['raw', 'cooked'])
    expect(eatenOptions(g, 'raw').map((f) => f.id)).toEqual(['u1', 'u2'])
    expect(eatenOptions(g, 'cooked').map((f) => f.id)).toEqual(['u2'])
  })

  it('offers cooked weight for a raw-only food that has a yield', () => {
    const g = prepGroup(redLentil, all)
    expect(weightStates(redLentil, g)).toEqual(['raw', 'cooked'])
    expect(eatenOptions(g, 'cooked').map((f) => f.id)).toEqual(['u3'])
  })

  it('treats ready foods as weighed as listed', () => {
    expect(weightStates(milk, prepGroup(milk, all))).toEqual(['as'])
  })
})

describe('sum', () => {
  it('flags nutrients unknown for some items', () => {
    const { v, incomplete } = sum([{ energy: 100, iodine: 5 }, { energy: 50 }])
    expect(v.energy).toBe(150)
    expect(v.iodine).toBe(5)
    expect(incomplete.has('iodine')).toBe(true)
    expect(incomplete.has('energy')).toBe(false)
  })
})

describe('recipeFood', () => {
  it('spreads ingredient totals over the cooked weight', () => {
    const r = recipeFood('r1', 'Pilav', [
      { foodId: 'u1', name: 'Pirinç', amount: 200, unit: 'g', weightState: 'raw', eatenAsId: 'u1', v: { energy: 730 } },
      { foodId: 'x', name: 'Tereyağı', amount: 20, unit: 'g', weightState: 'as', eatenAsId: 'x', v: { energy: 143 } },
    ], 600)
    expect(r.v.energy).toBeCloseTo((873 / 600) * 100)
    expect(r.y).toBeCloseTo(600 / 220)
    expect(toBaseAmount(r, 100, 'g')).toBe(100)
  })
})
