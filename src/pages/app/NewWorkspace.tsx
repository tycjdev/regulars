import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { createWorkspace, listWorkspaces } from '../../lib/api'
import { signOut } from '../../lib/auth'
import { Alert, AuthShell, Button, TextField, messageOf } from '../../components/ui'
import { CurrencySelect } from '../../components/CurrencySelect'
import { rememberWorkspace } from './lastWorkspace'

export default function NewWorkspace() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // null while checking. With no workspaces, "Cancel" would just bounce back here (/app sends you to create one),
  // so first-timers get real ways out instead.
  const [hasWorkspaces, setHasWorkspaces] = useState<boolean | null>(null)

  useEffect(() => {
    listWorkspaces().then((ws) => setHasWorkspaces(ws.length > 0), () => setHasWorkspaces(false))
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const ws = await createWorkspace(name, currency)
      rememberWorkspace(ws.id)
      navigate(`/app/w/${ws.id}`, { replace: true })
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  const footer =
    hasWorkspaces === null ? null : hasWorkspaces ? (
      <Link className="hover:text-ink" to="/app">Cancel</Link>
    ) : (
      <span className="flex gap-4">
        <Link className="hover:text-ink" to="/">Back to homepage</Link>
        <button type="button" className="hover:text-ink" onClick={async () => { await signOut(); navigate('/', { replace: true }) }}>
          Log out
        </button>
      </span>
    )

  const trimmed = name.trim()
  return (
    <AuthShell
      title={hasWorkspaces === false ? 'Create your first workspace' : 'Name your workspace'}
      subtitle="Usually your business name. Your team, customers and deals will live here."
      footer={footer}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <TextField label="Workspace name" placeholder="The Corner Café" maxLength={80} required autoFocus
          value={name} onChange={(e) => setName(e.target.value)} />
        <CurrencySelect value={currency} onChange={setCurrency} />
        <Button type="submit" className="w-full" disabled={busy || trimmed.length === 0}>{busy ? 'Creating…' : 'Create workspace'}</Button>
      </form>
    </AuthShell>
  )
}
