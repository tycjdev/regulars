import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { listWorkspaces } from '../../lib/api'
import type { Workspace } from '../../lib/types'
import { Alert, AuthShell, Spinner, messageOf } from '../../components/ui'
import { lastWorkspace } from './lastWorkspace'

/** /app: send people to their last workspace, their first one, or to create one. */
export default function AppHome() {
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listWorkspaces().then(setWorkspaces, (e) => setError(messageOf(e)))
  }, [])

  if (error) return <AuthShell title="Couldn’t load your workspaces"><Alert>{error}</Alert></AuthShell>
  if (!workspaces) return <Spinner label="Opening Regulars" />
  if (workspaces.length === 0) return <Navigate to="/app/new" replace />
  const last = lastWorkspace()
  const target = workspaces.find((w) => w.id === last) ?? workspaces[0]
  return <Navigate to={`/app/w/${target.id}`} replace />
}
