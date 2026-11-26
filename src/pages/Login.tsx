import { useState } from 'react'
import { House } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function signIn(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setMsg('Wrong email or password.')
  }

  async function reset() {
    if (!email.trim()) return setMsg('Type your email first, then tap "Forgot password".')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
    setMsg(error ? `Could not send the email: ${error.message}` : 'If that address has an account, a reset link is on its way.')
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={signIn}>
        <span className="brand-mark big"><House size={22} /></span>
        <h1>Family Hub</h1>
        <p className="sub">Sign in to continue</p>
        <label className="field">
          <span className="field-label">Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {msg && <p className="note">{msg}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <button type="button" className="link-btn" onClick={reset}>Forgot password?</button>
      </form>
    </div>
  )
}

export function SetPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (pw.length < 10) return setMsg('Use at least 10 characters.')
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) return setMsg(error.message)
    onDone()
  }
  return (
    <div className="login">
      <form className="login-card" onSubmit={save}>
        <h1>New password</h1>
        <label className="field">
          <span className="field-label">Password</span>
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
        </label>
        {msg && <p className="note">{msg}</p>}
        <button className="btn primary block">Save password</button>
      </form>
    </div>
  )
}
