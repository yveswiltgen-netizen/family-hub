import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { STATUS_LABEL, type ProjectStatus } from '../lib/types'
import { Field, Modal, PageHead } from '../components/ui'

const COLUMNS: ProjectStatus[] = ['idea', 'planned', 'in_progress', 'done', 'dropped']

export default function Projects() {
  const { data } = useData()
  const [creating, setCreating] = useState(false)
  const [showClosed, setShowClosed] = useState(false)
  const cols = showClosed ? COLUMNS : COLUMNS.slice(0, 3)

  return (
    <div className="page">
      <PageHead
        title="Projects"
        sub="Plans around the house and beyond"
        action={<button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Project</button>}
      />
      <div className="board">
        {cols.map((s) => {
          const list = data.projects.filter((p) => p.status === s)
          return (
            <section key={s} className="column">
              <h3>{STATUS_LABEL[s]} <span className="muted">{list.length}</span></h3>
              {list.map((p) => {
                const open = data.tasks.filter((t) => t.project_id === p.id && !t.done_at).length
                const total = data.tasks.filter((t) => t.project_id === p.id).length
                return (
                  <Link key={p.id} to={`/projects/${p.id}`} className="card project-card">
                    <span className={`prio-dot ${p.priority}`} />
                    <strong>{p.title}</strong>
                    {p.area && <span className="muted small">{p.area}</span>}
                    {total > 0 && <span className="muted small">{total - open}/{total} tasks done</span>}
                  </Link>
                )
              })}
              {list.length === 0 && <p className="empty-col">Empty</p>}
            </section>
          )
        })}
      </div>
      <button className="link-btn" onClick={() => setShowClosed(!showClosed)}>
        {showClosed ? 'Hide done and dropped' : `Show done and dropped (${data.projects.filter((p) => ['done', 'dropped'].includes(p.status)).length})`}
      </button>
      {creating && <NewProject onClose={() => setCreating(false)} />}
    </div>
  )
}

function NewProject({ onClose }: { onClose: () => void }) {
  const { refresh } = useData()
  const nav = useNavigate()
  const [title, setTitle] = useState('')
  const [area, setArea] = useState('')
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const { data: p, error } = await supabase.from('projects').insert({ title: title.trim(), area: area.trim() || null }).select('id').single()
    if (error) return alert(error.message)
    await mutate(refresh, async () => ({ error: null }))
    nav(`/projects/${p.id}`)
  }
  return (
    <Modal title="New project" onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Title"><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Where" hint="Room or area, optional"><input value={area} onChange={(e) => setArea(e.target.value)} /></Field>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary">Create</button>
        </div>
      </form>
    </Modal>
  )
}
