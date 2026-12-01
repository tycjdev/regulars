import { useMemo, useState, type FormEvent } from 'react'
import { Bell } from 'lucide-react'
import { setDailyDigest, updateWorkspace } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { canManageTeam } from '../../lib/types'
import { money, timezoneOptions } from '../../lib/format'
import { Alert, Button, PageHeader, SelectField, TextField, messageOf } from '../../components/ui'
import { CurrencySelect } from '../../components/CurrencySelect'
import { LeadFormSettings } from '../../components/LeadFormSettings'
import { StageEditor } from '../../components/StageEditor'
import { DangerZone } from '../../components/DangerZone'
import { useWorkspace } from './WorkspaceLayout'
import { HelpLink } from '../../components/HelpLink'

export default function Settings() {
  const { workspace, myRole, members, reload } = useWorkspace()
  const { user } = useAuth()
  const admin = canManageTeam(myRole)
  const zones = useMemo(timezoneOptions, [])
  const [name, setName] = useState(workspace.name)
  const [currency, setCurrency] = useState(workspace.currency)
  const [timezone, setTimezone] = useState(workspace.timezone)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const me = members.find((m) => m.user_id === user?.id)
  const [digest, setDigest] = useState(me?.daily_digest ?? true)
  const changed = name.trim() !== workspace.name || currency !== workspace.currency || timezone !== workspace.timezone
  const touch = () => setSaved(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await updateWorkspace(workspace.id, { name, currency, timezone })
      await reload()
      setSaved(true)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function toggleDigest() {
    if (!user) return
    const next = !digest
    setDigest(next)
    try {
      await setDailyDigest(workspace.id, user.id, next)
      await reload()
    } catch (err) {
      setDigest(!next)
      setError(messageOf(err))
    }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="// Settings" title="Workspace settings" help={<HelpLink topic="lead-form" label="settings and the lead form" />} subtitle="The name your team sees, the currency deals are shown in, and when the morning reminders go out." />
      {error && <div className="mb-6"><Alert>{error}</Alert></div>}

      <section aria-labelledby="mine-h" className="card mb-8 flex items-start gap-4 p-6 sm:p-8">
        <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-amber/20 text-amber-dark sm:inline-flex"><Bell size={24} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="mine-h" className="text-lg font-bold">Your morning email</h2>
          <p className="mt-1 text-sm leading-relaxed text-sub">At 8 am, a short list of your tasks that are due today or overdue. Only sent when there’s something due. In the demo, it can be late or missing if the free daily email quota runs out.</p>
        </div>
        <button type="button" role="switch" aria-checked={digest} aria-label="Email me my tasks each morning" onClick={() => void toggleDigest()}
          className={`relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 ${digest ? 'bg-brand' : 'bg-ink/20'}`}>
          <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${digest ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      </section>

      {!admin && <div className="mb-6"><Alert tone="info">Only owners and admins can change the workspace settings below.</Alert></div>}
      <form onSubmit={onSubmit} className="space-y-6">
        <fieldset disabled={!admin || busy} className="card space-y-5 p-6 sm:p-8">
          <TextField label="Workspace name" required maxLength={80} value={name} onChange={(e) => { setName(e.target.value); touch() }} />
          <CurrencySelect value={currency} onChange={(c) => { setCurrency(c); touch() }} />
          {currency !== workspace.currency && (
            <Alert tone="info">
              Amounts aren’t converted, only the symbol changes: a deal worth {money(18000, workspace.currency)} will show as {money(18000, currency)}.
            </Alert>
          )}
          <div>
            <SelectField label="Timezone" value={timezone} onChange={(e) => { setTimezone(e.target.value); touch() }}>
              {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
            </SelectField>
            <p className="mt-1.5 text-xs text-mute">Morning reminders go out at 8 am in this timezone.</p>
          </div>
        </fieldset>
        {admin && (
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={busy || !changed || !name.trim()}>{busy ? 'Saving…' : 'Save settings'}</Button>
            {saved && <span role="status" className="font-mono text-xs font-semibold text-won">✓ SAVED</span>}
          </div>
        )}
      </form>
      {admin && <StageEditor workspaceId={workspace.id} />}
      {admin && user && <LeadFormSettings workspaceId={workspace.id} members={members} me={user.id} />}
      {user && <DangerZone workspace={workspace} members={members} me={user.id} isOwner={myRole === 'owner'} onChanged={reload} />}
    </div>
  )
}
