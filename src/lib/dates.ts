// All calendar dates are handled as ISO strings (YYYY-MM-DD) and computed in UTC,
// so the browser's time zone can never shift a day.

const DAY = 86_400_000

export function todayISO(): string {
  // Today in Luxembourg, whatever the device's time zone
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Luxembourg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  return parts // en-CA gives YYYY-MM-DD
}

export function toDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function addDays(iso: string, n: number): string {
  return toISO(new Date(toDate(iso).getTime() + n * DAY))
}

export function diffDays(a: string, b: string): number {
  return Math.round((toDate(a).getTime() - toDate(b).getTime()) / DAY)
}

export function weekday(iso: string): number {
  // 0 = Monday … 6 = Sunday
  return (toDate(iso).getUTCDay() + 6) % 7
}

export function startOfWeek(iso: string): string {
  return addDays(iso, -weekday(iso))
}

export function isValidDate(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function makeISO(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function addMonths(iso: string, n: number): string | null {
  const [y, m, d] = iso.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return isValidDate(ny, nm, d) ? makeISO(ny, nm, d) : null
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const weekdayNames = WEEKDAYS_SHORT
export const monthNames = MONTHS
export const monthShort = MONTHS_SHORT

/** 26/11/2026 */
export function fmt(iso: string | null | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

/** Thursday 26/11/2026 */
export function fmtLong(iso: string): string {
  return `${WEEKDAYS[weekday(iso)]} ${fmt(iso)}`
}

/** Thu 26 Nov */
export function fmtShort(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${WEEKDAYS_SHORT[weekday(iso)]} ${d} ${MONTHS_SHORT[m - 1]}`
}

export function fmtTime(t: string | null): string {
  return t ? t.slice(0, 5) : ''
}

export function relativeDay(iso: string, today = todayISO()): string {
  const n = diffDays(iso, today)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (n > 1 && n < 7) return WEEKDAYS[weekday(iso)]
  return fmtShort(iso)
}

export function daysUntilLabel(n: number): string {
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  return `in ${n} d`
}

// Easter Sunday (Gregorian), same algorithm as the database
export function easter(y: number): string {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return makeISO(y, month, day)
}

/** 29/02 falls back to 28/02 in non-leap years */
export function safeDate(y: number, m: number, d: number): string {
  if (m === 2 && d === 29 && !isValidDate(y, 2, 29)) return makeISO(y, 2, 28)
  return makeISO(y, m, d)
}
