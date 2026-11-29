import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { acceptInvite, getInvite, syncSeats } from '../lib/api'
import { signOut, useAuth } from '../lib/auth'
import { ROLE_LABEL, type InviteInfo } from '../lib/types'
import { Alert, AuthShell, Button, Spinner, messageOf } from '../components/ui'
import { rememberWorkspace } from './app/lastWorkspace'

export default function AcceptInvite() {
  const { token = '' } = useParams()
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [info, setInfo] = useState<InviteInfo | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const here = `/invite/${token}`

  useEffect(() => {
    if (!user) return
    getInvite(token).then(setInfo, (e) => setError(messageOf(e)))
  }, [user, token])

  if (loading) return <Spinner />

  if (!user) {
    return (
      <AuthShell title="You’ve been invited to Regulars" subtitle="Create an account or log in with the email address the invite was sent to.">
        <div className="grid gap-3">
          <Link to={`/signup?next=${encodeURIComponent(here)}`} className="inline-flex justify-center rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark">Create account</Link>
          <Link to={`/login?next=${encodeURIComponent(here)}`} className="inline-flex justify-center rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold hover:border-ink/30">Log in</Link>
        </div>
      </AuthShell>
    )
  }

  if (error) return <AuthShell title="Couldn’t open this invite"><Alert>{error}</Alert></AuthShell>
  if (info === undefined) return <Spinner label="Checking your invite" />
  if (info === null) {
    return (
      <AuthShell title="Invite not found" footer={<Link className="font-semibold text-brand hover:underline" to="/app">Go to Regulars</Link>}>
        <p className="text-sm text-sub">This link isn’t valid. Ask the person who invited you to send a new one.</p>
      </AuthShell>
    )
  }

  const wrongEmail = (user.email ?? '').toLowerCase() !== info.email
  const problem = info.accepted ? 'This invite has already been used.' : info.expired ? 'This invite has expired. Ask for a new one.' : null

  return (
    <AuthShell title={`Join ${info.workspace_name}`} subtitle={`You’re invited as ${ROLE_LABEL[info.role].toLowerCase()}.`}>
      <div className="space-y-4">
        {problem && <Alert>{problem}</Alert>}
        {!problem && wrongEmail && (
          <Alert>
            This invite is for <strong>{info.email}</strong>, but you’re logged in as <strong>{user.email}</strong>.{' '}
            <button className="font-semibold underline" onClick={() => void signOut()}>Log out</button> and use that email instead.
          </Alert>
        )}
        <Button className="w-full" disabled={busy || !!problem || wrongEmail} onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            const ws = await acceptInvite(token)
            void syncSeats(ws)
            rememberWorkspace(ws)
            navigate(`/app/w/${ws}`, { replace: true })
          } catch (e) {
            setError(messageOf(e))
            setBusy(false)
          }
        }}>{busy ? 'Joining…' : `Join ${info.workspace_name}`}</Button>
      </div>
    </AuthShell>
  )
}
