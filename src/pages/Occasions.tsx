import { useState } from 'react'
import { ListChecks, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { daysUntilLabel, diffDays, fmt, todayISO } from '../lib/dates'
import { nextOccasionDate } from '../lib/calendar'
import type { Occasion, Task } from '../lib/types'
import { TaskForm, TaskItem } from '../components/Tasks'
import { Field, Modal, PageHead, PersonChip } from '../components/ui'

export default function Occasions() {
  const { data } = useData()
  const today = todayISO()
  const [task, setTask] = useState<Task | null>(null)
  const [newTask, setNewTask] = useState<{ o: Occasion; d: string } | null>(null)
  const [prepFor, setPrepFor] = useState<Occasion | null>(null)
  const [edit, setEdit] = useState<Occasion | 'new' | null>(null)

  const list = data.occasions
    .filter((o) => o.active)
    .map((o) => ({ o, d: nextOccasionDate(o, data.people, today) }))
    .filter((x): x is { o: Occasion; d: string } => !!x.d)
    .sort((a, b) => (a.d < b.d ? -1 : 1))

  return (
    <div className="page narrow">
      <PageHead
        title="Occasions"
        sub="Birthdays and celebrations, soonest first"
        action={<button className="btn primary" onClick={() => setEdit('new')}><Plus size={16} /> Celebration</button>}
      />
      <ul className="occ-list">
        {list.map(({ o, d }) => {
          const tasks = data.tasks.filter((t) => t.occasion_id === o.id && (t.occurrence_date === d || (!t.occurrence_date && !t.done_at)))
          const person = data.people.find((p) => p.id === o.person_id)
          const templates = data.templates.filter((t) => t.occasion_id === o.id)
          return (
            <li key={o.id} className="card">
              <div className="occ-head">
                <div>
                  <h3>{o.emoji} {o.name}</h3>
                  <p className="muted small">
                    {fmt(d)} · {o.kind === 'birthday' ? 'Birthday' : 'Celebration'}
                    {person && <> · <PersonChip person={person} /></>}
                  </p>
                </div>
                <span className="pill">{daysUntilLabel(diffDays(d, today))}</span>
              </div>
              {tasks.length > 0 && (
                <ul className="task-list compact">
                  {tasks.map((t) => <TaskItem key={t.id} task={t} onOpen={setTask} showMeta={false} />)}
                </ul>
              )}
              <div className="occ-actions">
                <button className="link-btn" onClick={() => setNewTask({ o, d })}><Plus size={14} /> Add a to-do for this one</button>
                <button className="link-btn" onClick={() => setPrepFor(o)}>
                  <ListChecks size={14} /> Every year{templates.length ? ` (${templates.length})` : ''}
                </button>
                {o.kind === 'celebration' && <button className="link-btn" onClick={() => setEdit(o)}>Edit</button>}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="muted small">Birthdays come from the people in Settings.</p>

      {task && <TaskForm task={task} onClose={() => setTask(null)} />}
      {newTask && (
        <TaskForm
          defaults={{ occasion_id: newTask.o.id, occurrence_date: newTask.d, due_date: newTask.d }}
          onClose={() => setNewTask(null)}
        />
      )}
      {prepFor && <PrepEditor occasion={prepFor} onClose={() => setPrepFor(null)} />}
      {edit && <CelebrationForm occasion={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function PrepEditor({ occasion, onClose }: { occasion: Occasion; onClose: () => void }) {
  const { data, refresh } = useData()
  const templates = data.templates.filter((t) => t.occasion_id === occasion.id)
  const [title, setTitle] = useState('')
  const [days, setDays] = useState(14)

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const ok = await mutate(refresh, () =>
      supabase.from('prep_templates').insert({ occasion_id: occasion.id, title: title.trim(), days_before: days, sort: templates.length + 1 }),
    )
    if (ok) {
      setTitle('')
      await supabase.rpc('generate_prep_tasks')
      await refresh()
    }
  }

  return (
    <Modal title={`${occasion.name}: every year`} onClose={onClose}>
      <p className="muted small">
        These to-dos are created automatically for each {occasion.name}, about 60 days ahead, with a due date a set number of days before.
      </p>
      <ul className="plain-list">
        {templates.map((t) => (
          <li key={t.id}>
            <span>{t.title} <span className="muted small">· {t.days_before} days before</span></span>
            <button className="icon-btn" aria-label="Remove" onClick={() => mutate(refresh, () => supabase.from('prep_templates').delete().eq('id', t.id))}>
              <Trash2 size={15} />
            </button>
          </li>
        ))}
        {templates.length === 0 && <li className="muted">None yet.</li>}
      </ul>
      <form className="form inline" onSubmit={add}>
        <input placeholder="e.g. Buy gift" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input type="number" min={0} max={365} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Days before" />
        <span className="muted small">days before</span>
        <button className="btn primary small">Add</button>
      </form>
    </Modal>
  )
}

function CelebrationForm({ occasion, onClose }: { occasion?: Occasion; onClose: () => void }) {
  const { refresh } = useData()
  const [name, setName] = useState(occasion?.name ?? '')
  const [emoji, setEmoji] = useState(occasion?.emoji ?? '🎉')
  const [date, setDate] = useState(
    occasion?.month ? `2000-${String(occasion.month).padStart(2, '0')}-${String(occasion.day).padStart(2, '0')}` : '',
  )
  const movable = occasion?.rule === 'easter_offset'
  const [ask, setAsk] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || (!movable && !date)) return
    const row: Record<string, unknown> = { name: name.trim(), emoji: emoji || null }
    if (!movable) Object.assign(row, { kind: 'celebration', rule: 'fixed', month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)) })
    const ok = await mutate(refresh, () =>
      occasion ? supabase.from('occasions').update(row).eq('id', occasion.id) : supabase.from('occasions').insert(row),
    )
    if (ok) onClose()
  }

  return (
    <Modal title={occasion ? 'Edit celebration' : 'New celebration'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="row2">
          <Field label="Name"><input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Emoji"><input value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} /></Field>
        </div>
        {movable ? (
          <p className="muted small">The date follows Easter each year.</p>
        ) : (
          <Field label="Date" hint="Only the day and month are used; it repeats every year.">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        )}
        {ask ? (
          <div className="choice danger">
            <p>Delete {occasion!.name} and its to-dos? This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>Keep it</button>
              <button type="button" className="btn danger" onClick={async () => {
                if (await mutate(refresh, () => supabase.from('occasions').delete().eq('id', occasion!.id))) onClose()
              }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {occasion && <button type="button" className="btn danger-ghost" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</button>}
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}
