import { useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { fmt, todayISO } from '../lib/dates'
import { PRIORITY_LABEL, type Priority, type Task } from '../lib/types'
import { Field, Modal } from './ui'

interface FormProps {
  task?: Task
  defaults?: Partial<Task>
  onClose: () => void
  onSaved?: () => void
}

export function TaskForm({ task, defaults, onClose, onSaved }: FormProps) {
  const { data, refresh } = useData()
  const init = { ...defaults, ...task }
  const [title, setTitle] = useState(init.title ?? '')
  const [due, setDue] = useState(init.due_date ?? '')
  const [priority, setPriority] = useState<Priority>(init.priority ?? 'medium')
  const [assignee, setAssignee] = useState(init.assignee_id ?? '')
  const [project, setProject] = useState(init.project_id ?? '')
  const [notes, setNotes] = useState(init.notes ?? '')
  const [askDelete, setAskDelete] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const row = {
      title: title.trim(),
      due_date: due || null,
      priority,
      assignee_id: assignee || null,
      project_id: project || null,
      notes: notes.trim() || null,
      occasion_id: init.occasion_id ?? null,
      occurrence_date: init.occurrence_date ?? null,
    }
    const ok = await mutate(refresh, () =>
      task ? supabase.from('tasks').update(row).eq('id', task.id) : supabase.from('tasks').insert(row),
    )
    if (ok) {
      onSaved?.()
      onClose()
    }
  }

  async function remove() {
    if (await mutate(refresh, () => supabase.from('tasks').delete().eq('id', task!.id))) onClose()
  }

  return (
    <Modal title={task ? 'Edit to-do' : 'New to-do'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="What needs doing">
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div className="row2">
          <Field label="Due">
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
          <Field label="Priority">
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {Object.entries(PRIORITY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="row2">
          <Field label="Who">
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Anyone</option>
              {data.people.filter((p) => p.role === 'parent').map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Project">
            <select value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">None</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {askDelete ? (
          <div className="choice danger">
            <p>Delete this to-do? This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAskDelete(false)}>Keep it</button>
              <button type="button" className="btn danger" onClick={remove}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {task && (
              <button type="button" className="btn danger-ghost" onClick={() => setAskDelete(true)}>
                <Trash2 size={16} /> Delete
              </button>
            )}
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}

export function TaskItem({ task, onOpen, showMeta = true }: { task: Task; onOpen: (t: Task) => void; showMeta?: boolean }) {
  const { data, refresh } = useData()
  const done = !!task.done_at
  const overdue = !done && task.due_date && task.due_date < todayISO()
  const occasion = data.occasions.find((o) => o.id === task.occasion_id)
  const project = data.projects.find((p) => p.id === task.project_id)
  const who = data.people.find((p) => p.id === task.assignee_id)

  function toggle() {
    mutate(refresh, () =>
      supabase.from('tasks').update({ done_at: done ? null : new Date().toISOString() }).eq('id', task.id),
    )
  }

  return (
    <li className={`task${done ? ' done' : ''}`}>
      <button className={`check${done ? ' on' : ''}`} onClick={toggle} aria-label={done ? 'Mark not done' : 'Mark done'}>
        {done && <Check size={14} />}
      </button>
      <button className="task-main" onClick={() => onOpen(task)}>
        <span className="task-title">{task.title}</span>
        {showMeta && (
          <span className="task-meta">
            {occasion && <span className="tag">{occasion.emoji} {occasion.name}</span>}
            {project && <span className="tag">{project.title}</span>}
            {task.due_date && <span className={overdue ? 'overdue' : ''}>{fmt(task.due_date)}</span>}
            {task.priority === 'high' && <span className="prio">High</span>}
            {who && <span>{who.name}</span>}
          </span>
        )}
      </button>
    </li>
  )
}
