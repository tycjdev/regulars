import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { Alert, AuthShell, Button, Spinner, TextField } from '../../components/ui'
import { authMessage } from './authErrors'

const MIN_PASSWORD = 8

/** Where the reset email's link lands. The link signs you in for this one purpose; then you pick a new password. */
export default function ResetPassword() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [waited, setWaited] = useState(false)

  // The link's code is swapped for a session in the background; give it a moment before saying it didn't work.
  useEffect(() => { const t = setTimeout(() => setWaited(true), 2500); return () => clearTimeout(t) }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD) { setError(`Use at least ${MIN_PASSWORD} characters.`); return }
    if (password !== again) { setError('The two passwords don’t match.'); return }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) { setError(authMessage(error, 'Couldn’t save the new password. Try again.')); return }
    navigate('/app', { replace: true })
  }

  if (loading || (!user && !waited)) return <Spinner label="Checking your link" />

  if (!user) {
    return (
      <AuthShell title="This link didn’t work" subtitle="Reset links work once, expire after an hour, and must be opened in the browser you asked from."
        footer={<Link className="font-semibold text-brand hover:underline" to="/login">Back to log in</Link>}>
        <Link to="/forgot" className="font-semibold text-brand hover:underline">Send a new reset link</Link>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Choose a new password" subtitle={`For ${user.email}.`}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField label="New password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD}
          hint={`At least ${MIN_PASSWORD} characters.`} value={password} onChange={(e) => setPassword(e.target.value)} />
        <TextField label="Type it again" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
        <Button type="submit" className="w-full" disabled={busy || !password || !again}>{busy ? 'Saving…' : 'Save new password'}</Button>
      </form>
    </AuthShell>
  )
}
