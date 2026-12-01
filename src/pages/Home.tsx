import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, CircleCheck, Cake, Wrench, AlertCircle, Inbox, Wallet } from 'lucide-react'
import { useData } from '../lib/data'
import { addDays, daysUntilLabel, diffDays, fmt, fmtLong, relativeDay, todayISO } from '../lib/dates'
import { byDay, expandEvents, inHoliday, nextOccasionDate, timeLabel, type Occurrence } from '../lib/calendar'
import EventDetail from '../components/EventDetail'
import { TaskForm, TaskItem } from '../components/Tasks'
import { Empty } from '../components/ui'
import type { Task } from '../lib/types'
import { contractMonths, currentMonth, eur, monthPay, useFinance } from '../lib/finance'
import { monthNames } from '../lib/dates'

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Europe/Luxembourg' }).format(new Date()))
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

export default function Home() {
  const { data, loading } = useData()
  const today = todayISO()
  const to = addDays(today, 6)
  const [occ, setOcc] = useState<Occurrence | null>(null)
  const [task, setTask] = useState<Task | null>(null)
  const { data: fin } = useFinance()
  const due = fin ? contractMonths(fin, currentMonth()).map((m) => monthPay(fin, m)).filter((p) => !p.payment && p.amount > 0).pop() : undefined

  const days = useMemo(() => {
    const occs = expandEvents(data.events, data.exceptions, data.holidays, today, to)
    return byDay(occs, today, to)
  }, [data, today, to])

  const open = data.tasks.filter((t) => !t.done_at)
  const overdue = open.filter((t) => t.due_date && t.due_date < today)
  const dueWeek = open.filter((t) => t.due_date && t.due_date >= today && t.due_date <= to)
  const occasions = data.occasions
    .filter((o) => o.active)
    .map((o) => ({ o, d: nextOccasionDate(o, data.people, today) }))
    .filter((x): x is { o: typeof x.o; d: string } => !!x.d)
    .sort((a, b) => (a.d < b.d ? -1 : 1))
    .slice(0, 4)
  const jobs = data.jobs.filter((j) => diffDays(j.next_due, today) <= 30)
  const inboxCount = data.inbox.filter((i) => !i.processed_at).length
  const holiday = inHoliday(today, data.holidays)

  if (loading) return <div className="page"><p className="muted">Loading…</p></div>

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{greeting()}</h1>
          <p className="sub">{fmtLong(today)}{holiday && ` · ${holiday.name}`}</p>
        </div>
        <div className="head-links">
          {due && (
            <Link to="/finances?tab=cleaning" className="pill-link">
              <Wallet size={16} /> Cleaning {monthNames[Number(due.month.slice(5)) - 1]} <span className="count">{eur(due.amount)}</span>
            </Link>
          )}
          <Link to="/inbox" className="pill-link">
            <Inbox size={16} /> Inbox <span className="count">{inboxCount}</span>
          </Link>
        </div>
      </div>

      <div className="home-grid">
        <section className="card span2">
          <div className="card-head">
            <h2><CalendarDays size={16} /> This week</h2>
            <Link to="/calendar" className="more">Calendar <ArrowRight size={14} /></Link>
          </div>
          {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d) => {
            const items = days.get(d) ?? []
            const hol = inHoliday(d, data.holidays)
            if (!items.length && !(hol && d === today)) return null
            return (
              <div key={d} className="day-block">
                <p className="day-label">{relativeDay(d, today)}{hol && <span className="hol">{hol.name}</span>}</p>
                <ul className="event-list">
                  {items.map(({ occ, dayIndex, dayCount }) => (
                    <li key={occ.key + dayIndex}>
                      <button className="event-row" onClick={() => setOcc(occ)}>
                        <span className="dot" style={{ background: colourFor(occ, data.people) }} />
                        <span className="event-text">
                          <span className="event-title">{occ.event.title}</span>
                          <span className="event-time">{timeLabel(occ, dayIndex, dayCount)}</span>
                        </span>
                        <span className="who">{namesFor(occ, data.people)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
          {days.size === 0 && <Empty icon={<CalendarDays />} title="Nothing planned this week" />}
        </section>

        <section className="card">
          <div className="card-head">
            <h2><CircleCheck size={16} /> Due this week</h2>
            <Link to="/todos" className="more">To-dos <ArrowRight size={14} /></Link>
          </div>
          {dueWeek.length ? (
            <ul className="task-list">{dueWeek.map((t) => <TaskItem key={t.id} task={t} onOpen={setTask} />)}</ul>
          ) : (
            <p className="muted">Nothing due this week.</p>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2><AlertCircle size={16} /> Overdue</h2>
          </div>
          {overdue.length ? (
            <ul className="task-list">{overdue.map((t) => <TaskItem key={t.id} task={t} onOpen={setTask} />)}</ul>
          ) : (
            <p className="muted">Nothing overdue.</p>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2><Cake size={16} /> Coming occasions</h2>
            <Link to="/occasions" className="more">All <ArrowRight size={14} /></Link>
          </div>
          <ul className="plain-list">
            {occasions.map(({ o, d }) => (
              <li key={o.id}>
                <span>{o.emoji} {o.name}<span className="muted small"> · {fmt(d)}</span></span>
                <span className="pill">{daysUntilLabel(diffDays(d, today))}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="card-head">
            <h2><Wrench size={16} /> Household, next 30 days</h2>
            <Link to="/household" className="more">All <ArrowRight size={14} /></Link>
          </div>
          {jobs.length ? (
            <ul className="plain-list">
              {jobs.map((j) => (
                <li key={j.id}>
                  <span>{j.title}</span>
                  <span className={`pill${j.next_due < today ? ' warn' : ''}`}>{fmt(j.next_due)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing due.</p>
          )}
        </section>
      </div>

      {occ && <EventDetail occ={occ} onClose={() => setOcc(null)} />}
      {task && <TaskForm task={task} onClose={() => setTask(null)} />}
    </div>
  )
}

export function colourFor(occ: Occurrence, people: { id: string; colour: string; in_household: boolean }[]): string {
  const ids = occ.event.event_people.map((p) => p.person_id)
  if (ids.length === 1) return people.find((p) => p.id === ids[0])?.colour ?? '#6b7a74'
  return '#6b7a74'
}

export function namesFor(occ: Occurrence, people: { id: string; name: string }[]): string {
  return occ.event.event_people.map((p) => people.find((x) => x.id === p.person_id)?.name).filter(Boolean).join(', ')
}
