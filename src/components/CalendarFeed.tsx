import { useEffect, useState } from 'react'
import { Copy, Plus, Smartphone, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useData } from '../lib/data'
import { fmt } from '../lib/dates'

interface Feed {
  token: string
  label: string
  person_id: string | null
  last_used_at: string | null
}

const BASE = 'qxgdlraosrivdtaewwoc.supabase.co/functions/v1/ical?token='

export default function CalendarFeed() {
  const { data } = useData()
  const [feeds, setFeeds] = useState<Feed[]>([])
  const [label, setLabel] = useState('Family Hub')
  const [person, setPerson] = useState('')
  const [copied, setCopied] = useState('')
  const [confirm, setConfirm] = useState('')

  const load = () => supabase.from('calendar_feeds').select('*').order('created_at').then(({ data }) => setFeeds((data as Feed[]) ?? []))
  useEffect(() => {
    load()
  }, [])

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await supabase.from('calendar_feeds').insert({ label: label.trim() || 'Family Hub', person_id: person || null })
    if (error) return alert(error.message)
    load()
  }

  async function remove(token: string) {
    await supabase.from('calendar_feeds').delete().eq('token', token)
    setConfirm('')
    load()
  }

  return (
    <section className="card">
      <h2>iPhone calendar</h2>
      <p className="muted small">
        Subscribe once on each iPhone and Family Hub events, birthdays and school holidays appear in the Calendar app, updated about every hour.
        It is read-only: add or change events here. Anyone with the link can read the calendar, so keep it private; delete a feed to switch its link off.
      </p>
      <ul className="plain-list">
        {feeds.map((f) => {
          const who = data.people.find((p) => p.id === f.person_id)
          return (
            <li key={f.token} className="feed">
              <div>
                <strong>{f.label}</strong>
                <span className="muted small"> · {who ? `${who.name} only` : 'everyone'}{f.last_used_at ? ` · last checked ${fmt(f.last_used_at)}` : ' · not used yet'}</span>
              </div>
              {confirm === f.token ? (
                <div className="row-actions">
                  <span className="small">Switch this link off?</span>
                  <button className="btn ghost small" onClick={() => setConfirm('')}>Keep</button>
                  <button className="btn danger small" onClick={() => remove(f.token)}>Delete</button>
                </div>
              ) : (
                <div className="row-actions">
                  <a className="btn primary small" href={`webcal://${BASE}${f.token}`}><Smartphone size={14} /> Subscribe</a>
                  <button
                    className="btn ghost small"
                    onClick={() => {
                      navigator.clipboard.writeText(`https://${BASE}${f.token}`)
                      setCopied(f.token)
                    }}
                  >
                    <Copy size={14} /> {copied === f.token ? 'Copied' : 'Copy link'}
                  </button>
                  <button className="icon-btn" aria-label="Delete feed" onClick={() => setConfirm(f.token)}><Trash2 size={15} /></button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <form className="form inline" onSubmit={add}>
        <input value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Feed name" />
        <select value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Whose events">
          <option value="">Everyone</option>
          {data.people.filter((p) => p.in_household).map((p) => <option key={p.id} value={p.id}>{p.name} only</option>)}
        </select>
        <button className="btn ghost small"><Plus size={14} /> New feed</button>
      </form>
      <p className="muted small">On iPhone: tap Subscribe on the phone itself, or go to Settings, Calendar, Accounts, Add Account, Other, Add Subscribed Calendar and paste the copied link.</p>
    </section>
  )
}
