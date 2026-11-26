import { useState } from 'react'
import { Mail, Phone, Plus, Search, Trash2, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { mutate, useData } from '../lib/data'
import type { Contact } from '../lib/types'
import { Empty, Field, Modal, PageHead } from '../components/ui'

export default function Contacts() {
  const { data } = useData()
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Contact | 'new' | null>(null)
  const ql = q.toLowerCase()
  const list = data.contacts.filter((c) => !q || c.name.toLowerCase().includes(ql) || (c.trade ?? '').toLowerCase().includes(ql))

  return (
    <div className="page narrow">
      <PageHead
        title="Contacts"
        sub="Businesses and services"
        action={<button className="btn primary" onClick={() => setEdit('new')}><Plus size={16} /> Contact</button>}
      />
      <div className="search">
        <Search size={16} />
        <input placeholder="Search by name or trade" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {list.length === 0 ? (
        <div className="card"><Empty icon={<Users />} title={q ? 'No match' : 'No contacts yet'} text="Keep the plumber, the garage and the insurer in one place." /></div>
      ) : (
        <ul className="card plain-list">
          {list.map((c) => (
            <li key={c.id}>
              <button className="link-row" onClick={() => setEdit(c)}>
                <strong>{c.name}</strong>
                {c.trade && <span className="muted small"> · {c.trade}</span>}
              </button>
              <span className="row-actions">
                {c.phone && <a className="icon-btn" href={`tel:${c.phone}`} aria-label="Call"><Phone size={16} /></a>}
                {c.email && <a className="icon-btn" href={`mailto:${c.email}`} aria-label="Email"><Mail size={16} /></a>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {edit && <ContactForm contact={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function ContactForm({ contact, onClose }: { contact?: Contact; onClose: () => void }) {
  const { refresh } = useData()
  const [f, setF] = useState({
    name: contact?.name ?? '', trade: contact?.trade ?? '', phone: contact?.phone ?? '',
    email: contact?.email ?? '', website: contact?.website ?? '', notes: contact?.notes ?? '',
  })
  const [ask, setAsk] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return
    const row = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null])) as Partial<Contact>
    const ok = await mutate(refresh, () => (contact ? supabase.from('contacts').update(row).eq('id', contact.id) : supabase.from('contacts').insert(row)))
    if (ok) onClose()
  }
  return (
    <Modal title={contact ? 'Edit contact' : 'New contact'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="row2">
          <Field label="Name"><input autoFocus value={f.name} onChange={set('name')} /></Field>
          <Field label="Trade"><input value={f.trade} onChange={set('trade')} placeholder="Plumber, garage…" /></Field>
        </div>
        <div className="row2">
          <Field label="Phone"><input type="tel" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
        </div>
        <Field label="Website"><input value={f.website} onChange={set('website')} /></Field>
        <Field label="Notes"><textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        {ask ? (
          <div className="choice danger">
            <p>Delete this contact? This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>Keep it</button>
              <button type="button" className="btn danger" onClick={async () => {
                if (await mutate(refresh, () => supabase.from('contacts').delete().eq('id', contact!.id))) onClose()
              }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {contact && <button type="button" className="btn danger-ghost" onClick={() => setAsk(true)}><Trash2 size={16} /> Delete</button>}
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}
