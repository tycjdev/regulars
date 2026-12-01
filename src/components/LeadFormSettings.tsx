import { useEffect, useState, type FormEvent } from 'react'
import { Globe, RefreshCw } from 'lucide-react'
import { createLeadForm, getLeadForm, newLeadKey, updateLeadForm } from '../lib/api'
import type { LeadForm, Member } from '../lib/types'
import { Alert, Button, SelectField, TextField, messageOf } from './ui'
import { CopyButton } from './CopyButton'
import { leadSnippet } from '../lib/leadSnippet'
import { appUrl } from '../lib/appUrl'

/** Settings → website lead form. Owners and admins only. */
export function LeadFormSettings({ workspaceId, members, me }: { workspaceId: string; members: Member[]; me: string }) {
  const [form, setForm] = useState<LeadForm | null | undefined>(undefined)
  const [tag, setTag] = useState('')
  const [thanks, setThanks] = useState('')
  const [assignee, setAssignee] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const show = (f: LeadForm | null) => {
    setForm(f)
    if (f) { setTag(f.tag); setThanks(f.thanks); setAssignee(f.assignee_id ?? '') }
  }
  useEffect(() => { getLeadForm(workspaceId).then(show).catch((e) => { setError(messageOf(e)); setForm(null) }) }, [workspaceId])

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null); setSaved(false)
    try { await fn() } catch (e) { setError(messageOf(e)) } finally { setBusy(false) }
  }
  const turnOn = () => run(async () => show(await createLeadForm(workspaceId, me)))
  const toggle = () => run(async () => { if (form) show(await updateLeadForm(workspaceId, { enabled: !form.enabled })) })
  const save = (e: FormEvent) => { e.preventDefault(); void run(async () => { show(await updateLeadForm(workspaceId, { tag: tag.trim().toLowerCase(), thanks: thanks.trim(), assignee_id: assignee || null })); setSaved(true) }) }
  const rotate = () => {
    if (!window.confirm('Make a new link? The old link and any website snippet using it stop working right away, so you’ll need to paste the new snippet.')) return
    void run(async () => { const key = await newLeadKey(workspaceId); setForm((f) => (f ? { ...f, key } : f)) })
  }

  const link = form ? `${appUrl()}/f/${form.key}` : ''

  return (
    <section aria-labelledby="lead-h" className="card mt-8 p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-brand-tint text-brand sm:inline-flex"><Globe size={24} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="lead-h" className="text-lg font-bold">Lead form for your website</h2>
          <p className="mt-1 text-sm leading-relaxed text-sub">
            Let customers send you an enquiry. Each one arrives here as a contact (or joins the one with the same email), with their message on the timeline and a reply task due that day.
          </p>
        </div>
        {form && (
          <button type="button" role="switch" aria-checked={form.enabled} aria-label="Take enquiries" disabled={busy} onClick={toggle}
            className={`relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 ${form.enabled ? 'bg-brand' : 'bg-ink/20'}`}>
            <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${form.enabled ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        )}
      </div>

      {error && <div className="mt-5"><Alert>{error}</Alert></div>}
      {form === null && <Button type="button" className="mt-5" disabled={busy} onClick={turnOn}>{busy ? 'Setting up…' : 'Set up the form'}</Button>}

      {form && (
        <div className="mt-6 space-y-6">
          {!form.enabled && <Alert tone="info">The form is off. The link and snippet stay the same; switch it back on to take enquiries again.</Alert>}
          <div>
            <p className="mb-2 text-sm font-semibold">No website? Share this link</p>
            <div className="flex flex-wrap items-center gap-2">
              <a href={link} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate rounded-xl bg-soft px-3.5 py-2.5 font-mono text-sm text-ink hover:text-brand">{link}</a>
              <CopyButton text={link} label="Copy link" />
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Have a website? Paste this where the form should go</p>
            <pre className="max-h-56 overflow-auto rounded-xl bg-ink p-4 font-mono text-xs leading-relaxed text-white/90"><code>{leadSnippet(form.key)}</code></pre>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <CopyButton text={leadSnippet(form.key)} label="Copy snippet" />
              <button type="button" onClick={rotate} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-sub hover:text-ink">
                <RefreshCw size={14} aria-hidden="true" />New link (stops spam)
              </button>
            </div>
          </div>
          <form onSubmit={save} className="space-y-5 border-t-2 border-line pt-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Tag new leads as" required maxLength={30} value={tag} onChange={(e) => { setTag(e.target.value); setSaved(false) }} />
              <SelectField label="Reply task goes to" value={assignee} onChange={(e) => { setAssignee(e.target.value); setSaved(false) }}>
                <option value="">Nobody in particular</option>
                {members.filter((m) => m.role !== 'viewer').map((m) => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}
              </SelectField>
            </div>
            <TextField label="Thank-you message" required maxLength={300} value={thanks} onChange={(e) => { setThanks(e.target.value); setSaved(false) }} />
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={busy || !tag.trim() || !thanks.trim()}>Save form settings</Button>
              {saved && <span role="status" className="font-mono text-xs font-semibold text-won">✓ SAVED</span>}
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
