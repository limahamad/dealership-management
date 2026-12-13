// Shows the login page when the web server asks for one (server/login.ts). With no login set up, the app opens directly.
import { createContext, useContext, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import Logo from './Logo'
import { Alert, Button, FormField, Input } from './ui'

interface Session { required: boolean; user: string | null }

const SessionContext = createContext<{ user: string | null; signOut: () => Promise<void> }>({ user: null, signOut: async () => {} })
export const useSession = () => useContext(SessionContext)

const post = (path: string, body: unknown = {}) =>
  fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export default function LoginGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    // If the check itself fails, open the app: its pages explain that the server can't be reached
    fetch('/auth/session').then((r) => r.json()).then(setSession).catch(() => setSession({ required: false, user: null }))
    const expired = () => setSession({ required: true, user: null })
    window.addEventListener('login-required', expired)
    return () => window.removeEventListener('login-required', expired)
  }, [])

  if (!session) return null
  if (session.required && !session.user) return <LoginPage onSignedIn={setSession} />
  const signOut = async () => { await post('/auth/logout'); setSession({ required: true, user: null }) }
  return <SessionContext.Provider value={{ user: session.user, signOut }}>{children}</SessionContext.Provider>
}

function LoginPage({ onSignedIn }: { onSignedIn: (s: Session) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!username || !password) return setError('Enter your username and password.')
    setBusy(true)
    setError('')
    const res = await post('/auth/login', { username, password }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(false)
    if (res?.ok && body) return onSignedIn(body)
    setPassword('')
    setError(body?.error?.message ?? 'Can’t reach the server. Check that it is running, then try again.')
  }

  return (
    <main className="mx-auto max-w-[26rem] px-[var(--gutter)] pt-[12vh] pb-16">
      <div className="mb-6 flex items-baseline gap-3">
        <Logo className="text-2xl text-brand-dark" />
        <span className="text-sm">Dealer &amp; Service</span>
      </div>
      <form onSubmit={submit} className="section space-y-5" noValidate>
        <h1 className="text-2xl">Sign in</h1>
        {error && <Alert type="error">{error}</Alert>}
        <FormField label="Username"><Input name="username" autoComplete="username" autoCapitalize="none" autoFocus value={username} onChange={setUsername} /></FormField>
        <FormField label="Password"><Input name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword} /></FormField>
        <Button type="submit" variant="primary" loading={busy}>Sign in</Button>
      </form>
    </main>
  )
}
