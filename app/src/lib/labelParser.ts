import { norm } from './search'
import { saltToSodiumMg, type Values } from './nutrients'

/**
 * Reads a nutrition facts table from OCR text (or text copied with iOS Live Text).
 * Takes the first number on each row, which on Turkish and EU labels is the per-100 g/ml column.
 */
export interface ParsedLabel {
  v: Values
  /** Per 100 ml rather than 100 g, when the label says so. */
  perMl: boolean
  found: string[]
  /** Rows whose number cannot be right (more than 100 g in 100 g): left empty for the user to fill. */
  rejected: string[]
}

const NUM = String.raw`(\d+(?:[.,]\d+)?)`

interface Rule {
  key: keyof Values | 'salt'
  label: string
  match: RegExp
  exclude?: RegExp
}

const RULES: Rule[] = [
  { key: 'satFat', label: 'Doymuş yağ', match: /\b(doymus|saturat|saturates)/ },
  { key: 'transFat', label: 'Trans yağ', match: /\btrans\b/ },
  { key: 'fat', label: 'Yağ', match: /\b(yag|fat|toplam yag)\b/, exclude: /doymus|saturat|trans|tekli|coklu|mono|poly/ },
  { key: 'sugar', label: 'Şeker', match: /\b(seker|sugar)/, exclude: /ilave|added|alkol/ },
  { key: 'carbs', label: 'Karbonhidrat', match: /\b(karbonhidrat|carbohydrate)/ },
  { key: 'fiber', label: 'Lif', match: /\b(lif|posa|fibre|fiber)\b/ },
  { key: 'protein', label: 'Protein', match: /\bprotein/ },
  { key: 'salt', label: 'Tuz', match: /\b(tuz|salt)\b/ },
  { key: 'sodium', label: 'Sodyum', match: /\b(sodyum|sodium)\b/ },
]

function toNumber(s: string): number {
  return parseFloat(s.replace(',', '.'))
}

/** OCR often reads 0 as o/O and the gram sign as 9 glued to the number ("31 9"). */
function cleanLine(line: string): string {
  return line
    .replace(/(?<=\d)[oO](?=\d|\b)/g, '0')
    .replace(/(?<=\s)[oO](?=[.,]\d)/g, '0')
}

export function parseLabel(text: string): ParsedLabel {
  const lines = text.split(/\r?\n/).map(cleanLine)
  const v: Values = {}
  const found: string[] = []
  const rejected: string[] = []
  const all = norm(text)
  const perMl = /100\s*ml/.test(all) && !/100\s*g\b/.test(all)

  // Energy: prefer an explicit kcal figure, else kJ / 4.184.
  const kcal = text.match(new RegExp(`${NUM}\\s*kcal`, 'i'))
  const kj = text.match(new RegExp(`${NUM}\\s*kj`, 'i'))
  if (kcal) v.energy = toNumber(kcal[1])
  else if (kj) v.energy = toNumber(kj[1]) / 4.184
  if (v.energy !== undefined && v.energy > 900) {
    delete v.energy
    rejected.push('Enerji')
  }
  if (v.energy !== undefined) found.push('Enerji')

  let salt: number | undefined
  for (const line of lines) {
    const n = norm(line)
    for (const r of RULES) {
      if (!r.match.test(n) || r.exclude?.test(n)) continue
      if (r.key === 'salt' ? salt !== undefined : v[r.key as keyof Values] !== undefined) continue
      const after = line.slice(Math.max(0, line.search(/\d/)))
      const m = after.match(new RegExp(NUM))
      if (!m) continue
      let x = toNumber(m[1])
      if (r.key === 'sodium' && /\bmg\b/i.test(after)) x = x / 1000
      // OCR merges "2,1 g" into "2149"; no gram value on a per-100 g label can exceed 100.
      if (x > 100) {
        rejected.push(r.label)
        break
      }
      if (r.key === 'salt') salt = x
      else if (r.key === 'sodium') v.sodium = x * 1000
      else v[r.key as keyof Values] = x
      found.push(r.label)
      break
    }
  }
  if (v.sodium === undefined && salt !== undefined) v.sodium = saltToSodiumMg(salt)
  return { v, perMl, found, rejected }
}
