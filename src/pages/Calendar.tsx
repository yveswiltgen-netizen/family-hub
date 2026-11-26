import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useData } from '../lib/data'
import { addDays, addMonths, fmtLong, monthNames, startOfWeek, todayISO, weekdayNames } from '../lib/dates'
import { byDay, expandEvents, inHoliday, occasionsInRange, timeLabel, type DayItem, type Occurrence } from '../lib/calendar'
import { CATEGORY_LABEL, type Category } from '../lib/types'
import EventDetail from '../components/EventDetail'
import EventForm from '../components/EventForm'
import { Modal, PageHead } from '../components/ui'
import { colourFor, namesFor } from './Home'

type View = 'month' | 'agenda'

export default function CalendarPage() {
  const { data } = useData()
  const today = todayISO()
  const [view, setView] = useState<View>(() => (window.innerWidth < 760 ? 'agenda' : 'month'))
  const [month, setMonth] = useState(today.slice(0, 8) + '01')
  const [person, setPerson] = useState('')
  const [category, setCategory] = useState<'' | Category | 'occasions'>('')
  const [occ, setOcc] = useState<Occurrence | null>(null)
  const [newOn, setNewOn] = useState<string | null>(null)
  const [dayOpen, setDayOpen] = useState<string | null>(null)

  const gridStart = startOfWeek(month)
  const nextMonth = addMonths(month, 1)!
  const gridEnd = addDays(startOfWeek(addDays(nextMonth, -1)), 6)
  const from = view === 'month' ? gridStart : today
  const to = view === 'month' ? gridEnd : addDays(today, 89)

  const events = useMemo(
    () =>
      data.events.filter(
        (e) =>
          (!person || e.event_people.some((p) => p.person_id === person)) &&
          (!category || category === e.category),
      ),
    [data.events, person, category],
  )
  const days = useMemo(
    () => (category === 'occasions' ? new Map<string, DayItem[]>() : byDay(expandEvents(events, data.exceptions, data.holidays, from, to), from, to)),
    [events, data.exceptions, data.holidays, from, to, category],
  )
  const occasions = useMemo(() => {
    if (category && category !== 'occasions') return new Map<string, string[]>()
    const map = new Map<string, string[]>()
    for (const h of occasionsInRange(data.occasions, data.people, from, to)) {
      if (person && h.occasion.person_id && h.occasion.person_id !== person) continue
      if (person && !h.occasion.person_id) continue
      if (!map.has(h.date)) map.set(h.date, [])
      map.get(h.date)!.push(`${h.occasion.emoji ?? ''} ${h.occasion.name}`)
    }
    return map
  }, [data.occasions, data.people, from, to, category, person])

  const household = data.people.filter((p) => p.in_household)

  return (
    <div className="page">
      <PageHead
        title="Calendar"
        action={
          <button className="btn primary" onClick={() => setNewOn(today)}>
            <Plus size={16} /> Event
          </button>
        }
      />
      <div className="toolbar">
        <div className="seg">
          <button className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Month</button>
          <button className={view === 'agenda' ? 'on' : ''} onClick={() => setView('agenda')}>Agenda</button>
        </div>
        <select value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">Everyone</option>
          {household.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          <option value="">All categories</option>
          <option value="occasions">Occasions</option>
          {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {view === 'month' ? (
        <>
          <div className="month-head">
            <h2>{monthNames[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)}</h2>
            <div className="month-nav">
              <button className="icon-btn round" onClick={() => setMonth(addMonths(month, -1)!)} aria-label="Previous month"><ChevronLeft size={18} /></button>
              <button className="btn ghost small" onClick={() => setMonth(today.slice(0, 8) + '01')}>Today</button>
              <button className="icon-btn round" onClick={() => setMonth(nextMonth)} aria-label="Next month"><ChevronRight size={18} /></button>
            </div>
          </div>
          <div className="month">
            {weekdayNames.map((w) => <div key={w} className="wd">{w}</div>)}
            {Array.from({ length: Math.round((Date.parse(gridEnd) - Date.parse(gridStart)) / 864e5) + 1 }, (_, i) => addDays(gridStart, i)).map((d) => {
              const items = days.get(d) ?? []
              const occs = occasions.get(d) ?? []
              const hol = inHoliday(d, data.holidays)
              const outside = d.slice(0, 7) !== month.slice(0, 7)
              const shown = items.slice(0, 3)
              return (
                <div key={d} className={`cell${outside ? ' outside' : ''}${hol ? ' holiday' : ''}`} onClick={() => setDayOpen(d)}>
                  <span className={`num${d === today ? ' today' : ''}`}>{Number(d.slice(8))}</span>
                  {occs.map((o) => <span key={o} className="occ-pill">{o}</span>)}
                  {shown.map(({ occ, dayIndex }) => (
                    <button
                      key={occ.key + dayIndex}
                      className="ev-pill"
                      style={{ borderLeftColor: colourFor(occ, data.people), background: `${colourFor(occ, data.people)}18` }}
                      onClick={(e) => { e.stopPropagation(); setOcc(occ) }}
                      title={occ.event.title}
                    >
                      {!occ.event.all_day && dayIndex === 0 && <b>{occ.event.start_time?.slice(0, 5)} </b>}
                      {occ.event.title}
                    </button>
                  ))}
                  {items.length > 3 && <span className="more-pill">+{items.length - 3} more</span>}
                </div>
              )
            })}
          </div>
          <Legend people={household} />
        </>
      ) : (
        <div className="agenda">
          <p className="muted small">Next 90 days</p>
          {Array.from({ length: 90 }, (_, i) => addDays(today, i)).map((d) => {
            const items = days.get(d) ?? []
            const occs = occasions.get(d) ?? []
            const hol = inHoliday(d, data.holidays)
            const holStart = hol && (hol.start_date === d || d === today)
            if (!items.length && !occs.length && !holStart) return null
            return (
              <div key={d} className="day-block">
                <p className="day-label">{fmtLong(d)}{hol && <span className="hol">{hol.name}</span>}</p>
                <ul className="event-list cards">
                  {occs.map((o) => <li key={o} className="occ-row">{o}</li>)}
                  {items.map(({ occ, dayIndex, dayCount }) => (
                    <li key={occ.key + dayIndex}>
                      <button className="event-row" onClick={() => setOcc(occ)}>
                        <span className="dot" style={{ background: colourFor(occ, data.people) }} />
                        <span className="event-text">
                          <span className="event-title">{occ.event.title}</span>
                          <span className="event-time">{timeLabel(occ, dayIndex, dayCount)} · {CATEGORY_LABEL[occ.event.category]}</span>
                        </span>
                        <span className="who">{namesFor(occ, data.people)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}

      {dayOpen && (
        <Modal title={fmtLong(dayOpen)} onClose={() => setDayOpen(null)}>
          <ul className="event-list cards">
            {(occasions.get(dayOpen) ?? []).map((o) => <li key={o} className="occ-row">{o}</li>)}
            {(days.get(dayOpen) ?? []).map(({ occ, dayIndex, dayCount }) => (
              <li key={occ.key + dayIndex}>
                <button className="event-row" onClick={() => { setDayOpen(null); setOcc(occ) }}>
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
          {inHoliday(dayOpen, data.holidays) && <p className="muted small">{inHoliday(dayOpen, data.holidays)!.name}</p>}
          <div className="actions">
            <button className="btn primary" onClick={() => { setNewOn(dayOpen); setDayOpen(null) }}>
              <Plus size={16} /> Add event on this day
            </button>
          </div>
        </Modal>
      )}
      {occ && <EventDetail occ={occ} onClose={() => setOcc(null)} />}
      {newOn && <EventForm defaultDate={newOn} onClose={() => setNewOn(null)} />}
    </div>
  )
}

function Legend({ people }: { people: { id: string; name: string; colour: string }[] }) {
  return (
    <div className="legend">
      {people.map((p) => (
        <span key={p.id}><span className="dot" style={{ background: p.colour }} />{p.name}</span>
      ))}
      <span><span className="dot" style={{ background: '#6b7a74' }} />Several people</span>
      <span><span className="swatch holiday" />School holidays</span>
    </div>
  )
}

