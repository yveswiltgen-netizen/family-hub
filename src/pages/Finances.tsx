import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, Printer, Trash2, Check, Undo2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fmt, monthNames, todayISO } from '../lib/dates'
import {
  type CleaningDay, type CleaningStatus, type Expense, type FinanceData, type Recurring,
  STATUS_LABEL, contractMonths, currentMonth, eur, leaveBalance, lines, monthDays, monthPay, round, useFinance,
} from '../lib/finance'
import { Field, Modal, PageHead, Toggle } from '../components/ui'

type Tab = 'overview' | 'expenses' | 'cleaning' | 'settings'
const TABS: [Tab, string][] = [['overview', 'Overview'], ['expenses', 'Expenses'], ['cleaning', 'Cleaning'], ['settings', 'Settings']]

async function run(refresh: () => Promise<void>, p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p
  if (error) { alert(`Could not save: ${error.message}`); return false }
  await refresh()
  return true
}

export default function Finances() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'overview'
  const { data, error, refresh } = useFinance()

  return (
    <div className="page">
      <PageHead title="Finances" sub="Household expenses and the cleaning contract" />
      <div className="seg wrap fin-tabs">
        {TABS.map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setParams({ tab: k })}>{l}</button>
        ))}
      </div>
      {error && <div className="banner error">Could not load: {error}</div>}
      {!data ? <p className="muted">Loading…</p> : (
        <>
          {tab === 'overview' && <Overview f={data} />}
          {tab === 'expenses' && <Expenses f={data} refresh={refresh} />}
          {tab === 'cleaning' && <Cleaning f={data} refresh={refresh} />}
          {tab === 'settings' && <Settings f={data} refresh={refresh} />}
        </>
      )}
    </div>
  )
}

// ---------------- Overview ----------------
function Overview({ f }: { f: FinanceData }) {
  const ym = currentMonth()
  const year = Number(ym.slice(0, 4))
  const [y, setY] = useState(year)
  const all = useMemo(() => lines(f), [f])
  const pay = monthPay(f, ym)
  const today = todayISO()
  const worked = monthDays(f, ym).filter((d) => d.date <= today).length
  const total = monthDays(f, ym).length
  const leave = leaveBalance(f, year)
  const inYear = all.filter((l) => l.date.startsWith(String(y)))
  const ytd = inYear.reduce((s, l) => s + l.amount, 0)
  const thisMonth = all.filter((l) => l.date.startsWith(ym)).reduce((s, l) => s + l.amount, 0)
  const byCat = Object.entries(inYear.reduce<Record<string, number>>((a, l) => ({ ...a, [l.category]: (a[l.category] ?? 0) + l.amount }), {}))
    .sort((a, b) => b[1] - a[1])
  const byMonth = Array.from({ length: 12 }, (_, i) => inYear.filter((l) => Number(l.date.slice(5, 7)) === i + 1).reduce((s, l) => s + l.amount, 0))
  const max = Math.max(...byMonth, 1)
  const years = Array.from(new Set(all.map((l) => Number(l.date.slice(0, 4))))).sort()
  const perYear = years.map((yy) => ({ y: yy, t: all.filter((l) => l.date.startsWith(String(yy))).reduce((s, l) => s + l.amount, 0) }))

  return (
    <div className="fin-grid">
      <section className="card">
        <h2>{monthNames[Number(ym.slice(5)) - 1]} {year}</h2>
        <p className="big">{eur(pay.amount)}</p>
        <p className="muted small">{pay.payment ? `Cleaning paid on ${fmt(pay.payment.paid_on)}` : 'to pay the cleaning lady'} · {worked} of {total} days so far · {pay.hours}h</p>
      </section>
      {leave && (
        <section className="card">
          <h2>Holiday balance {year}</h2>
          <p className="big">{leave.remaining.toFixed(2)}h</p>
          <p className="muted small">{leave.available.toFixed(2)}h available · {leave.taken.toFixed(2)}h taken</p>
        </section>
      )}
      <section className="card span2">
        <div className="card-head">
          <h2>Expenses {y}</h2>
          <YearNav y={y} setY={setY} />
        </div>
        <div className="fin-totals">
          {y === year && <div><p className="big">{eur(thisMonth)}</p><p className="muted small">this month</p></div>}
          <div><p className="big">{eur(ytd)}</p><p className="muted small">{y === year ? 'year to date' : 'whole year'}</p></div>
        </div>
        <div className="bars" aria-label="Spending per month">
          {byMonth.map((v, i) => (
            <div key={i} className="bar-col" title={`${monthNames[i]}: ${eur(v)}`}>
              <div className="bar" style={{ height: `${(v / max) * 100}%` }} />
              <span>{monthNames[i].slice(0, 1)}</span>
            </div>
          ))}
        </div>
        <ul className="plain-list">
          {byCat.map(([c, v]) => <li key={c}><span>{c}</span><span>{eur(v)}</span></li>)}
        </ul>
      </section>
      <section className="card span2">
        <h2>Per year</h2>
        <ul className="plain-list">
          {perYear.map(({ y: yy, t }, i) => {
            const prev = perYear[i - 1]?.t
            const ch = prev ? ((t - prev) / prev) * 100 : null
            return (
              <li key={yy}>
                <span>{yy}{yy === year && <span className="muted small"> to date</span>}</span>
                <span>{eur(t)}{ch !== null && <span className={`muted small ${ch > 0 ? 'warn' : ''}`}> {ch > 0 ? '+' : ''}{ch.toFixed(1)}%</span>}</span>
              </li>
            )
          })}
        </ul>
        <p className="note">Cleaning counts in the month worked, once paid. Unpaid months are left out.</p>
      </section>
    </div>
  )
}

function YearNav({ y, setY }: { y: number; setY: (n: number) => void }) {
  return (
    <div className="month-nav">
      <button className="icon-btn" onClick={() => setY(y - 1)} aria-label="Previous year"><ChevronLeft size={16} /></button>
      <strong>{y}</strong>
      <button className="icon-btn" onClick={() => setY(y + 1)} aria-label="Next year"><ChevronRight size={16} /></button>
    </div>
  )
}

// ---------------- Expenses ----------------
function Expenses({ f, refresh }: { f: FinanceData; refresh: () => Promise<void> }) {
  const [y, setY] = useState(Number(currentMonth().slice(0, 4)))
  const [cat, setCat] = useState('')
  const [edit, setEdit] = useState<Expense | 'new' | null>(null)
  const all = lines(f).filter((l) => l.date.startsWith(String(y)) && (!cat || l.category === cat))
  const cats = Array.from(new Set(lines(f).map((l) => l.category))).sort()
  const total = all.reduce((s, l) => s + l.amount, 0)
  return (
    <>
      <div className="toolbar">
        <YearNav y={y} setY={setY} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>
          {cats.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button className="btn primary" onClick={() => setEdit('new')}><Plus size={16} /> Expense</button>
      </div>
      <p className="muted small">{all.length} entries · {eur(total)}</p>
      <ul className="event-list cards">
        {all.map((l) => (
          <li key={l.key}>
            {l.expense ? (
              <button className="event-row" onClick={() => setEdit(l.expense!)}>
                <span className="event-text"><span className="event-title">{l.category}</span><span className="event-time">{fmt(l.date)}{l.expense.recurring_id && ' · monthly'}{l.expense.notes && ` · ${l.expense.notes}`}</span></span>
                <strong>{eur(l.amount)}</strong>
              </button>
            ) : (
              <Link className="event-row" to="/finances?tab=cleaning">
                <span className="event-text"><span className="event-title">Cleaning, {monthNames[Number(l.payment!.month.slice(5, 7)) - 1]}</span><span className="event-time">Paid on {fmt(l.payment!.paid_on)} · {l.payment!.hours}h</span></span>
                <strong>{eur(l.amount)}</strong>
              </Link>
            )}
          </li>
        ))}
      </ul>
      {edit && <ExpenseForm expense={edit === 'new' ? undefined : edit} cats={cats} refresh={refresh} onClose={() => setEdit(null)} />}
    </>
  )
}

function ExpenseForm({ expense, cats, refresh, onClose }: { expense?: Expense; cats: string[]; refresh: () => Promise<void>; onClose: () => void }) {
  const [date, setDate] = useState(expense?.date ?? todayISO())
  const [category, setCategory] = useState(expense?.category ?? '')
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [ask, setAsk] = useState(false)
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const a = Number(amount.replace(',', '.'))
    if (!category.trim() || !date || !(a >= 0)) return
    const row = { date, category: category.trim(), amount: a, notes: notes.trim() || null }
    if (await run(refresh, expense ? supabase.from('expenses').update(row).eq('id', expense.id) : supabase.from('expenses').insert(row))) onClose()
  }
  return (
    <Modal title={expense ? 'Edit expense' : 'New expense'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Category">
          <input autoFocus list="fin-cats" value={category} onChange={(e) => setCategory(e.target.value)} />
          <datalist id="fin-cats">{cats.filter((c) => c !== 'Cleaning').map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <div className="row2">
          <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label="Amount (€)"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
        </div>
        <Field label="Notes"><input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {ask ? (
          <div className="choice danger">
            <p>Delete this expense? This cannot be undone.{expense?.recurring_id && ' It is a monthly entry: stop the monthly amount in Settings, or it will come back.'}</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>Keep it</button>
              <button type="button" className="btn danger" onClick={async () => { if (await run(refresh, supabase.from('expenses').delete().eq('id', expense!.id))) onClose() }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {expense && <button type="button" className="btn danger-ghost" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</button>}
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}

// ---------------- Cleaning ----------------
function Cleaning({ f, refresh }: { f: FinanceData; refresh: () => Promise<void> }) {
  const [ym, setYm] = useState(currentMonth())
  const [day, setDay] = useState<CleaningDay | 'new' | null>(null)
  const [showPaid, setShowPaid] = useState(false)
  const shift = (n: number) => {
    let [y, m] = ym.split('-').map(Number)
    m += n
    if (m < 1) { m = 12; y-- } else if (m > 12) { m = 1; y++ }
    setYm(`${y}-${String(m).padStart(2, '0')}`)
  }
  const days = monthDays(f, ym)
  const pay = monthPay(f, ym)
  const months = contractMonths(f, ym > currentMonth() ? ym : currentMonth())
  const pays = months.map((m) => monthPay(f, m))
  const unpaid = pays.filter((p) => !p.payment)
  const paid = pays.filter((p) => p.payment)
  const year = Number(currentMonth().slice(0, 4))
  const leaves = [year - 1, year].map((y) => leaveBalance(f, y)).filter(Boolean)
  const holidays = f.days.filter((d) => d.status === 'holiday').sort((a, b) => (a.date < b.date ? 1 : -1))
  const [pFrom] = useState(() => { const m = Number(currentMonth().slice(5)); return `${currentMonth().slice(0, 5)}${String(m % 2 ? m : m - 1).padStart(2, '0')}` })

  async function markPaid(p: ReturnType<typeof monthPay>) {
    await run(refresh, supabase.from('cleaning_payments').insert({ month: `${p.month}-01`, hours: p.hours, amount: p.amount, paid_on: todayISO() }))
  }

  return (
    <div className="fin-grid">
      <section className="card span2">
        <div className="card-head">
          <div className="month-nav">
            <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
            <strong>{monthNames[Number(ym.slice(5)) - 1]} {ym.slice(0, 4)}</strong>
            <button className="icon-btn" onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={16} /></button>
          </div>
          <Link className="btn ghost small" to={`/finances/fiche?from=${pFrom}`}><Printer size={14} /> Fiche de travail</Link>
        </div>
        <ul className="event-list">
          {days.map((d) => (
            <li key={d.date}>
              <button className="event-row" onClick={() => setDay(d)}>
                <span className="event-text">
                  <span className="event-title">{fmt(d.date)}</span>
                  <span className="event-time">{d.hours}h · {eur(d.amount)}{d.holidayName && ` · ${d.holidayName}`}</span>
                </span>
                <span className={`status s-${d.status}`}>{STATUS_LABEL[d.status]}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="actions spread">
          <span className="muted small">{pay.days} days worked · {pay.hours}h · <strong>{eur(pay.amount)}</strong>{pay.payment && ` · paid ${fmt(pay.payment.paid_on)}`}</span>
          <button className="link-btn" onClick={() => setDay('new')}><Plus size={14} /> Extra day</button>
        </div>
      </section>

      <section className="card">
        <h2>Payments</h2>
        <ul className="plain-list">
          {unpaid.map((p) => (
            <li key={p.month}>
              <span>{monthNames[Number(p.month.slice(5)) - 1]} {p.month.slice(0, 4)}<span className="muted small"> · {p.hours}h · {eur(p.amount)}</span></span>
              <button className="btn primary small" onClick={() => markPaid(p)}><Check size={14} /> Paid today</button>
            </li>
          ))}
          {(showPaid ? paid : paid.slice(0, 3)).map((p) => (
            <li key={p.month}>
              <span>{monthNames[Number(p.month.slice(5)) - 1]} {p.month.slice(0, 4)}<span className="muted small"> · {eur(p.payment!.amount)} · paid {fmt(p.payment!.paid_on)}</span></span>
              <button className="icon-btn" title="Mark unpaid" onClick={() => {
                if (confirm(`Mark ${monthNames[Number(p.month.slice(5)) - 1]} as not paid?`)) run(refresh, supabase.from('cleaning_payments').delete().eq('month', `${p.month}-01`))
              }}><Undo2 size={14} /></button>
            </li>
          ))}
        </ul>
        {paid.length > 3 && <button className="link-btn" onClick={() => setShowPaid(!showPaid)}>{showPaid ? 'Show less' : `All ${paid.length} paid months`}</button>}
      </section>

      <section className="card">
        <h2>Holidays</h2>
        <ul className="plain-list">
          {leaves.map((l) => (
            <li key={l!.year}>
              <span>{l!.year}<span className="muted small"> · {l!.accrued.toFixed(2)}h earned{l!.carried ? ` + ${l!.carried.toFixed(2)}h carried` : ''} · {l!.taken.toFixed(2)}h taken</span></span>
              <strong>{l!.remaining.toFixed(2)}h</strong>
            </li>
          ))}
        </ul>
        {holidays.length > 0 && <p className="muted small">Taken: {holidays.map((h) => `${fmt(h.date)} (${h.hours}h)`).join(', ')}</p>}
      </section>
      {day && <DayForm f={f} day={day === 'new' ? undefined : day} refresh={refresh} onClose={() => setDay(null)} />}
    </div>
  )
}

function DayForm({ f, day, refresh, onClose }: { f: FinanceData; day?: CleaningDay; refresh: () => Promise<void>; onClose: () => void }) {
  const [date, setDate] = useState(day?.date ?? todayISO())
  const [status, setStatus] = useState<CleaningStatus>(day?.status ?? 'worked')
  const [hours, setHours] = useState(String(day?.hours ?? 3))
  const paid = f.payments.some((p) => p.month === `${date.slice(0, 7)}-01`)
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const h = Number(hours.replace(',', '.'))
    if (!(h >= 0)) return
    if (await run(refresh, supabase.from('cleaning_days').upsert({ date, status, hours: h }))) onClose()
  }
  return (
    <Modal title={day ? fmt(day.date) : 'Extra cleaning day'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        {!day && <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>}
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as CleaningStatus)}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Paid hours" hint="Use 0 for an unpaid absence"><input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
        {paid && <p className="note warn">This month is already marked paid. Changes here do not change the recorded payment.</p>}
        <div className="actions">
          {day?.override && <button type="button" className="btn danger-ghost" onClick={async () => { if (await run(refresh, supabase.from('cleaning_days').delete().eq('date', day.date))) onClose() }}>Back to schedule</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary">Save</button>
        </div>
      </form>
    </Modal>
  )
}

// ---------------- Settings ----------------
const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function Settings({ f, refresh }: { f: FinanceData; refresh: () => Promise<void> }) {
  const s = f.settings
  const [start, setStart] = useState(s?.contract_start ?? '')
  const [weekly, setWeekly] = useState(String(s?.weekly_hours ?? 6))
  const [leaveDays, setLeaveDays] = useState(String(s?.leave_days_per_year ?? 26))
  const [ph, setPh] = useState(s?.pay_public_holidays ?? true)
  const [rate, setRate] = useState({ from: '', value: '' })
  const [sched, setSched] = useState<{ from: string; hours: string[] }>({ from: '', hours: Array(7).fill('') })
  const [rec, setRec] = useState({ category: '', amount: '', from: '' })
  const perMonth = round((Number(leaveDays) * Number(weekly)) / 5 / 12)

  return (
    <div className="fin-grid">
      <section className="card">
        <h2>Contract</h2>
        <form className="form" onSubmit={async (e) => {
          e.preventDefault()
          await run(refresh, supabase.from('cleaning_settings').upsert({ id: 1, contract_start: start, weekly_hours: Number(weekly), leave_days_per_year: Number(leaveDays), pay_public_holidays: ph }))
        }}>
          <Field label="Contract start"><input type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></Field>
          <div className="row2">
            <Field label="Weekly hours"><input inputMode="decimal" value={weekly} onChange={(e) => setWeekly(e.target.value)} /></Field>
            <Field label="Leave days per year"><input inputMode="numeric" value={leaveDays} onChange={(e) => setLeaveDays(e.target.value)} /></Field>
          </div>
          <p className="note">Holiday earned: {(perMonth * 12).toFixed(2)}h per year ({perMonth.toFixed(2)}h per month)</p>
          <Toggle checked={ph} onChange={setPh} label="Pay public holidays that fall on a cleaning day" />
          <div className="actions"><button className="btn primary">Save</button></div>
        </form>
      </section>

      <section className="card">
        <h2>Hourly rate</h2>
        <ul className="plain-list">
          {[...f.rates].reverse().map((r) => (
            <li key={r.from_date}><span>From {fmt(r.from_date)}</span><span>{eur(r.hourly_rate)} <button className="icon-btn" aria-label="Remove" onClick={() => confirm('Remove this rate?') && run(refresh, supabase.from('cleaning_rates').delete().eq('from_date', r.from_date))}><Trash2 size={14} /></button></span></li>
          ))}
        </ul>
        <form className="form inline" onSubmit={async (e) => {
          e.preventDefault()
          if (await run(refresh, supabase.from('cleaning_rates').upsert({ from_date: rate.from, hourly_rate: Number(rate.value.replace(',', '.')) }))) setRate({ from: '', value: '' })
        }}>
          <input type="date" value={rate.from} onChange={(e) => setRate({ ...rate, from: e.target.value })} required />
          <input inputMode="decimal" placeholder="€/h" value={rate.value} onChange={(e) => setRate({ ...rate, value: e.target.value })} required />
          <button className="btn ghost small"><Plus size={14} /> Add</button>
        </form>
      </section>

      <section className="card">
        <h2>Cleaning schedule</h2>
        <ul className="plain-list">
          {[...f.schedules].reverse().map((sc) => (
            <li key={sc.from_date}>
              <span>From {fmt(sc.from_date)}<span className="muted small"> · {Object.entries(sc.hours).filter(([, h]) => Number(h) > 0).map(([d, h]) => `${WD[Number(d)]} ${h}h`).join(', ')}</span></span>
              <button className="icon-btn" aria-label="Remove" onClick={() => confirm('Remove this schedule period?') && run(refresh, supabase.from('cleaning_schedules').delete().eq('from_date', sc.from_date))}><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
        <form className="form" onSubmit={async (e) => {
          e.preventDefault()
          const hours = Object.fromEntries(sched.hours.map((h, i) => [String(i), Number(h.replace(',', '.')) || 0]).filter(([, h]) => Number(h) > 0))
          if (await run(refresh, supabase.from('cleaning_schedules').upsert({ from_date: sched.from, hours }))) setSched({ from: '', hours: Array(7).fill('') })
        }}>
          <Field label="New schedule from"><input type="date" value={sched.from} onChange={(e) => setSched({ ...sched, from: e.target.value })} required /></Field>
          <div className="wd-grid">
            {WD.map((d, i) => (
              <label key={d} className="field"><span className="field-label">{d.slice(0, 3)}</span>
                <input inputMode="decimal" placeholder="0" value={sched.hours[i]} onChange={(e) => { const h = [...sched.hours]; h[i] = e.target.value; setSched({ ...sched, hours: h }) }} />
              </label>
            ))}
          </div>
          <div className="actions"><button className="btn ghost small"><Plus size={14} /> Add period</button></div>
        </form>
      </section>

      <section className="card">
        <h2>Monthly amounts</h2>
        <p className="note">Added automatically on the 1st of each month.</p>
        <ul className="plain-list">
          {f.recurring.map((r: Recurring) => (
            <li key={r.id}>
              <span>{r.category}<span className="muted small"> · {fmt(r.from_date)} to {r.to_date ? fmt(r.to_date) : 'now'}</span></span>
              <span>{eur(r.amount)} {!r.to_date && <button className="btn ghost small" onClick={() => confirm(`Stop the monthly ${r.category} amount from today?`) && run(refresh, supabase.from('expense_recurring').update({ to_date: todayISO() }).eq('id', r.id))}>Stop</button>}</span>
            </li>
          ))}
        </ul>
        <form className="form inline" onSubmit={async (e) => {
          e.preventDefault()
          if (await run(refresh, supabase.from('expense_recurring').insert({ category: rec.category.trim(), amount: Number(rec.amount.replace(',', '.')), from_date: rec.from }).then(async (r) => { if (!r.error) await supabase.rpc('generate_recurring_expenses'); return r }))) setRec({ category: '', amount: '', from: '' })
        }}>
          <input placeholder="Category" value={rec.category} onChange={(e) => setRec({ ...rec, category: e.target.value })} required />
          <input inputMode="decimal" placeholder="€" value={rec.amount} onChange={(e) => setRec({ ...rec, amount: e.target.value })} required />
          <input type="date" value={rec.from} onChange={(e) => setRec({ ...rec, from: e.target.value })} required />
          <button className="btn ghost small"><Plus size={14} /> Add</button>
        </form>
      </section>
    </div>
  )
}
