import { useEffect, useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import {
  Home as HomeIcon, Calendar as CalIcon, Inbox as InboxIcon, Cake, FolderOpen, CircleCheck, Wrench,
  Users, Plane, Wallet, Settings as SettingsIcon, Plus, House, MoreHorizontal, LogOut,
} from 'lucide-react'
import { supabase } from './lib/supabase'
import { DataProvider, useData } from './lib/data'
import { fmtLong, todayISO } from './lib/dates'
import Login, { SetPassword } from './pages/Login'
import Home from './pages/Home'
import CalendarPage from './pages/Calendar'
import InboxPage from './pages/Inbox'
import QuickAdd from './pages/QuickAdd'
import Occasions from './pages/Occasions'
import Projects from './pages/Projects'
import ProjectDetail from './pages/ProjectDetail'
import Todos from './pages/Todos'
import Household from './pages/Household'
import Contacts from './pages/Contacts'
import Settings from './pages/Settings'
import Trips from './pages/Trips'
import Finances from './pages/Finances'
import Fiche from './pages/Fiche'

const NAV = [
  { to: '/', label: 'Home', icon: HomeIcon },
  { to: '/calendar', label: 'Calendar', icon: CalIcon },
  { to: '/inbox', label: 'Inbox', icon: InboxIcon },
  { to: '/trips', label: 'Trips', icon: Plane },
  { to: '/occasions', label: 'Occasions', icon: Cake },
  { to: '/projects', label: 'Projects', icon: FolderOpen },
  { to: '/todos', label: 'To-dos', icon: CircleCheck },
  { to: '/finances', label: 'Finances', icon: Wallet },
  { to: '/household', label: 'Household admin', icon: Wrench },
  { to: '/contacts', label: 'Contacts', icon: Users },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [member, setMember] = useState<boolean | null>(null)
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return setMember(null)
    supabase.rpc('is_member').then(({ data }) => setMember(!!data))
  }, [session])

  if (session === undefined || (session && member === null)) return <div className="splash" />
  if (!session) return <Login />
  if (recovering) return <SetPassword onDone={() => setRecovering(false)} />
  if (!member) {
    return (
      <div className="login">
        <div className="login-card">
          <h1>Not linked yet</h1>
          <p className="sub">
            You are signed in as {session.user.email}, but this account is not part of the household yet.
          </p>
          <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <DataProvider>
        <Shell />
      </DataProvider>
    </BrowserRouter>
  )
}

function Shell() {
  const { data, error } = useData()
  const [moreOpen, setMoreOpen] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const inboxCount = data.inbox.filter((i) => !i.processed_at).length
  const reviewCount = data.trips.flatMap((t) => t.trip_items).filter((i) => i.status === 'to_review').length

  useEffect(() => setMoreOpen(false), [loc.pathname])

  return (
    <div className="shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand">
          <span className="brand-mark"><House size={18} /></span>
          Family Hub
        </NavLink>
        <button className="btn primary block" onClick={() => nav('/quick-add')}>
          <Plus size={18} /> Quick add
        </button>
        <nav>
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className="nav-link">
              <Icon size={18} />
              <span>{label}</span>
              {to === '/inbox' && inboxCount > 0 && <span className="badge">{inboxCount}</span>}
              {to === '/trips' && reviewCount > 0 && <span className="badge">{reviewCount}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span>{fmtLong(todayISO())}</span>
          <button className="icon-btn" title="Sign out" onClick={() => supabase.auth.signOut()}>
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <main className="main">
        {error && <div className="banner error">Could not load data: {error}</div>}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/quick-add" element={<QuickAdd />} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/finances" element={<Finances />} />
          <Route path="/finances/fiche" element={<Fiche />} />
          <Route path="/occasions" element={<Occasions />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/todos" element={<Todos />} />
          <Route path="/household" element={<Household />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>

      <nav className="tabbar">
        <NavLink to="/" end className="tab"><HomeIcon size={20} /><span>Home</span></NavLink>
        <NavLink to="/calendar" className="tab"><CalIcon size={20} /><span>Calendar</span></NavLink>
        <NavLink to="/quick-add" className="tab add" aria-label="Quick add"><Plus size={24} /></NavLink>
        <NavLink to="/todos" className="tab"><CircleCheck size={20} /><span>To-dos</span></NavLink>
        <button className={`tab${moreOpen ? ' active' : ''}`} onClick={() => setMoreOpen(!moreOpen)}>
          <MoreHorizontal size={20} />
          <span>More</span>
          {inboxCount + reviewCount > 0 && <span className="badge small">{inboxCount + reviewCount}</span>}
        </button>
      </nav>
      {moreOpen && (
        <div className="sheet-backdrop" onClick={() => setMoreOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            {NAV.filter((n) => !['/', '/calendar', '/todos'].includes(n.to)).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className="sheet-link">
                <Icon size={18} /> {label}
                {to === '/inbox' && inboxCount > 0 && <span className="badge">{inboxCount}</span>}
                {to === '/trips' && reviewCount > 0 && <span className="badge">{reviewCount}</span>}
              </NavLink>
            ))}
            <button className="sheet-link" onClick={() => supabase.auth.signOut()}>
              <LogOut size={18} /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
