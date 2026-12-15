import type { Food } from './calc'

const FOLD: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u', é: 'e', è: 'e' }

/** Lowercase the Turkish way (İ→i, I→ı), then fold diacritics so "cilek" finds "Çilek". */
export function norm(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîûéè]/g, (c) => FOLD[c])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim()
}

export interface IndexedFood {
  food: Food
  name: string
  tokens: string[]
  aliases: string[]
}

export function buildIndex(foods: Food[]): IndexedFood[] {
  return foods.map((food) => {
    const name = norm(food.n)
    const aliases = (food.a ?? []).map(norm)
    const extra = [...aliases, norm(food.b ?? '')].join(' ')
    const tokens = Array.from(new Set(`${name} ${extra}`.split(' ').filter(Boolean)))
    return { food, name, tokens, aliases }
  })
}

export interface SearchOptions {
  /** foodId → boost, higher for recent and frequent foods. */
  boost?: Map<string, number>
  limit?: number
}

/** Every query word must start some word of the name, aliases or brand. */
export function search(index: IndexedFood[], query: string, opts: SearchOptions = {}): Food[] {
  const q = norm(query)
  const limit = opts.limit ?? 60
  if (!q) return []
  if (/^\d{8,14}$/.test(q)) return index.filter((x) => x.food.bc === q || x.food.bx?.includes(q)).map((x) => x.food)
  const words = q.split(' ')
  const scored: { food: Food; score: number }[] = []
  for (const x of index) {
    let score = 0
    let ok = true
    for (const w of words) {
      let best = 0
      for (const t of x.tokens) {
        if (t === w) {
          best = 3
          break
        }
        if (t.startsWith(w)) best = Math.max(best, 2)
      }
      if (!best) {
        ok = false
        break
      }
      score += best
    }
    if (!ok) continue
    // Whole-word starts beat partial ones: "süt" ranks "Süt, yağsız" above "Sütlaç",
    // and an exact alias ("pilav") above a longer word that merely starts the same ("Pilavlık bulgur").
    if (x.name === q || x.name.startsWith(q + ' ')) score += 22
    else if (x.aliases.includes(q)) score += 18
    else if (x.name.startsWith(q)) score += 12
    else if (x.name.split(' ')[0].startsWith(words[0])) score += 8
    if (x.food.src === 'custom' || x.food.src === 'recipe') score += 6
    else if (x.food.src === 'dish') score += 3
    else if (x.food.src === 'usda') score += 1
    score += opts.boost?.get(x.food.id) ?? 0
    score -= x.name.length / 40
    scored.push({ food: x.food, score })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((s) => s.food)
}
