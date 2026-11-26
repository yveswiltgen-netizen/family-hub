import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { fmt, monthNames } from '../lib/dates'
import type { Person, Role, SchoolHoliday } from '../lib/types'
import { Field, Modal, PageHead, Toggle } from '../components/ui'
import CalendarFeed from '../components/CalendarFeed'

const ROLE_LABEL: Record<Role, string> = { parent: 'Parent', child: 'Child', family: 'Family' }

export default function Settings() {
  const { data } = useData()
  const [person, setPerson] = useState<Person | 'new' | null>(null)
  const [holiday, setHoliday] = useState<SchoolHoliday | 'new' | null>(null)

  return (
    <div className="page narrow">
      <PageHead title="Settings" sub="People, school holidays and calendar feed" />

      <section className="card">
        <div className="card-head">
          <h2>People</h2>
          <button className="btn ghost small" onClick={() => setPerson('new')}><Plus size={14} /> Person</button>
        </div>
        <p className="muted small">Each person has one colour across the calendar and lists. Birthdays are stored as day and month only.</p>
        <ul className="plain-list">
          {data.people.map((p) => (
            <li key={p.id}>
              <button className="link-row" onClick={() => setPerson(p)}>
                <span className="dot big" style={{ background: p.colour }} />
                <span>
                  <strong>{p.name}</strong>
                  <span className="muted small"> · {ROLE_LABEL[p.role]}{p.in_household ? ', household' : ''}{p.birth_day ? ` · ${p.birth_day} ${monthNames[p.birth_month! - 1]}` : ''}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>School holidays</h2>
          <button className="btn ghost small" onClick={() => setHoliday('new')}><Plus size={14} /> Add</button>
        </div>
        <p className="muted small">Repeating events marked "Pause during school holidays" skip these dates. 2026/2027 dates are from men.public.lu.</p>
        <ul className="plain-list">
          {data.holidays.map((h) => (
            <li key={h.id}>
              <button className="link-row" onClick={() => setHoliday(h)}>
                <span>{h.name}</span>
                <span className="muted small">{h.start_date === h.end_date ? fmt(h.start_date) : `${fmt(h.start_date)} to ${fmt(h.end_date)}`}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <CalendarFeed />

      <section className="card">
        <h2>Conventions</h2>
        <p className="muted small">Week starts Monday · 24-hour time · dates as DD/MM/YYYY · Europe/Luxembourg</p>
      </section>

      {person && <PersonForm person={person === 'new' ? undefined : person} onClose={() => setPerson(null)} />}
      {holiday && <HolidayForm holiday={holiday === 'new' ? undefined : holiday} onClose={() => setHoliday(null)} />}
    </div>
  )
}

function PersonForm({ person, onClose }: { person?: Person; onClose: () => void }) {
  const { data, refresh } = useData()
  const [name, setName] = useState(person?.name ?? '')
  const [role, setRole] = useState<Role>(person?.role ?? 'family')
  const [household, setHousehold] = useState(person?.in_household ?? false)
  const [colour, setColour] = useState(person?.colour ?? '#3f6b5c')
  const [day, setDay] = useState(person?.birth_day ?? 0)
  const [month, setMonth] = useState(person?.birth_month ?? 0)
  const [ask, setAsk] = useState(false)
  const [err, setErr] = useState('')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    if ((day && !month) || (!day && month)) return setErr('Give both day and month, or neither.')
    if (day && month && new Date(Date.UTC(2024, month - 1, day)).getUTCMonth() !== month - 1) return setErr('That date does not exist.')
    const row = { name: name.trim(), role, in_household: household, colour, birth_day: day || null, birth_month: month || null, sort: person?.sort ?? data.people.length + 1 }
    const ok = await mutate(refresh, () => (person ? supabase.from('people').update(row).eq('id', person.id) : supabase.from('people').insert(row)))
    if (ok) onClose()
  }

  return (
    <Modal title={person ? `Edit ${person.name}` : 'New person'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="row2">
          <Field label="Name"><input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Colour"><input type="color" value={colour} onChange={(e) => setColour(e.target.value)} /></Field>
        </div>
        <Field label="Role">
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Toggle checked={household} onChange={setHousehold} label="Lives in our household (shown in calendar filters)" />
        <div className="row2">
          <Field label="Birthday: day">
            <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
              <option value={0}>None</option>
              {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
            </select>
          </Field>
          <Field label="Month">
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              <option value={0}>None</option>
              {monthNames.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </Field>
        </div>
        {err && <p className="error">{err}</p>}
        {ask ? (
          <div className="choice danger">
            <p>Delete {person!.name}? Their birthday and its to-dos go too, and they are removed from events. This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>Keep</button>
              <button type="button" className="btn danger" onClick={async () => {
                if (await mutate(refresh, () => supabase.from('people').delete().eq('id', person!.id))) onClose()
              }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {person && <button type="button" className="btn danger-ghost" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</button>}
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}

function HolidayForm({ holiday, onClose }: { holiday?: SchoolHoliday; onClose: () => void }) {
  const { refresh } = useData()
  const [name, setName] = useState(holiday?.name ?? '')
  const [start, setStart] = useState(holiday?.start_date ?? '')
  const [end, setEnd] = useState(holiday?.end_date ?? '')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !start) return
    const row = { name: name.trim(), start_date: start, end_date: end && end >= start ? end : start }
    const ok = await mutate(refresh, () => (holiday ? supabase.from('school_holidays').update(row).eq('id', holiday.id) : supabase.from('school_holidays').insert(row)))
    if (ok) onClose()
  }
  return (
    <Modal title={holiday ? 'Edit school holiday' : 'New school holiday'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Name"><input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="row2">
          <Field label="First day"><input type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></Field>
          <Field label="Last day"><input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <div className="actions">
          {holiday && (
            <button type="button" className="btn danger-ghost" onClick={async () => {
              if (await mutate(refresh, () => supabase.from('school_holidays').delete().eq('id', holiday.id))) onClose()
            }}><Trash2 size={16} /> Delete</button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary">Save</button>
        </div>
      </form>
    </Modal>
  )
}
