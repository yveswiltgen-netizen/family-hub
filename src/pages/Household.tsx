import { useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { fmt, todayISO } from '../lib/dates'
import type { HouseholdJob } from '../lib/types'
import { Field, Modal, PageHead } from '../components/ui'

export default function Household() {
  const { data, refresh } = useData()
  const today = todayISO()
  const [edit, setEdit] = useState<HouseholdJob | 'new' | null>(null)

  return (
    <div className="page narrow">
      <PageHead
        title="Household admin"
        sub="Maintenance, renewals and check-ups"
        action={<button className="btn primary" onClick={() => setEdit('new')}><Plus size={16} /> Add</button>}
      />
      <ul className="job-list">
        {data.jobs.map((j) => (
          <li key={j.id} className="card job">
            <button className="job-main" onClick={() => setEdit(j)}>
              <strong>{j.title}</strong>
              <span className="muted small">{[j.area, `every ${j.interval_months} month${j.interval_months > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</span>
              {j.last_done && <span className="muted small">Last done {fmt(j.last_done)}</span>}
            </button>
            <div className="job-side">
              <span className={`pill${j.next_due < today ? ' warn' : ''}`}>{fmt(j.next_due)}</span>
              <button className="btn ghost small" onClick={() => mutate(refresh, () => supabase.rpc('complete_household_job', { job_id: j.id }))}>
                <Check size={14} /> Done today
              </button>
            </div>
          </li>
        ))}
      </ul>
      {edit && <JobForm job={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function JobForm({ job, onClose }: { job?: HouseholdJob; onClose: () => void }) {
  const { refresh } = useData()
  const [title, setTitle] = useState(job?.title ?? '')
  const [area, setArea] = useState(job?.area ?? '')
  const [interval, setInterval] = useState(job?.interval_months ?? 12)
  const [next, setNext] = useState(job?.next_due ?? '')
  const [notes, setNotes] = useState(job?.notes ?? '')
  const [ask, setAsk] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || !next) return
    const row = { title: title.trim(), area: area.trim() || null, interval_months: interval, next_due: next, notes: notes.trim() || null }
    const ok = await mutate(refresh, () => (job ? supabase.from('household_jobs').update(row).eq('id', job.id) : supabase.from('household_jobs').insert(row)))
    if (ok) onClose()
  }
  return (
    <Modal title={job ? 'Edit job' : 'New job'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="What"><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chimney sweep" /></Field>
        <div className="row2">
          <Field label="Area"><input value={area} onChange={(e) => setArea(e.target.value)} placeholder="House, car…" /></Field>
          <Field label="Every (months)"><input type="number" min={1} max={120} value={interval} onChange={(e) => setInterval(Number(e.target.value))} /></Field>
        </div>
        <Field label="Next due"><input type="date" value={next} onChange={(e) => setNext(e.target.value)} required /></Field>
        <Field label="Notes"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {ask ? (
          <div className="choice danger">
            <p>Delete this job? This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>Keep it</button>
              <button type="button" className="btn danger" onClick={async () => {
                if (await mutate(refresh, () => supabase.from('household_jobs').delete().eq('id', job!.id))) onClose()
              }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {job && <button type="button" className="btn danger-ghost" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</button>}
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}
