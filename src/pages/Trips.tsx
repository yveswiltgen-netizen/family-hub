import { useState } from 'react'
import { BedDouble, Car, Check, Plane, Plus, Train, Luggage, Trash2, Pencil, MapPin } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { fmt, fmtShort, fmtTime, todayISO } from '../lib/dates'
import { KIND_LABEL, type Trip, type TripItem, type TripItemKind } from '../lib/types'
import { Empty, Field, Modal, PageHead, PeoplePicker, PersonChip } from '../components/ui'

const KIND_ICON: Record<TripItemKind, typeof Plane> = { flight: Plane, hotel: BedDouble, car: Car, train: Train, other: Luggage }
const ZONES = [
  'Europe/Luxembourg', 'Europe/Lisbon', 'Europe/London', 'Europe/Dublin', 'Europe/Paris', 'Europe/Brussels', 'Europe/Berlin',
  'Europe/Madrid', 'Europe/Rome', 'Europe/Zurich', 'Europe/Vienna', 'Europe/Athens', 'Europe/Helsinki', 'Europe/Istanbul',
  'Atlantic/Azores', 'Atlantic/Madeira', 'Atlantic/Canary', 'America/New_York', 'America/Sao_Paulo', 'Asia/Dubai',
]

const sortItems = (a: TripItem, b: TripItem) =>
  a.start_date !== b.start_date ? (a.start_date < b.start_date ? -1 : 1) : (a.start_time ?? '').localeCompare(b.start_time ?? '')

function tripRange(t: Trip): [string, string] | null {
  if (!t.trip_items.length) return null
  const s = t.trip_items.map((i) => i.start_date).sort()[0]
  const e = t.trip_items.map((i) => i.end_date).sort().at(-1)!
  return [s, e]
}

export default function Trips() {
  const { data } = useData()
  const today = todayISO()
  const [editTrip, setEditTrip] = useState<Trip | 'new' | null>(null)
  const [editItem, setEditItem] = useState<{ trip: Trip; item?: TripItem } | null>(null)
  const [showPast, setShowPast] = useState(false)

  const trips = [...data.trips].sort((a, b) => ((tripRange(a)?.[0] ?? '9') < (tripRange(b)?.[0] ?? '9') ? -1 : 1))
  const upcoming = trips.filter((t) => (tripRange(t)?.[1] ?? '9999') >= today)
  const past = trips.filter((t) => (tripRange(t)?.[1] ?? '9999') < today).reverse()
  const review = data.trips.flatMap((t) => t.trip_items).filter((i) => i.status === 'to_review').length

  return (
    <div className="page narrow">
      <PageHead
        title="Trips"
        sub={review ? `${review} booking${review > 1 ? 's' : ''} to review` : 'Flights, hotels and car rentals'}
        action={<button className="btn primary" onClick={() => setEditTrip('new')}><Plus size={16} /> Trip</button>}
      />
      {upcoming.length === 0 && (
        <div className="card">
          <Empty icon={<Plane />} title="No upcoming trips" text="Ask Claude to import your booking emails, or add a trip yourself." />
        </div>
      )}
      {upcoming.map((t) => (
        <TripCard key={t.id} trip={t} onEdit={() => setEditTrip(t)} onItem={(item) => setEditItem({ trip: t, item })} />
      ))}
      {past.length > 0 && (
        <button className="link-btn" onClick={() => setShowPast(!showPast)}>
          {showPast ? 'Hide' : 'Show'} past trips ({past.length})
        </button>
      )}
      {showPast && past.map((t) => (
        <TripCard key={t.id} trip={t} onEdit={() => setEditTrip(t)} onItem={(item) => setEditItem({ trip: t, item })} />
      ))}
      {editTrip && <TripForm trip={editTrip === 'new' ? undefined : editTrip} onClose={() => setEditTrip(null)} />}
      {editItem && <ItemForm trip={editItem.trip} item={editItem.item} onClose={() => setEditItem(null)} />}
    </div>
  )
}

function TripCard({ trip, onEdit, onItem }: { trip: Trip; onEdit: () => void; onItem: (i?: TripItem) => void }) {
  const { data, refresh } = useData()
  const range = tripRange(trip)
  const people = trip.trip_people.map((p) => data.people.find((x) => x.id === p.person_id)).filter(Boolean)
  const toReview = trip.trip_items.filter((i) => i.status === 'to_review')

  return (
    <section className="card trip">
      <div className="card-head">
        <div>
          <h2 className="trip-title">{trip.title}</h2>
          <p className="muted small">
            {[trip.destination, range && `${fmt(range[0])} to ${fmt(range[1])}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <button className="icon-btn" onClick={onEdit} aria-label="Edit trip"><Pencil size={16} /></button>
      </div>
      {people.length > 0 && <div className="chips">{people.map((p) => <PersonChip key={p!.id} person={p!} />)}</div>}
      {toReview.length > 1 && (
        <div className="actions">
          <button className="btn ghost small" onClick={() =>
            mutate(refresh, () => supabase.from('trip_items').update({ status: 'confirmed' }).in('id', toReview.map((i) => i.id)))}>
            <Check size={14} /> Confirm all {toReview.length}
          </button>
        </div>
      )}
      <ul className="trip-items">
        {[...trip.trip_items].sort(sortItems).map((i) => {
          const Icon = KIND_ICON[i.kind]
          return (
            <li key={i.id} className={`trip-item${i.status === 'to_review' ? ' review' : ''}`}>
              <span className="trip-icon"><Icon size={16} /></span>
              <button className="trip-main" onClick={() => onItem(i)}>
                <strong>{i.title}</strong>
                <span className="muted small">{when(i)}</span>
                {(i.start_place || i.end_place) && (
                  <span className="muted small"><MapPin size={12} /> {[i.start_place, i.end_place].filter(Boolean).join(' to ')}</span>
                )}
                {(i.provider || i.reference) && (
                  <span className="muted small">{[i.provider, i.reference && `Ref ${i.reference}`].filter(Boolean).join(' · ')}</span>
                )}
              </button>
              {i.status === 'to_review' && (
                <button className="btn primary small" onClick={() =>
                  mutate(refresh, () => supabase.from('trip_items').update({ status: 'confirmed' }).eq('id', i.id))}>
                  <Check size={14} /> Confirm
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <button className="link-btn" onClick={() => onItem()}><Plus size={14} /> Add booking</button>
    </section>
  )
}

function when(i: TripItem): string {
  const s = `${fmtShort(i.start_date)}${i.start_time ? ` ${fmtTime(i.start_time)}` : ''}`
  const sameDay = i.end_date === i.start_date
  const e = `${sameDay ? '' : fmtShort(i.end_date)}${i.end_time ? ` ${fmtTime(i.end_time)}` : ''}`.trim()
  if (i.kind === 'hotel') return `Check-in ${s} · check-out ${e || fmtShort(i.end_date)}`
  return e ? `${s} to ${e}` : s
}

function TripForm({ trip, onClose }: { trip?: Trip; onClose: () => void }) {
  const { data, refresh } = useData()
  const [title, setTitle] = useState(trip?.title ?? '')
  const [destination, setDestination] = useState(trip?.destination ?? '')
  const [notes, setNotes] = useState(trip?.notes ?? '')
  const [people, setPeople] = useState<string[]>(trip?.trip_people.map((p) => p.person_id) ?? [])
  const [ask, setAsk] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const row = { title: title.trim(), destination: destination.trim() || null, notes: notes.trim() || null }
    let id = trip?.id
    if (trip) {
      const { error } = await supabase.from('trips').update(row).eq('id', trip.id)
      if (error) return alert(error.message)
    } else {
      const { data: t, error } = await supabase.from('trips').insert(row).select('id').single()
      if (error) return alert(error.message)
      id = t.id
    }
    const before = trip?.trip_people.map((p) => p.person_id) ?? []
    const add = people.filter((p) => !before.includes(p))
    const remove = before.filter((p) => !people.includes(p))
    if (remove.length) await supabase.from('trip_people').delete().eq('trip_id', id!).in('person_id', remove)
    if (add.length) await supabase.from('trip_people').insert(add.map((person_id) => ({ trip_id: id, person_id })))
    await refresh()
    onClose()
  }

  return (
    <Modal title={trip ? 'Edit trip' : 'New trip'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Name"><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Christmas in Lisbon" /></Field>
        <Field label="Destination"><input value={destination} onChange={(e) => setDestination(e.target.value)} /></Field>
        <Field label="Who is travelling">
          <PeoplePicker people={data.people.filter((p) => p.in_household)} value={people} onChange={setPeople} />
        </Field>
        <Field label="Notes"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {ask ? (
          <div className="choice danger">
            <p>Delete this trip and all its bookings? They also disappear from the calendar. This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>Keep it</button>
              <button type="button" className="btn danger" onClick={async () => {
                if (await mutate(refresh, () => supabase.from('trips').delete().eq('id', trip!.id))) onClose()
              }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {trip && <button type="button" className="btn danger-ghost" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</button>}
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}

function ItemForm({ trip, item, onClose }: { trip: Trip; item?: TripItem; onClose: () => void }) {
  const { refresh } = useData()
  const [f, setF] = useState({
    kind: item?.kind ?? ('flight' as TripItemKind),
    title: item?.title ?? '',
    provider: item?.provider ?? '',
    reference: item?.reference ?? '',
    start_date: item?.start_date ?? '',
    start_time: item?.start_time?.slice(0, 5) ?? '',
    start_tz: item?.start_tz ?? 'Europe/Luxembourg',
    start_place: item?.start_place ?? '',
    end_date: item?.end_date ?? '',
    end_time: item?.end_time?.slice(0, 5) ?? '',
    end_tz: item?.end_tz ?? 'Europe/Luxembourg',
    end_place: item?.end_place ?? '',
    details: item?.details ?? '',
  })
  const [ask, setAsk] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const zones = Array.from(new Set([...ZONES, f.start_tz, f.end_tz]))
  const hotel = f.kind === 'hotel'

  async function save(confirm: boolean) {
    if (!f.title.trim() || !f.start_date) return
    const end_date = f.end_date || f.start_date
    if (end_date < f.start_date) return alert('The end is before the start.')
    const row = {
      trip_id: trip.id, kind: f.kind, title: f.title.trim(),
      provider: f.provider.trim() || null, reference: f.reference.trim() || null,
      start_date: f.start_date, start_time: f.start_time || null, start_tz: f.start_tz, start_place: f.start_place.trim() || null,
      end_date, end_time: f.end_time || null, end_tz: f.end_tz, end_place: f.end_place.trim() || null,
      details: f.details.trim() || null,
      ...(confirm || !item ? { status: 'confirmed' as const } : {}),
    }
    const ok = await mutate(refresh, () => (item ? supabase.from('trip_items').update(row).eq('id', item.id) : supabase.from('trip_items').insert(row)))
    if (ok) onClose()
  }

  return (
    <Modal title={item ? (item.status === 'to_review' ? 'Review booking' : 'Edit booking') : 'New booking'} onClose={onClose} wide>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(false) }}>
        {item?.status === 'to_review' && (
          <p className="note">Imported from an email. Check the details, then confirm to add it to the calendar.</p>
        )}
        <div className="row2">
          <Field label="Type">
            <select value={f.kind} onChange={set('kind')}>
              {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Title"><input value={f.title} onChange={set('title')} placeholder="e.g. TP691 Luxembourg to Lisbon" /></Field>
        </div>
        <div className="row2">
          <Field label="Company"><input value={f.provider} onChange={set('provider')} /></Field>
          <Field label="Booking reference"><input value={f.reference} onChange={set('reference')} /></Field>
        </div>
        <div className="row3">
          <Field label={hotel ? 'Check-in' : 'Start'}><input type="date" value={f.start_date} onChange={set('start_date')} required /></Field>
          <Field label="Local time"><input type="time" value={f.start_time} onChange={set('start_time')} /></Field>
          <Field label="Time zone">
            <select value={f.start_tz} onChange={set('start_tz')}>{zones.map((z) => <option key={z}>{z}</option>)}</select>
          </Field>
        </div>
        <Field label={hotel ? 'Hotel address' : 'From'}><input value={f.start_place} onChange={set('start_place')} /></Field>
        <div className="row3">
          <Field label={hotel ? 'Check-out' : 'End'}><input type="date" value={f.end_date} onChange={set('end_date')} /></Field>
          <Field label="Local time"><input type="time" value={f.end_time} onChange={set('end_time')} /></Field>
          <Field label="Time zone">
            <select value={f.end_tz} onChange={set('end_tz')}>{zones.map((z) => <option key={z}>{z}</option>)}</select>
          </Field>
        </div>
        {!hotel && <Field label="To"><input value={f.end_place} onChange={set('end_place')} /></Field>}
        <Field label="Details" hint="Seats, baggage, terminal, what is included"><textarea rows={3} value={f.details} onChange={set('details')} /></Field>
        {ask ? (
          <div className="choice danger">
            <p>Delete this booking? This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>Keep it</button>
              <button type="button" className="btn danger" onClick={async () => {
                if (await mutate(refresh, () => supabase.from('trip_items').delete().eq('id', item!.id))) onClose()
              }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {item && <button type="button" className="btn danger-ghost" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</button>}
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            {item?.status === 'to_review' ? (
              <>
                <button className="btn ghost">Save</button>
                <button type="button" className="btn primary" onClick={() => save(true)}><Check size={16} /> Confirm</button>
              </>
            ) : (
              <button className="btn primary">Save</button>
            )}
          </div>
        )}
      </form>
    </Modal>
  )
}
