// Shared app state: the current role and the toast messages.
import { createContext, useContext } from 'react'
import type { Flash } from './components/ui'

export const ROLES = {
  sales: { label: 'Sales', description: 'Sell cars and manage customers' },
  desk: { label: 'Service desk', description: 'Book appointments, check cars in and out, print bills' },
  tech: { label: 'Technician', description: 'Record tests and replacements on work orders' },
  manager: { label: 'Manager', description: 'Sales statistics and customer reports' },
} as const
export type Role = keyof typeof ROLES

export interface AppState {
  role: Role
  setRole: (r: Role) => void
  flash: (f: Omit<Flash, 'id' | 'type'> & { type?: Flash['type'] }) => void
}

export const AppContext = createContext<AppState | null>(null)
export function useApp(): AppState {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside <Layout>')
  return ctx
}
