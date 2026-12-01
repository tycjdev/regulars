import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AlertTriangle, ArrowRightLeft, Trash2, UserX } from 'lucide-react'
import { deleteMyAccount, deleteWorkspace, transferOwnership } from '../lib/api'
import { signOut } from '../lib/auth'
import type { Member, Workspace } from '../lib/types'
import { Alert, buttonClass, messageOf } from './ui'

const INPUT = 'w-full rounded-xl border-2 border-line bg-white px-3.5 py-2.5 text-[15px] outline-none focus:border-red-400 focus:ring-4 focus:ring-red-100'

/** Settings → Danger zone: hand over or delete the workspace (owner), and delete your own account (everyone). */
export function DangerZone({ workspace, members, me, isOwner, onChanged }:
  { workspace: Workspace; members: Member[]; me: string; isOwner: boolean; onChanged: () => void }) {
  const navigate = useNavigate()
  const [to, setTo] = useState('')
  const [wsName, setWsName] = useState('')
  const [phrase, setPhrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const others = members.filter((m) => m.user_id !== me)

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null); setDone(null)
    try { await fn() } catch (e) { setError(messageOf(e)) } finally { setBusy(false) }
  }

  const handOver = () => {
    const m = others.find((o) => o.user_id === to)
    if (!m || !window.confirm(`Hand “${workspace.name}” over to ${m.email}? They become the owner and you become an admin. Only they can hand it back.`)) return
    void run(async () => { await transferOwnership(workspace.id, m.user_id); setDone(`${m.email} is now the owner. You're an admin.`); onChanged() })
  }
  const removeWorkspace = () => void run(async () => { await deleteWorkspace(workspace.id); navigate('/app', { replace: true }) })
  const removeAccount = () => void run(async () => { await deleteMyAccount(); await signOut(); navigate('/', { replace: true }) })

  return (
    <section aria-labelledby="danger-h" className="mt-8 rounded-2xl border-2 border-red-200 bg-white p-6 sm:p-8">
      <h2 id="danger-h" className="flex items-center gap-2 text-lg font-bold text-red-700"><AlertTriangle size={20} aria-hidden="true" />Danger zone</h2>
      <p className="mt-1 text-sm text-sub">These can&rsquo;t be undone. A workspace on Pro has to cancel it in Billing first, so nobody is charged for something that&rsquo;s gone.</p>
      {error && <div className="mt-4"><Alert>{error}</Alert></div>}
      {done && <div className="mt-4"><Alert tone="success">{done}</Alert></div>}

      {isOwner && (
        <div className="mt-6 space-y-6 border-t-2 border-line pt-6">
          <div>
            <h3 className="flex items-center gap-2 font-bold"><ArrowRightLeft size={17} aria-hidden="true" />Hand over this workspace</h3>
            <p className="mt-1 text-sm text-sub">Make a teammate the owner. You stay on as an admin.</p>
            {others.length === 0 ? <p className="mt-3 text-sm text-mute">Invite someone first: only a teammate can become the owner.</p> : (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="min-w-0 flex-1"><span className="sr-only">New owner</span>
                  <select value={to} onChange={(e) => setTo(e.target.value)} className={INPUT}>
                    <option value="">Choose a teammate…</option>
                    {others.map((m) => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}
                  </select>
                </label>
                <button type="button" disabled={busy || !to} onClick={handOver} className={buttonClass('secondary')}>Hand over</button>
              </div>
            )}
          </div>
          <div>
            <h3 className="flex items-center gap-2 font-bold"><Trash2 size={17} aria-hidden="true" />Delete this workspace</h3>
            <p className="mt-1 text-sm text-sub">Every contact, deal, task and note in it is deleted, for everyone on the team. Type its name to confirm.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="min-w-0 flex-1"><span className="sr-only">Type the workspace name to confirm</span>
                <input value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder={workspace.name} className={INPUT} />
              </label>
              <button type="button" disabled={busy || wsName.trim() !== workspace.name} onClick={removeWorkspace} className={buttonClass('danger')}>Delete workspace</button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 border-t-2 border-line pt-6">
        <h3 className="flex items-center gap-2 font-bold"><UserX size={17} aria-hidden="true" />Delete my account</h3>
        <p className="mt-1 text-sm text-sub">
          Your login goes, and your email is removed from every activity log. Workspaces only you use are deleted with it; for a workspace other people use, hand it over or delete it first. Type <b>delete my account</b> to confirm.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="min-w-0 flex-1"><span className="sr-only">Type delete my account to confirm</span>
            <input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="delete my account" className={INPUT} />
          </label>
          <button type="button" disabled={busy || phrase.trim().toLowerCase() !== 'delete my account'} onClick={removeAccount} className={buttonClass('danger')}>Delete my account</button>
        </div>
      </div>
    </section>
  )
}
