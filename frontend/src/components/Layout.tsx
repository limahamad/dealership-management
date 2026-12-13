// App shell: a masthead with the role switcher and one row of destinations, then the page.
import { useState, useCallback } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Flashbar, Icon } from './ui'
import type { Flash } from './ui'
import { AppContext, ROLES } from '../app-context'
import type { Role, AppState } from '../app-context'
import Logo from './Logo'
import { useSession } from './Login'

const NAV: { section: string; roles: Role[]; links: { to: string; text: string; end?: boolean }[] }[] = [
  { section: 'Sales', roles: ['sales', 'manager'], links: [
    { to: '/inventory', text: 'Inventory' },
    { to: '/sales/new', text: 'New sale' },
    { to: '/sales', text: 'Sales history', end: true },
  ] },
  { section: 'Customers', roles: ['sales', 'desk', 'manager'], links: [
    { to: '/customers', text: 'Customers' },
  ] },
  { section: 'Service', roles: ['desk', 'tech', 'manager'], links: [
    { to: '/appointments', text: 'Appointments', end: true },
    { to: '/appointments/new', text: 'Book appointment' },
    { to: '/workorders', text: 'Work orders' },
    { to: '/catalog', text: 'Service packages' },
  ] },
  { section: 'Reports', roles: ['manager'], links: [
    { to: '/reports/sales', text: 'Sales statistics' },
    { to: '/reports/customers', text: 'Customer report' },
    { to: '/reports/service-durations', text: 'Service durations' },
  ] },
]

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-9 items-center px-2 text-sm whitespace-nowrap active:translate-y-px rounded-card ${isActive ? 'bg-brand-soft font-semibold text-brand-dark' : 'text-ink-2 hover:bg-paper-3 hover:text-ink'}`

export default function Layout() {
  const [role, setRoleState] = useState<Role>(() => (localStorage.getItem('role') as Role | null) ?? 'manager')
  const [flashes, setFlashes] = useState<Flash[]>([])
  const [navOpen, setNavOpen] = useState(false) // only matters on narrow screens
  const navigate = useNavigate()
  const { user, signOut } = useSession()

  const setRole = (r: Role) => { localStorage.setItem('role', r); setRoleState(r) }
  const flash = useCallback<AppState['flash']>((f) => {
    const id = Math.random()
    setFlashes((x) => [{ ...f, id, type: f.type ?? 'success' }, ...x].slice(0, 3))
    setTimeout(() => setFlashes((x) => x.filter((y) => y.id !== id)), 8000)
  }, [])
  const dismiss = (id: number) => setFlashes((x) => x.filter((y) => y.id !== id))

  return (
    <AppContext.Provider value={{ role, setRole, flash }}>
      <header className="no-print mx-auto max-w-[var(--container)] px-[var(--gutter)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pb-3">
          <Link to="/" aria-label="AutoCare, home" className="flex items-baseline gap-3 hover:text-brand-dark">
            <Logo className="text-2xl text-brand-dark" />
            <span className="hidden text-sm sm:inline">Dealer &amp; Service</span>
          </Link>
          <div className="flex items-center gap-2">
            <label htmlFor="role" className="text-sm text-muted">Working as</label>
            <select id="role" name="role" value={role} onChange={(e) => { setRole(e.target.value as Role); navigate('/') }}
              className="min-h-9 rounded-card border border-field bg-sheet px-2 font-semibold hover:border-ink">
              {Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
            </select>
            <button type="button" onClick={() => setNavOpen((o) => !o)} aria-expanded={navOpen} aria-controls="menu"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-card border border-field bg-sheet px-3 font-semibold hover:bg-paper-3 active:translate-y-px lg:hidden">
              <Icon name={navOpen ? 'close' : 'menu'} /> Menu
            </button>
          </div>
        </div>
        <nav id="menu" aria-label="Main" onClick={() => setNavOpen(false)}
          className={`${navOpen ? 'grid grid-cols-2 gap-4 sm:grid-cols-4' : 'hidden'} border-y border-rule py-2 lg:flex lg:flex-wrap lg:gap-x-0 lg:gap-y-1 lg:py-1`}>
          <div className="flex flex-col items-start lg:flex-row lg:pr-1.5"><NavLink to="/" end className={linkCls}>Dashboard</NavLink></div>
          {NAV.filter((s) => s.roles.includes(role)).map((s) => (
            <div key={s.section} role="group" aria-label={s.section} className="flex flex-col items-start lg:flex-row lg:border-l lg:border-rule lg:px-1.5">
              {s.links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>{l.text}</NavLink>)}
            </div>
          ))}
        </nav>
      </header>

      <main className="mx-auto min-h-[70vh] max-w-[var(--container)] px-[var(--gutter)] pt-8 pb-16">
        <Flashbar items={flashes} onDismiss={dismiss} />
        <Outlet />
      </main>

      <footer className="no-print mx-auto max-w-[var(--container)] px-[var(--gutter)] pb-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-rule pt-3 text-sm text-muted">
          <span>CS631, Fall 2026</span>
          {user && <span>Signed in as {user}. <button type="button" className="link" onClick={signOut}>Sign out</button></span>}
        </div>
      </footer>
    </AppContext.Provider>
  )
}
