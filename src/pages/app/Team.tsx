import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Check, Copy, CreditCard, Mail, UserMinus, UserPlus } from 'lucide-react'
import { cancelInvite, changeRole, createInvite, getBilling, inviteLink, listInvites, removeMember, syncSeats } from '../../lib/api'
import { PRO_PRICE_PER_USER } from '../../lib/paddle'
import { useAuth } from '../../lib/auth'
import { ROLE_LABEL, canManageTeam, type Invite, type Role } from '../../lib/types'
import { Alert, Avatar, Button, Chip, PageHeader, SelectField, TextField, messageOf } from '../../components/ui'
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
    <Button size="sm" variant="secondary" type="button" onClick={async () => {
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
  const [pro, setPro] = useState(false)

  const loadInvites = useCallback(async () => {
    if (manager) setInvites(await listInvites(workspace.id))
  }, [manager, workspace.id])

  useEffect(() => {
    loadInvites().catch((e) => setError(messageOf(e)))
  }, [loadInvites])

  // On Pro every person is a paid seat, so say what an invite will cost before it's sent.
  useEffect(() => {
    if (manager) getBilling(workspace.id).then((b) => setPro(b.plan === 'pro')).catch(() => setPro(false))
  }, [manager, workspace.id])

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

  // Mirrors the database's rules: never yourself or the owner, and only the owner touches admins.
  const mayChange = (m: { user_id: string; role: Role }) =>
    manager && m.user_id !== user?.id && m.role !== 'owner' && (myRole === 'owner' || m.role !== 'admin')

  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="// People" title="Team"
        subtitle={<>People in <span className="font-semibold text-ink">{workspace.name}</span>. They see this workspace and nothing from anyone else’s.</>} />

      {error && <Alert>{error}</Alert>}

      {manager && (
        <section aria-labelledby="invite-h" className="card p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-brand-tint text-brand sm:inline-flex"><UserPlus size={24} aria-hidden="true" /></span>
            <div>
              <h2 id="invite-h" className="text-xl font-bold">Invite someone</h2>
              <p className="mt-1 text-sm leading-relaxed text-sub">You’ll get a link to send them. It works once, for that email address, for 7 days.</p>
            </div>
          </div>
          <form onSubmit={onInvite} className="mt-6 grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
            <TextField label="Their email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ana@cornercafe.com" />
            <SelectField label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {INVITABLE.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </SelectField>
            <Button type="submit" disabled={busy || !emailLooksValid}>{busy ? 'Creating…' : 'Create invite'}</Button>
          </form>
          <p className="mt-3 text-xs text-sub"><span className="font-mono font-semibold uppercase text-ink">{ROLE_LABEL[role]}</span> · {ROLE_HELP[role]}</p>
          {pro && (
            <p role="note" className="mt-4 flex items-start gap-2 rounded-xl border-2 border-amber/40 bg-amber/10 px-4 py-3 text-sm text-ink">
              <CreditCard size={18} className="mt-0.5 shrink-0 text-amber-dark" aria-hidden="true" />
              <span>This adds a seat when they join: <strong>+${PRO_PRICE_PER_USER} / month</strong> (${PRO_PRICE_PER_USER * (members.length + 1)} in total for {members.length + 1} people). This month is charged only for the days left.</span>
            </p>
          )}
          {justInvited && (
            <div className="mt-5 space-y-3">
              <Alert tone="success">
                Invite ready for <strong>{justInvited.email}</strong>. Copy the link and send it to them (email invites are coming soon).
              </Alert>
              <CopyLinkButton token={justInvited.token} />
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="members-h">
        <h2 id="members-h" className="flex items-center gap-2.5 text-lg font-bold">
          Members <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-semibold text-sub ring-2 ring-line">{members.length}</span>
        </h2>
        <ul className="card mt-4 divide-y-2 divide-line overflow-hidden">
          {members.map((m) => {
            const isMe = m.user_id === user?.id
            const canRemove = m.role !== 'owner' && (isMe || manager)
            return (
              <li key={m.user_id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <Avatar email={m.email} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{m.email}{isMe && <span className="font-medium text-mute"> (you)</span>}</p>
                  {mayChange(m) ? (
                    <select aria-label={`Role for ${m.email}`} value={m.role} title={ROLE_HELP[m.role]}
                      onChange={(e) => run(async () => { await changeRole(workspace.id, m.user_id, e.target.value as Role); await reload() })}
                      className="mt-1 rounded-lg border-2 border-line bg-white px-2 py-1 font-mono text-xs font-semibold text-brand-dark outline-none hover:border-ink/20 focus:border-brand">
                      {(myRole === 'owner' ? ['admin', 'member', 'viewer'] as Role[] : ['member', 'viewer'] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  ) : (
                    <p className="mt-0.5"><Chip tone={m.role === 'owner' ? 'amber' : m.role === 'viewer' ? 'gray' : 'brand'}>{ROLE_LABEL[m.role]}</Chip></p>
                  )}
                </div>
                {canRemove && (
                  <Button size="sm" variant={isMe ? 'secondary' : 'danger'} onClick={() => run(async () => {
                    const question = isMe ? `Leave ${workspace.name}? You’ll lose access until someone invites you again.` : `Remove ${m.email} from ${workspace.name}?`
                    if (!window.confirm(question)) return
                    await removeMember(workspace.id, m.user_id)
                    void syncSeats(workspace.id)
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
          <h2 id="pending-h" className="flex items-center gap-2.5 text-lg font-bold">
            Pending invites <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-semibold text-sub ring-2 ring-line">{invites.length}</span>
          </h2>
          <ul className="card mt-4 divide-y-2 divide-line overflow-hidden">
            {invites.map((inv) => {
              const expired = new Date(inv.expires_at) < new Date()
              return (
                <li key={inv.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-ink/20 text-mute" aria-hidden="true"><Mail size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{inv.email}</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-mute">
                      {ROLE_LABEL[inv.role].toUpperCase()} · {expired ? <span className="text-red-700">EXPIRED</span> : `EXPIRES ${new Date(inv.expires_at).toLocaleDateString()}`}
                    </p>
                  </div>
                  {!expired && <CopyLinkButton token={inv.token} />}
                  <Button size="sm" variant="ghost" onClick={() => run(async () => { await cancelInvite(inv.id); await loadInvites() })}>Cancel invite</Button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
