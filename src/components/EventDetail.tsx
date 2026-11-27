import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Repeat, Trash2, Users, Car, StickyNote, CalendarDays } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { fmt, fmtLong } from '../lib/dates'
import { timeLabel, type Occurrence } from '../lib/calendar'
import { CATEGORY_LABEL, RECURRENCE_LABEL } from '../lib/types'
import { Modal, PersonChip } from './ui'
import EventForm from './EventForm'

export default function EventDetail({ occ, onClose }: { occ: Occurrence; onClose: () => void }) {
  const { data, refresh } = useData()
  const [edit, setEdit] = useState<null | 'single' | 'series'>(null)
  const [askEdit, setAskEdit] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const ev = occ.event
  const recurring = ev.recurrence !== 'none'
  const people = ev.event_people.map((p) => data.people.find((x) => x.id === p.person_id)).filter(Boolean)
  const driver = data.people.find((p) => p.id === ev.responsible_id)
  const occasion = data.occasions.find((o) => o.id === ev.occasion_id)
  const dayCount = Math.round((Date.parse(occ.endDate) - Date.parse(occ.date)) / 86_400_000) + 1

  if (edit) {
    return <EventForm event={ev} occurrenceDate={edit === 'single' ? occ.date : undefined} onClose={onClose} />
  }

  async function deleteSingle() {
    if (await mutate(refresh, () => supabase.from('event_exceptions').insert({ event_id: ev.id, occurrence_date: occ.date }))) onClose()
  }
  async function deleteAll() {
    if (await mutate(refresh, () => supabase.from('events').delete().eq('id', ev.id))) onClose()
  }

  return (
    <Modal title={ev.title} onClose={onClose}>
      <div className="detail">
        <p className="detail-when">
          <strong>{dayCount > 1 ? `${fmt(occ.date)} to ${fmt(occ.endDate)}` : fmtLong(occ.date)}</strong>
          <span>{timeLabel(occ, 0, 1)}</span>
          <span className="tag">{CATEGORY_LABEL[ev.category]}</span>
        </p>
        {people.length > 0 && (
          <div className="detail-row">
            <Users size={16} />
            <div className="chips">{people.map((p) => <PersonChip key={p!.id} person={p!} />)}</div>
          </div>
        )}
        {driver && (
          <div className="detail-row">
            <Car size={16} />
            <span>{driver.name} drives or is responsible</span>
          </div>
        )}
        {recurring && (
          <div className="detail-row">
            <Repeat size={16} />
            <span>
              {RECURRENCE_LABEL[ev.recurrence]}
              {ev.repeat_until && ` until ${fmt(ev.repeat_until)}`}
              {ev.skip_school_holidays && ', paused in school holidays'}
            </span>
          </div>
        )}
        {occasion && (
          <div className="detail-row">
            <CalendarDays size={16} />
            <span>{occasion.emoji} {occasion.name}</span>
          </div>
        )}
        {ev.notes && (
          <div className="detail-row">
            <StickyNote size={16} />
            <span className="pre">{ev.notes}</span>
          </div>
        )}

        {askEdit && (
          <div className="choice">
            <p>Change this date only, or every date in the series?</p>
            <div className="actions">
              <button className="btn ghost" onClick={() => setEdit('single')}>This date only</button>
              <button className="btn primary" onClick={() => setEdit('series')}>Whole series</button>
            </div>
          </div>
        )}
        {askDelete && (
          <div className="choice danger">
            {recurring ? (
              <>
                <p>Remove only {fmt(occ.date)}, or delete the whole series? Deleting the series cannot be undone.</p>
                <div className="actions">
                  <button className="btn ghost" onClick={deleteSingle}>This date only</button>
                  <button className="btn danger" onClick={deleteAll}>Delete series</button>
                </div>
              </>
            ) : (
              <>
                <p>Delete this event? This cannot be undone.</p>
                <div className="actions">
                  <button className="btn ghost" onClick={() => setAskDelete(false)}>Keep it</button>
                  <button className="btn danger" onClick={deleteAll}>Delete</button>
                </div>
              </>
            )}
          </div>
        )}
        {ev.trip_item_id && (
          <div className="actions">
            <Link className="btn primary" to="/trips" onClick={onClose}>Open in Trips</Link>
          </div>
        )}
        {!ev.trip_item_id && !askEdit && !askDelete && (
          <div className="actions">
            <button className="btn danger-ghost" onClick={() => setAskDelete(true)}>
              <Trash2 size={16} /> Delete
            </button>
            <button className="btn primary" onClick={() => (recurring ? setAskEdit(true) : setEdit('series'))}>
              <Pencil size={16} /> Edit
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
