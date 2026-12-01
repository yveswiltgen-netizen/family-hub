import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { addDays, easter, makeISO, todayISO, weekday } from './dates'

export type CleaningStatus = 'worked' | 'holiday' | 'public_holiday' | 'sick' | 'other'

export interface Expense {
  id: string
  date: string
  category: string
  amount: number
  notes: string | null
  recurring_id: string | null
}
export interface Recurring {
  id: string
  category: string
  amount: number
  day_of_month: number
  from_date: string
  to_date: string | null
}
export interface CleaningSettings {
  contract_start: string
  weekly_hours: number
  leave_days_per_year: number
  pay_public_holidays: boolean
}
export interface Rate { from_date: string; hourly_rate: number }
export interface Schedule { from_date: string; hours: Record<string, number> }
export interface DayOverride { date: string; status: CleaningStatus; hours: number; note: string | null }
export interface Payment { month: string; hours: number; amount: number; paid_on: string }

export interface FinanceData {
  expenses: Expense[]
  recurring: Recurring[]
  settings: CleaningSettings | null
  rates: Rate[]
  schedules: Schedule[]
  days: DayOverride[]
  payments: Payment[]
}

const num = <T extends object>(rows: T[], keys: (keyof T)[]): T[] =>
  rows.map((r) => {
    const o = { ...r }
    for (const k of keys) (o as Record<string, unknown>)[k as string] = Number(o[k])
    return o
  })

export function useFinance() {
  const [data, setData] = useState<FinanceData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const q = (t: string, order?: string) => {
      let s = supabase.from(t).select('*')
      if (order) s = s.order(order)
      return s
    }
    const res = await Promise.all([
      q('expenses', 'date'), q('expense_recurring', 'from_date'), supabase.from('cleaning_settings').select('*').maybeSingle(),
      q('cleaning_rates', 'from_date'), q('cleaning_schedules', 'from_date'), q('cleaning_days', 'date'), q('cleaning_payments', 'month'),
    ])
    const err = res.find((r) => r.error)?.error
    if (err) return setError(err.message)
    setError(null)
    setData({
      expenses: num(res[0].data as Expense[], ['amount']),
      recurring: num(res[1].data as Recurring[], ['amount']),
      settings: res[2].data ? { ...(res[2].data as CleaningSettings), weekly_hours: Number(res[2].data.weekly_hours) } : null,
      rates: num(res[3].data as Rate[], ['hourly_rate']),
      schedules: res[4].data as Schedule[],
      days: num(res[5].data as DayOverride[], ['hours']),
      payments: num(res[6].data as Payment[], ['hours', 'amount']),
    })
  }, [])

  useEffect(() => {
    supabase.rpc('generate_recurring_expenses').then(() => refresh())
  }, [refresh])

  return { data, error, refresh }
}

// ---------- Luxembourg public holidays ----------
const phCache = new Map<number, Map<string, string>>()
export function publicHolidays(year: number): Map<string, string> {
  if (phCache.has(year)) return phCache.get(year)!
  const e = easter(year)
  const m = new Map<string, string>([
    [makeISO(year, 1, 1), 'Nouvel An'],
    [addDays(e, 1), 'Lundi de Pâques'],
    [makeISO(year, 5, 1), 'Fête du Travail'],
    [makeISO(year, 5, 9), "Journée de l'Europe"],
    [addDays(e, 39), 'Ascension'],
    [addDays(e, 50), 'Lundi de Pentecôte'],
    [makeISO(year, 6, 23), 'Fête nationale'],
    [makeISO(year, 8, 15), 'Assomption'],
    [makeISO(year, 11, 1), 'Toussaint'],
    [makeISO(year, 12, 25), 'Noël'],
    [makeISO(year, 12, 26), 'Saint-Étienne'],
  ])
  phCache.set(year, m)
  return m
}

// ---------- Cleaning calculations ----------
const latest = <T extends { from_date: string }>(rows: T[], date: string): T | undefined =>
  rows.filter((r) => r.from_date <= date).sort((a, b) => (a.from_date < b.from_date ? 1 : -1))[0]

export const rateOn = (f: FinanceData, date: string) => latest(f.rates, date)?.hourly_rate ?? 0

export function scheduledHours(f: FinanceData, date: string): number {
  const s = latest(f.schedules, date)
  return Number(s?.hours[String(weekday(date))] ?? 0)
}

export interface CleaningDay {
  date: string
  status: CleaningStatus
  hours: number
  amount: number
  override: boolean
  holidayName?: string
}

export const STATUS_LABEL: Record<CleaningStatus, string> = {
  worked: 'Worked', holiday: 'Holiday', public_holiday: 'Public holiday', sick: 'Sick', other: 'Other',
}
export const STATUS_FR: Record<CleaningStatus, string> = {
  worked: '', holiday: 'Congé', public_holiday: 'Jour férié', sick: 'Maladie', other: 'Absence',
}

/** All cleaning days of a month (YYYY-MM): scheduled days plus any manual entries */
export function monthDays(f: FinanceData, ym: string): CleaningDay[] {
  if (!f.settings) return []
  const [y, m] = ym.split('-').map(Number)
  const overrides = new Map(f.days.map((d) => [d.date, d]))
  const ph = publicHolidays(y)
  const out: CleaningDay[] = []
  for (let d = makeISO(y, m, 1); Number(d.slice(5, 7)) === m; d = addDays(d, 1)) {
    if (d < f.settings.contract_start) continue
    const o = overrides.get(d)
    const sched = scheduledHours(f, d)
    if (o) {
      out.push({ date: d, status: o.status, hours: o.hours, amount: round(o.hours * rateOn(f, d)), override: true, holidayName: ph.get(d) })
    } else if (sched > 0) {
      const isPH = ph.has(d)
      const hours = isPH && !f.settings.pay_public_holidays ? 0 : sched
      out.push({ date: d, status: isPH ? 'public_holiday' : 'worked', hours, amount: round(hours * rateOn(f, d)), override: false, holidayName: ph.get(d) })
    }
  }
  return out
}

export const round = (n: number) => Math.round(n * 100) / 100

export interface MonthPay { month: string; days: number; hours: number; amount: number; payment?: Payment }
export function monthPay(f: FinanceData, ym: string): MonthPay {
  const days = monthDays(f, ym)
  const payment = f.payments.find((p) => p.month === `${ym}-01`)
  return {
    month: ym,
    days: days.filter((d) => d.status === 'worked').length,
    hours: days.reduce((s, d) => s + d.hours, 0),
    amount: round(days.reduce((s, d) => s + d.amount, 0)),
    payment,
  }
}

/** Months from the contract start to the given month, newest first */
export function contractMonths(f: FinanceData, until: string): string[] {
  if (!f.settings) return []
  const out: string[] = []
  let y = Number(f.settings.contract_start.slice(0, 4))
  let m = Number(f.settings.contract_start.slice(5, 7))
  const stop = until.slice(0, 7)
  while (`${y}-${String(m).padStart(2, '0')}` <= stop) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m++
    if (m > 12) { m = 1; y++ }
  }
  return out.reverse()
}

export interface LeaveYear { year: number; months: number; accrued: number; carried: number; available: number; taken: number; remaining: number }
export function leaveBalance(f: FinanceData, year: number): LeaveYear | null {
  if (!f.settings) return null
  const startY = Number(f.settings.contract_start.slice(0, 4))
  if (year < startY) return null
  const perMonth = (f.settings.leave_days_per_year * f.settings.weekly_hours) / 5 / 12
  const months = year === startY ? 13 - Number(f.settings.contract_start.slice(5, 7)) : 12
  const accrued = round(months * perMonth)
  const carried = year > startY ? leaveBalance(f, year - 1)!.remaining : 0
  const taken = f.days.filter((d) => d.status === 'holiday' && d.date.startsWith(String(year))).reduce((s, d) => s + d.hours, 0)
  const available = round(carried + accrued)
  return { year, months, accrued, carried, available, taken, remaining: round(available - taken) }
}

// ---------- Expenses incl. paid cleaning ----------
export interface Line { key: string; date: string; category: string; amount: number; expense?: Expense; payment?: Payment }

/** All counted spending: expenses plus paid cleaning months (dated to the month worked) */
export function lines(f: FinanceData): Line[] {
  const exp: Line[] = f.expenses.map((e) => ({ key: e.id, date: e.date, category: e.category, amount: e.amount, expense: e }))
  const pay: Line[] = f.payments.map((p) => ({ key: `pay-${p.month}`, date: lastDay(p.month), category: 'Cleaning', amount: p.amount, payment: p }))
  return [...exp, ...pay].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

export function lastDay(monthFirst: string): string {
  const [y, m] = monthFirst.split('-').map(Number)
  return addDays(makeISO(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 1), -1)
}

export const eur = (n: number) =>
  '€' + n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const currentMonth = () => todayISO().slice(0, 7)

export const FR_MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
