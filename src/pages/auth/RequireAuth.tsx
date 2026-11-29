import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../../lib/auth'
import { Spinner } from '../../components/ui'

/** Pages inside this need a signed-in user; everyone else goes to log in, then comes back. */
export default function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  return <Outlet />
}
