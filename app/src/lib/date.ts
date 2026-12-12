// Dates are local calendar days as 'YYYY-MM-DD' strings.

const pad = (n: number) => String(n).padStart(2, '0')

export function iso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const today = () => iso(new Date())

export function parse(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parse(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000)
}

/** Monday of the week containing s. */
export function weekStart(s: string): string {
  const d = parse(s)
  const dow = (d.getDay() + 6) % 7
  return addDays(s, -dow)
}

export function monthStart(s: string): string {
  return s.slice(0, 8) + '01'
}

export function monthEnd(s: string): string {
  const d = parse(monthStart(s))
  d.setMonth(d.getMonth() + 1)
  d.setDate(0)
  return iso(d)
}

export function addMonths(s: string, n: number): string {
  const d = parse(monthStart(s))
  d.setMonth(d.getMonth() + n)
  return iso(d)
}

export const yearStart = (s: string) => s.slice(0, 4) + '-01-01'
export const yearEnd = (s: string) => s.slice(0, 4) + '-12-31'
export const addYears = (s: string, n: number) => `${Number(s.slice(0, 4)) + n}-01-01`

/** Inclusive list of days from a to b. */
export function range(a: string, b: string): string[] {
  const out: string[] = []
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d)
  return out
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
const DAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']

export function dayLabel(s: string, ref: string = today()): string {
  if (s === ref) return 'Bugün'
  if (s === addDays(ref, -1)) return 'Dün'
  if (s === addDays(ref, 1)) return 'Yarın'
  const d = parse(s)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${DAYS[d.getDay()]}`
}

export function shortDay(s: string): string {
  const d = parse(s)
  return `${DAYS_SHORT[d.getDay()]} ${d.getDate()}`
}

export function monthShort(s: string): string {
  return MONTHS[parse(s).getMonth()].slice(0, 3)
}

export function monthLabel(s: string): string {
  const d = parse(s)
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function rangeLabel(a: string, b: string): string {
  const da = parse(a)
  const db = parse(b)
  if (da.getMonth() === db.getMonth()) return `${da.getDate()}–${db.getDate()} ${MONTHS[db.getMonth()]}`
  return `${da.getDate()} ${MONTHS[da.getMonth()]} – ${db.getDate()} ${MONTHS[db.getMonth()]}`
}
