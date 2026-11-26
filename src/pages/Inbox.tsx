import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarPlus, CircleCheck, FolderPlus, Inbox as InboxIcon, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { fmt } from '../lib/dates'
import type { InboxItem } from '../lib/types'
import EventForm from '../components/EventForm'
import { TaskForm } from '../components/Tasks'
import { Empty, PageHead } from '../components/ui'

export default function InboxPage() {
  const { data, refresh } = useData()
  const nav = useNavigate()
  const [asTask, setAsTask] = useState<InboxItem | null>(null)
  const [asEvent, setAsEvent] = useState<InboxItem | null>(null)
  const items = data.inbox.filter((i) => !i.processed_at)

  const processed = (id: string) => supabase.from('inbox_items').update({ processed_at: new Date().toISOString() }).eq('id', id)

  async function toProject(item: InboxItem) {
    const { data: p, error } = await supabase.from('projects').insert({ title: item.body.slice(0, 120), notes: item.body.length > 120 ? item.body : null }).select('id').single()
    if (error) return alert(error.message)
    await mutate(refresh, () => processed(item.id))
    nav(`/projects/${p.id}`)
  }

  return (
    <div className="page narrow">
      <PageHead title="Inbox" sub={`${items.length} waiting to be sorted`} />
      {items.length === 0 ? (
        <div className="card">
          <Empty icon={<InboxIcon />} title="The inbox is empty" text="Use Quick add to capture something in one tap, then sort it here." />
        </div>
      ) : (
        <ul className="inbox-list">
          {items.map((item) => (
            <li key={item.id} className="card inbox-item">
              <p className="pre">{item.body}</p>
              <p className="muted small">{fmt(item.created_at)}</p>
              <div className="inbox-actions">
                <button className="btn ghost small" onClick={() => setAsTask(item)}><CircleCheck size={15} /> To-do</button>
                <button className="btn ghost small" onClick={() => setAsEvent(item)}><CalendarPlus size={15} /> Event</button>
                <button className="btn ghost small" onClick={() => toProject(item)}><FolderPlus size={15} /> Project</button>
                <button className="btn ghost small" onClick={() => mutate(refresh, () => processed(item.id))}>Done</button>
                <button className="icon-btn" aria-label="Delete" onClick={() => mutate(refresh, () => supabase.from('inbox_items').delete().eq('id', item.id))}>
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {asTask && (
        <TaskForm
          defaults={{ title: asTask.body }}
          onSaved={() => mutate(refresh, () => processed(asTask.id))}
          onClose={() => setAsTask(null)}
        />
      )}
      {asEvent && (
        <EventForm
          defaultTitle={asEvent.body}
          onSaved={() => mutate(refresh, () => processed(asEvent.id))}
          onClose={() => setAsEvent(null)}
        />
      )}
    </div>
  )
}
