import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Inbox, Plus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import { PageHead } from '../components/ui'

export default function QuickAdd() {
  const { refresh } = useData()
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(0)
  const nav = useNavigate()

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    if (await mutate(refresh, () => supabase.from('inbox_items').insert({ body: text.trim() }))) {
      setText('')
      setSaved((n) => n + 1)
    }
  }

  return (
    <div className="page narrow">
      <PageHead
        title="Quick add"
        sub="Drop it in the inbox now, sort it out later."
        action={<Link to="/inbox" className="pill-link"><Inbox size={16} /> Inbox</Link>}
      />
      <form className="card" onSubmit={save}>
        <textarea
          autoFocus
          rows={4}
          className="big-input"
          placeholder="What's on your mind?"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(e)
          }}
        />
        <button className="btn primary block" disabled={!text.trim()}>
          <Plus size={18} /> Save to inbox
        </button>
        {saved > 0 && (
          <p className="note">
            Saved. <button type="button" className="link-btn" onClick={() => nav('/inbox')}>Sort the inbox</button>
          </p>
        )}
      </form>
    </div>
  )
}
