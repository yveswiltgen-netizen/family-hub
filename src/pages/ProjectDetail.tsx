import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Phone, Mail, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { PRIORITY_LABEL, STATUS_LABEL, type Priority, type Project, type ProjectStatus, type Task } from '../lib/types'
import { TaskForm, TaskItem } from '../components/Tasks'
import { Field, Modal } from '../components/ui'

export default function ProjectDetail() {
  const { id } = useParams()
  const { data, refresh, loading } = useData()
  const nav = useNavigate()
  const project = data.projects.find((p) => p.id === id)
  const [editing, setEditing] = useState(false)
  const [task, setTask] = useState<Task | null>(null)
  const [newTask, setNewTask] = useState(false)
  const [linking, setLinking] = useState(false)

  if (loading) return <div className="page"><p className="muted">Loading…</p></div>
  if (!project) return <div className="page"><p>Project not found. <Link to="/projects">Back to projects</Link></p></div>

  const tasks = data.tasks.filter((t) => t.project_id === project.id)
  const linked = data.projectContacts.filter((pc) => pc.project_id === project.id).map((pc) => data.contacts.find((c) => c.id === pc.contact_id)).filter(Boolean)

  const setStatus = (status: ProjectStatus) => mutate(refresh, () => supabase.from('projects').update({ status }).eq('id', project.id))

  return (
    <div className="page narrow">
      <Link to="/projects" className="back"><ArrowLeft size={16} /> Projects</Link>
      <div className="page-head">
        <div>
          <h1>{project.title}</h1>
          <p className="sub">{[project.area, PRIORITY_LABEL[project.priority] + ' priority'].filter(Boolean).join(' · ')}</p>
        </div>
        <button className="btn ghost" onClick={() => setEditing(true)}>Edit</button>
      </div>
      <div className="seg wrap">
        {(Object.keys(STATUS_LABEL) as ProjectStatus[]).map((s) => (
          <button key={s} className={project.status === s ? 'on' : ''} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</button>
        ))}
      </div>
      {project.notes && <p className="card pre">{project.notes}</p>}

      <section className="card">
        <div className="card-head">
          <h2>Tasks</h2>
          <button className="btn ghost small" onClick={() => setNewTask(true)}><Plus size={14} /> Add</button>
        </div>
        {tasks.length ? (
          <ul className="task-list">{tasks.map((t) => <TaskItem key={t.id} task={t} onOpen={setTask} />)}</ul>
        ) : (
          <p className="muted">No tasks yet. Break the project into small steps.</p>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Contacts</h2>
          <button className="btn ghost small" onClick={() => setLinking(true)}><Plus size={14} /> Link</button>
        </div>
        {linked.length ? (
          <ul className="plain-list">
            {linked.map((c) => (
              <li key={c!.id}>
                <span>{c!.name}{c!.trade && <span className="muted small"> · {c!.trade}</span>}</span>
                <span className="row-actions">
                  {c!.phone && <a className="icon-btn" href={`tel:${c!.phone}`} aria-label="Call"><Phone size={15} /></a>}
                  {c!.email && <a className="icon-btn" href={`mailto:${c!.email}`} aria-label="Email"><Mail size={15} /></a>}
                  <button className="icon-btn" aria-label="Unlink" onClick={() => mutate(refresh, () => supabase.from('project_contacts').delete().match({ project_id: project.id, contact_id: c!.id }))}>
                    <X size={15} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No contacts linked.</p>
        )}
      </section>

      {editing && <ProjectForm project={project} onClose={() => setEditing(false)} onDeleted={() => nav('/projects')} />}
      {task && <TaskForm task={task} onClose={() => setTask(null)} />}
      {newTask && <TaskForm defaults={{ project_id: project.id }} onClose={() => setNewTask(false)} />}
      {linking && (
        <Modal title="Link a contact" onClose={() => setLinking(false)}>
          {data.contacts.length === 0 && <p className="muted">Add contacts on the Contacts page first.</p>}
          <ul className="plain-list">
            {data.contacts.filter((c) => !linked.some((l) => l!.id === c.id)).map((c) => (
              <li key={c.id}>
                <span>{c.name}{c.trade && <span className="muted small"> · {c.trade}</span>}</span>
                <button className="btn ghost small" onClick={async () => {
                  if (await mutate(refresh, () => supabase.from('project_contacts').insert({ project_id: project.id, contact_id: c.id }))) setLinking(false)
                }}>Link</button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  )
}

function ProjectForm({ project, onClose, onDeleted }: { project: Project; onClose: () => void; onDeleted: () => void }) {
  const { refresh } = useData()
  const [title, setTitle] = useState(project.title)
  const [area, setArea] = useState(project.area ?? '')
  const [priority, setPriority] = useState<Priority>(project.priority)
  const [target, setTarget] = useState(project.target_date ?? '')
  const [notes, setNotes] = useState(project.notes ?? '')
  const [ask, setAsk] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const ok = await mutate(refresh, () =>
      supabase.from('projects').update({ title: title.trim(), area: area.trim() || null, priority, target_date: target || null, notes: notes.trim() || null }).eq('id', project.id),
    )
    if (ok) onClose()
  }
  return (
    <Modal title="Edit project" onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="row2">
          <Field label="Where"><input value={area} onChange={(e) => setArea(e.target.value)} /></Field>
          <Field label="Priority">
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Target date"><input type="date" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
        <Field label="Notes"><textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {ask ? (
          <div className="choice danger">
            <p>Delete this project and its tasks? This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>Keep it</button>
              <button type="button" className="btn danger" onClick={async () => {
                if (await mutate(refresh, () => supabase.from('projects').delete().eq('id', project.id))) onDeleted()
              }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            <button type="button" className="btn danger-ghost" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</button>
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}
