import { useState } from 'react'
import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { useData } from '../lib/data'
import { addDays, todayISO } from '../lib/dates'
import type { Task } from '../lib/types'
import { TaskForm, TaskItem } from '../components/Tasks'
import { PageHead } from '../components/ui'

export default function Todos() {
  const { data } = useData()
  const today = todayISO()
  const week = addDays(today, 7)
  const [task, setTask] = useState<Task | null>(null)
  const [creating, setCreating] = useState(false)
  const [showDone, setShowDone] = useState(false)

  const open = data.tasks.filter((t) => !t.done_at)
  const done = data.tasks
    .filter((t) => t.done_at)
    .sort((a, b) => (a.done_at! < b.done_at! ? 1 : -1))
    .slice(0, 50)
  const groups: [string, Task[]][] = [
    ['Overdue', open.filter((t) => t.due_date && t.due_date < today)],
    ['Today', open.filter((t) => t.due_date === today)],
    ['Next 7 days', open.filter((t) => t.due_date && t.due_date > today && t.due_date <= week)],
    ['Later', open.filter((t) => t.due_date && t.due_date > week)],
    ['No date', open.filter((t) => !t.due_date)],
  ]

  return (
    <div className="page narrow">
      <PageHead
        title="To-dos"
        sub={`${open.length} open`}
        action={<button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> To-do</button>}
      />
      {groups.map(([label, list]) =>
        list.length ? (
          <section key={label} className="group">
            <h2 className={label === 'Overdue' ? 'warn' : ''}>{label} · {list.length}</h2>
            <ul className="task-list card">{list.map((t) => <TaskItem key={t.id} task={t} onOpen={setTask} />)}</ul>
          </section>
        ) : null,
      )}
      {open.length === 0 && <p className="muted">All done.</p>}
      <button className="link-btn" onClick={() => setShowDone(!showDone)}>
        {showDone ? <ChevronDown size={16} /> : <ChevronRight size={16} />} Completed · {data.tasks.filter((t) => t.done_at).length}
      </button>
      {showDone && <ul className="task-list card">{done.map((t) => <TaskItem key={t.id} task={t} onOpen={setTask} />)}</ul>}

      {task && <TaskForm task={task} onClose={() => setTask(null)} />}
      {creating && <TaskForm onClose={() => setCreating(false)} />}
    </div>
  )
}
