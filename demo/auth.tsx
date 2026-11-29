/** DEMO MODE ONLY: always signed in as the café owner. */
import type { ReactNode } from 'react'

// eslint-disable-next-line react-refresh/only-export-components
export const DEMO_USER = { id: 'u-maya', email: 'maya@cornercafe.ph' }
const state = { session: null, user: DEMO_USER, loading: false }

export function AuthProvider({ children }: { children: ReactNode }) {
  return <>{children}</>
}
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => state
// eslint-disable-next-line react-refresh/only-export-components
export const signOut = async () => {}
