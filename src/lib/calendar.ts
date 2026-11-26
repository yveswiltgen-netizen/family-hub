import { addDays, addMonths, diffDays, easter, safeDate, todayISO } from './dates'
import type { EventException, EventRow, Occasion, Person, SchoolHoliday } from './types'

export interface Occurrence {
  key: string
  event: EventRow
  date: string // first day of this occurrence
  endDate: string
}

export interface DayItem {
  occ: Occurrence
  dayIndex: number // 0-based day within a multi-day occurrence
  dayCount: number
}

export function inHoliday(date: string, holidays: SchoolHoliday[]): SchoolHoliday | undefined {
  return holidays.find((h) => date >= h.start_date && date <= h.end_date)
}

function nextStart(start: string, rec: EventRow['recurrence'], n: number): string | null {
  switch (rec) {
    case 'weekly':
      return addDays(start, 7 * n)
    case 'biweekly':
      return addDays(start, 14 * n)
    case 'monthly':
      return addMonths(start, n)
    case 'yearly':
      return addMonths(start, 12 * n)
    default:
      return n === 0 ? start : null
  }
}

/** All occurrences that overlap [from, to] */
export function expandEvents(
  events: EventRow[],
  exceptions: EventException[],
  holidays: SchoolHoliday[],
  from: string,
  to: string,
): Occurrence[] {
  const skipped = new Set(exceptions.map((x) => `${x.event_id}:${x.occurrence_date}`))
  const out: Occurrence[] = []
  for (const ev of events) {
    const span = diffDays(ev.end_date, ev.start_date)
    const until = ev.repeat_until && ev.repeat_until < to ? ev.repeat_until : to
    if (ev.recurrence === 'none') {
      if (ev.start_date <= to && ev.end_date >= from) {
        out.push({ key: `${ev.id}:${ev.start_date}`, event: ev, date: ev.start_date, endDate: ev.end_date })
      }
      continue
    }
    // Jump close to the window instead of walking from a start date years ago
    let n = 0
    if (ev.recurrence === 'weekly' || ev.recurrence === 'biweekly') {
      const step = ev.recurrence === 'weekly' ? 7 : 14
      const gap = diffDays(from, ev.start_date) - span
      if (gap > 0) n = Math.floor(gap / step)
    }
    for (let guard = 0; guard < 2000; guard++, n++) {
      const d = nextStart(ev.start_date, ev.recurrence, n)
      if (d === null) {
        if (ev.recurrence === 'monthly' || ev.recurrence === 'yearly') continue // e.g. 31st in a short month
        break
      }
      if (d > until) break
      const end = addDays(d, span)
      if (end < from) continue
      if (skipped.has(`${ev.id}:${d}`)) continue
      if (ev.skip_school_holidays && inHoliday(d, holidays)) continue
      out.push({ key: `${ev.id}:${d}`, event: ev, date: d, endDate: end })
    }
  }
  return out.sort(compareOcc)
}

function compareOcc(a: Occurrence, b: Occurrence): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  if (a.event.all_day !== b.event.all_day) return a.event.all_day ? -1 : 1
  return (a.event.start_time ?? '').localeCompare(b.event.start_time ?? '')
}

/** Items per day for a date range, splitting multi-day occurrences */
export function byDay(occs: Occurrence[], from: string, to: string): Map<string, DayItem[]> {
  const map = new Map<string, DayItem[]>()
  for (const occ of occs) {
    const count = diffDays(occ.endDate, occ.date) + 1
    for (let i = 0; i < count; i++) {
      const d = addDays(occ.date, i)
      if (d < from || d > to) continue
      if (!map.has(d)) map.set(d, [])
      map.get(d)!.push({ occ, dayIndex: i, dayCount: count })
    }
  }
  for (const items of map.values()) {
    items.sort((a, b) => {
      const aAll = a.occ.event.all_day || a.dayCount > 1
      const bAll = b.occ.event.all_day || b.dayCount > 1
      if (aAll !== bAll) return aAll ? -1 : 1
      return (a.occ.event.start_time ?? '').localeCompare(b.occ.event.start_time ?? '')
    })
  }
  return map
}

export function occasionDate(o: Occasion, year: number, people: Person[]): string | null {
  if (o.rule === 'fixed' && o.month && o.day) return safeDate(year, o.month, o.day)
  if (o.rule === 'easter_offset' && o.easter_offset !== null) return addDays(easter(year), o.easter_offset)
  if (o.rule === 'person_birthday') {
    const p = people.find((x) => x.id === o.person_id)
    if (p?.birth_month && p.birth_day) return safeDate(year, p.birth_month, p.birth_day)
  }
  return null
}

export function nextOccasionDate(o: Occasion, people: Person[], from = todayISO()): string | null {
  const y = Number(from.slice(0, 4))
  const d = occasionDate(o, y, people)
  if (d && d >= from) return d
  return occasionDate(o, y + 1, people)
}

export interface OccasionHit {
  occasion: Occasion
  date: string
}

export function occasionsInRange(occasions: Occasion[], people: Person[], from: string, to: string): OccasionHit[] {
  const out: OccasionHit[] = []
  const y1 = Number(from.slice(0, 4))
  const y2 = Number(to.slice(0, 4))
  for (const o of occasions) {
    if (!o.active) continue
    for (let y = y1; y <= y2; y++) {
      const d = occasionDate(o, y, people)
      if (d && d >= from && d <= to) out.push({ occasion: o, date: d })
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1))
}

export function timeLabel(occ: Occurrence, dayIndex = 0, dayCount = 1): string {
  const ev = occ.event
  if (ev.all_day || dayCount > 1) {
    if (dayCount > 1) return `All day · day ${dayIndex + 1} of ${dayCount}`
    return 'All day'
  }
  const s = ev.start_time?.slice(0, 5) ?? ''
  const e = ev.end_time?.slice(0, 5)
  return e && e !== s ? `${s}-${e}` : s
}
