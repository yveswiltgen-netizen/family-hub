import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useData } from '../lib/data'
import { addDays, diffDays, todayISO } from '../lib/dates'
import { CATEGORY_LABEL, RECURRENCE_LABEL, type Category, type EventRow, type Recurrence } from '../lib/types'
import { Field, Modal, PeoplePicker, Toggle } from './ui'

interface Props {
  onClose: () => void
  event?: EventRow
  /** When set, only this occurrence of a repeating event is changed */
  occurrenceDate?: string
  defaultDate?: string
  defaultTitle?: string
  onSaved?: () => void
}

export default function EventForm({ onClose, event, occurrenceDate, defaultDate, defaultTitle, onSaved }: Props) {
  const { data, refresh } = useData()
  const single = !!(event && occurrenceDate && event.recurrence !== 'none')
  const span = event ? diffDays(event.end_date, event.start_date) : 0
  const start0 = occurrenceDate ?? event?.start_date ?? defaultDate ?? todayISO()

  const [title, setTitle] = useState(event?.title ?? defaultTitle ?? '')
  const [allDay, setAllDay] = useState(event?.all_day ?? false)
  const [startDate, setStartDate] = useState(start0)
  const [endDate, setEndDate] = useState(addDays(start0, span))
  const [startTime, setStartTime] = useState(event?.start_time?.slice(0, 5) ?? '')
  const [endTime, setEndTime] = useState(event?.end_time?.slice(0, 5) ?? '')
  const [category, setCategory] = useState<Category>(event?.category ?? 'activity')
  const [people, setPeople] = useState<string[]>(event?.event_people.map((p) => p.person_id) ?? [])
  const [responsible, setResponsible] = useState(event?.responsible_id ?? '')
  const [recurrence, setRecurrence] = useState<Recurrence>(single ? 'none' : event?.recurrence ?? 'none')
  const [until, setUntil] = useState(event?.repeat_until ?? '')
  const [skipHolidays, setSkipHolidays] = useState(event?.skip_school_holidays ?? false)
  const [partyInvite, setPartyInvite] = useState(event?.party_invite ?? false)
  const [occasion, setOccasion] = useState(event?.occasion_id ?? '')
  const [notes, setNotes] = useState(event?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const household = data.people.filter((p) => p.in_household)
  const others = data.people.filter((p) => !p.in_household)
  const parents = data.people.filter((p) => p.role === 'parent')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    if (!title.trim()) return setErr('Give the event a title.')
    if (endDate < startDate) return setErr('The end date is before the start date.')
    if (!allDay && !startTime) return setErr('Add a start time, or mark it as all day.')
    if (!allDay && endTime && endDate === startDate && endTime < startTime) return setErr('The end time is before the start time.')
    if (recurrence !== 'none' && until && until < startDate) return setErr('"Repeat until" is before the start date.')

    const row = {
      title: title.trim(),
      category,
      start_date: startDate,
      end_date: endDate,
      all_day: allDay,
      start_time: allDay ? null : startTime,
      end_time: allDay || !endTime ? null : endTime,
      recurrence,
      repeat_until: recurrence === 'none' || !until ? null : until,
      skip_school_holidays: recurrence !== 'none' && skipHolidays,
      responsible_id: responsible || null,
      occasion_id: occasion || null,
      party_invite: partyInvite,
      notes: notes.trim() || null,
    }

    setSaving(true)
    let id = event?.id
    if (event && !single) {
      const { error } = await supabase.from('events').update(row).eq('id', event.id)
      if (error) return fail(error.message)
      await supabase.from('event_people').delete().eq('event_id', event.id)
    } else {
      if (single) {
        const { error } = await supabase.from('event_exceptions').insert({ event_id: event!.id, occurrence_date: occurrenceDate })
        if (error) return fail(error.message)
      }
      const { data: ins, error } = await supabase.from('events').insert(row).select('id').single()
      if (error) return fail(error.message)
      id = ins.id
      if (partyInvite && !event) {
        await supabase.from('tasks').insert({
          title: `Buy gift: ${row.title}`,
          due_date: addDays(startDate, -3) < todayISO() ? todayISO() : addDays(startDate, -3),
        })
      }
    }
    if (people.length) {
      const { error } = await supabase.from('event_people').insert(people.map((p) => ({ event_id: id, person_id: p })))
      if (error) return fail(error.message)
    }
    await refresh()
    setSaving(false)
    onSaved?.()
    onClose()
  }

  function fail(msg: string) {
    setSaving(false)
    setErr(`Could not save: ${msg}`)
  }

  return (
    <Modal title={event ? (single ? 'Edit this date only' : 'Edit event') : 'New event'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <Field label="Title">
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Football training" />
        </Field>
        <Toggle checked={allDay} onChange={setAllDay} label="All day" />
        <div className="row2">
          <Field label="Start date">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                const v = e.target.value
                setEndDate(addDays(v, Math.max(0, diffDays(endDate, startDate))))
                setStartDate(v)
              }}
              required
            />
          </Field>
          {!allDay && (
            <Field label="Start time">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </Field>
          )}
        </div>
        <div className="row2">
          <Field label="End date">
            <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
          </Field>
          {!allDay && (
            <Field label="End time" hint="Optional">
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </Field>
          )}
        </div>
        <Field label="Category">
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="People">
          <PeoplePicker people={household} value={people} onChange={setPeople} />
          {others.length > 0 && (
            <details className="more-people">
              <summary>Wider family</summary>
              <PeoplePicker people={others} value={people} onChange={setPeople} />
            </details>
          )}
        </Field>
        <Field label="Driver or responsible">
          <select value={responsible} onChange={(e) => setResponsible(e.target.value)}>
            <option value="">Nobody yet</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
        {!single && (
          <>
            <Field label="Repeats">
              <select value={recurrence} onChange={(e) => setRecurrence(e.target.value as Recurrence)}>
                {Object.entries(RECURRENCE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </Field>
            {recurrence !== 'none' && (
              <>
                <Field label="Repeat until" hint="Leave empty to repeat indefinitely">
                  <input type="date" value={until} min={startDate} onChange={(e) => setUntil(e.target.value)} />
                </Field>
                <Toggle checked={skipHolidays} onChange={setSkipHolidays} label="Pause during school holidays" />
              </>
            )}
          </>
        )}
        {!event && <Toggle checked={partyInvite} onChange={setPartyInvite} label="Party invitation (adds a buy-gift to-do)" />}
        <Field label="Linked occasion">
          <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
            <option value="">None</option>
            {data.occasions.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Notes">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything to remember" />
        </Field>
        {err && <p className="error">{err}</p>}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save event'}</button>
        </div>
      </form>
    </Modal>
  )
}
