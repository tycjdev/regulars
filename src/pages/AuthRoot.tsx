import { Outlet } from 'react-router'
import { AuthProvider } from '../lib/auth'

/** Everything except the landing page lives under this, so the landing page never loads Supabase. */
export default function AuthRoot() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  )
}
