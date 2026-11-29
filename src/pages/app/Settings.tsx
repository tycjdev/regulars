import { useState, type FormEvent } from 'react'
import { updateWorkspace } from '../../lib/api'
import { canManageTeam } from '../../lib/types'
import { Alert, Button, PageHeader, TextField, messageOf } from '../../components/ui'
import { CurrencySelect } from '../../components/CurrencySelect'
import { useWorkspace } from './WorkspaceLayout'

export default function Settings() {
  const { workspace, myRole, reload } = useWorkspace()
  const admin = canManageTeam(myRole)
  const [name, setName] = useState(workspace.name)
  const [currency, setCurrency] = useState(workspace.currency)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const changed = name.trim() !== workspace.name || currency !== workspace.currency

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await updateWorkspace(workspace.id, { name, currency })
      await reload()
      setSaved(true)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="// Settings" title="Workspace settings" subtitle="The name your team sees, and the currency every deal is shown in." />
      {!admin && <div className="mb-6"><Alert tone="info">Only owners and admins can change these.</Alert></div>}
      <form onSubmit={onSubmit} className="space-y-6">
        {error && <Alert>{error}</Alert>}
        <fieldset disabled={!admin || busy} className="card space-y-5 p-6 sm:p-8">
          <TextField label="Workspace name" required maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setSaved(false) }} />
          <CurrencySelect value={currency} onChange={(c) => { setCurrency(c); setSaved(false) }} />
        </fieldset>
        {admin && (
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={busy || !changed || !name.trim()}>{busy ? 'Saving…' : 'Save settings'}</Button>
            {saved && <span role="status" className="font-mono text-xs font-semibold text-won">✓ SAVED</span>}
          </div>
        )}
      </form>
    </div>
  )
}
