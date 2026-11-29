import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Check, Copy, UserMinus } from 'lucide-react'
import { cancelInvite, createInvite, inviteLink, listInvites, removeMember } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { ROLE_LABEL, canManageTeam, type Invite, type Role } from '../../lib/types'
import { Alert, Button, SelectField, TextField, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'

const INVITABLE: Role[] = ['member', 'admin', 'viewer']
const ROLE_HELP: Record<Role, string> = {
  owner: 'Full control, including deleting the workspace.',
  admin: 'Can manage the team and settings.',
  member: 'Can add and edit customers and deals.',
  viewer: 'Can look, but not change anything.',
}

function CopyLinkButton({ token }: { token: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button variant="secondary" type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(inviteLink(token))
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } catch {
        window.prompt('Copy this invite link:', inviteLink(token))
      }
    }}>
      {copied ? <><Check size={16} aria-hidden="true" />Copied</> : <><Copy size={16} aria-hidden="true" />Copy link</>}
    </Button>
  )
}

export default function Team() {
  const { workspace, members, myRole, reload } = useWorkspace()
  const { user } = useAuth()
  const navigate = useNavigate()
  const manager = canManageTeam(myRole)
  const [invites, setInvites] = useState<Invite[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [error, setError] = useState<string | null>(null)
  const [justInvited, setJustInvited] = useState<Invite | null>(null)
  const [busy, setBusy] = useState(false)

  const loadInvites = useCallback(async () => {
    if (manager) setInvites(await listInvites(workspace.id))
  }, [manager, workspace.id])

  useEffect(() => {
    loadInvites().catch((e) => setError(messageOf(e)))
  }, [loadInvites])

  async function onInvite(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      const inv = await createInvite(workspace.id, email, role, user.id)
      setJustInvited(inv)
      setEmail('')
      await loadInvites()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function run(action: () => Promise<void>) {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(messageOf(err))
    }
  }

  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Team</h1>
        <p className="mt-2 text-sub">People in {workspace.name}. They see this workspace and nothing from anyone else’s.</p>
      </div>

      {error && <Alert>{error}</Alert>}

      {manager && (
        <section aria-labelledby="invite-h" className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 id="invite-h" className="text-lg font-semibold">Invite someone</h2>
          <p className="mt-1 text-sm text-sub">You’ll get a link to send them. It works once, for that email address, for 7 days.</p>
          <form onSubmit={onInvite} className="mt-4 grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
            <TextField label="Their email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ana@cornercafe.com" />
            <SelectField label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {INVITABLE.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </SelectField>
            <Button type="submit" disabled={busy || !emailLooksValid}>{busy ? 'Creating…' : 'Create invite'}</Button>
          </form>
          <p className="mt-2 text-xs text-sub">{ROLE_LABEL[role]}: {ROLE_HELP[role]}</p>
          {justInvited && (
            <div className="mt-4">
              <Alert tone="success">
                Invite ready for <strong>{justInvited.email}</strong>. Copy the link and send it to them (email invites are coming soon).
              </Alert>
              <div className="mt-2"><CopyLinkButton token={justInvited.token} /></div>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="members-h">
        <h2 id="members-h" className="text-lg font-semibold">Members ({members.length})</h2>
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {members.map((m) => {
            const isMe = m.user_id === user?.id
            const canRemove = m.role !== 'owner' && (isMe || manager)
            return (
              <li key={m.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand-dark" aria-hidden="true">
                  {m.email.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{m.email}{isMe && <span className="text-sub"> (you)</span>}</p>
                  <p className="text-xs text-sub">{ROLE_LABEL[m.role]}</p>
                </div>
                {canRemove && (
                  <Button variant={isMe ? 'secondary' : 'danger'} onClick={() => run(async () => {
                    const question = isMe ? `Leave ${workspace.name}? You’ll lose access until someone invites you again.` : `Remove ${m.email} from ${workspace.name}?`
                    if (!window.confirm(question)) return
                    await removeMember(workspace.id, m.user_id)
                    if (isMe) navigate('/app', { replace: true })
                    else await reload()
                  })}>
                    <UserMinus size={16} aria-hidden="true" />{isMe ? 'Leave' : 'Remove'}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      {manager && invites.length > 0 && (
        <section aria-labelledby="pending-h">
          <h2 id="pending-h" className="text-lg font-semibold">Pending invites ({invites.length})</h2>
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {invites.map((inv) => {
              const expired = new Date(inv.expires_at) < new Date()
              return (
                <li key={inv.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{inv.email}</p>
                    <p className="text-xs text-sub">{ROLE_LABEL[inv.role]} · {expired ? 'Expired' : `Expires ${new Date(inv.expires_at).toLocaleDateString()}`}</p>
                  </div>
                  {!expired && <CopyLinkButton token={inv.token} />}
                  <Button variant="ghost" onClick={() => run(async () => { await cancelInvite(inv.id); await loadInvites() })}>Cancel invite</Button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
