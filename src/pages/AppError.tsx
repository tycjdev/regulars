import { useEffect, useState } from 'react'
import { Link, useRouteError } from 'react-router'
import { RefreshCw } from 'lucide-react'
import { AuthShell, Button } from '../components/ui'
import { isStaleVersionError, refreshAppFiles, reloadOnce } from '../lib/freshVersion'
import { reportError } from '../lib/errors'
import { VERSION } from '../lib/version'
import { Spinner } from '../components/ui'

/** Shown instead of React Router's developer error screen when a page can't load. */
export default function AppError() {
  const err = useRouteError()
  const stale = isStaleVersionError(err)
  // A page that crashed is reported (once); the expected "new version" reload isn't a bug, so it isn't.
  useEffect(() => { if (!stale) reportError(err, VERSION) }, [err, stale])
  // The address bar already shows the page you clicked, so one reload lands you there on the new version.
  const [reloading] = useState(() => stale && reloadOnce(() => {}))
  useEffect(() => { if (reloading) void refreshAppFiles().finally(() => window.location.reload()) }, [reloading])
  if (reloading) return <Spinner label="Getting the latest version" />
  return (
    <AuthShell
      title={stale ? 'Regulars was just updated' : 'Something went wrong'}
      subtitle={stale ? 'A new version went live while this tab was open. Reload to get it.' : 'This page couldn’t load. Reloading usually fixes it.'}
      footer={<Link className="font-semibold text-brand hover:underline" to="/app">Go to your workspaces</Link>}
    >
      <Button className="w-full" onClick={() => void refreshAppFiles().finally(() => window.location.reload())}><RefreshCw size={18} aria-hidden="true" />Reload</Button>
    </AuthShell>
  )
}
