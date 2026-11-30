import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Check, Copy, Mail, PhoneCall, RotateCcw, Sparkles } from 'lucide-react'
import { aiCallList, aiDraft, aiSummary, getAiQuota } from '../lib/api'
import type { AiQuota, CallPick } from '../lib/types'
import { Alert, Button, TextArea, TextField, messageOf } from './ui'

/** "8 of 10 AI requests left today": so the cap is never a surprise. */
function QuotaNote({ quota }: { quota: AiQuota | null }) {
  if (!quota) return null
  return (
    <p className="font-mono text-[11px] font-semibold text-mute">
      {quota.left} OF {quota.limit} AI REQUESTS LEFT TODAY
    </p>
  )
}

/** Today's AI allowance, kept the same in every AI card on the page: a new count from one card updates them all. */
const QUOTA_EVENT = 'regulars:ai-quota'
// eslint-disable-next-line react-refresh/only-export-components
export function useQuota(workspaceId: string) {
  const [quota, setLocal] = useState<AiQuota | null>(null)
  useEffect(() => {
    getAiQuota(workspaceId).then(setLocal).catch(() => setLocal(null))
    const onQuota = (e: Event) => setLocal((e as CustomEvent<AiQuota>).detail)
    window.addEventListener(QUOTA_EVENT, onQuota)
    return () => window.removeEventListener(QUOTA_EVENT, onQuota)
  }, [workspaceId])
  const setQuota = (q: AiQuota) => window.dispatchEvent(new CustomEvent(QUOTA_EVENT, { detail: q }))
  return [quota, setQuota] as const
}

const AI_NOTE = 'Written by AI from this contact’s notes and timeline. Check it before you rely on it.'

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <Button type="button" variant="secondary" size="sm" onClick={() => {
      navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000) }).catch(() => {})
    }}>
      {done ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}{done ? 'Copied' : label}
    </Button>
  )
}

/** On a contact: a quick summary before you get in touch, and a follow-up email to start from. */
export function AiAssist({ workspaceId, contactId, contactName, email }: { workspaceId: string; contactId: string; contactName: string; email: string | null }) {
  const [quota, setQuota] = useQuota(workspaceId)
  const [mode, setMode] = useState<'summary' | 'draft' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const [goal, setGoal] = useState('')
  const [draft, setDraft] = useState<{ subject: string; body: string } | null>(null)
  const empty = quota !== null && quota.left === 0

  async function summarize() {
    setMode('summary'); setBusy(true); setError(null)
    try {
      const r = await aiSummary(workspaceId, contactId)
      setSummary(r.text); setQuota(r.quota)
    } catch (e) { setError(messageOf(e)) } finally { setBusy(false) }
  }

  async function writeDraft(e?: FormEvent) {
    e?.preventDefault()
    setBusy(true); setError(null)
    try {
      const r = await aiDraft(workspaceId, contactId, goal)
      setDraft({ subject: r.subject, body: r.body }); setQuota(r.quota)
    } catch (err) { setError(messageOf(err)) } finally { setBusy(false) }
  }

  const mailto = draft && email ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}` : null

  return (
    <section aria-labelledby="ai-h" className="card mb-6 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-amber"><Sparkles size={20} aria-hidden="true" /></span>
          <div>
            <h2 id="ai-h" className="text-lg font-bold">AI helper</h2>
            <QuotaNote quota={quota} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={mode === 'summary' ? 'primary' : 'secondary'} disabled={busy || empty} onClick={summarize}>
            <Sparkles size={15} aria-hidden="true" />Summarize
          </Button>
          <Button type="button" size="sm" variant={mode === 'draft' ? 'primary' : 'secondary'} disabled={busy || empty} onClick={() => { setMode('draft'); setError(null) }}>
            <Mail size={15} aria-hidden="true" />Draft a follow-up
          </Button>
        </div>
      </div>

      <div aria-live="polite" className="mt-5 space-y-4 empty:mt-0">
        {empty && !error && <Alert tone="info">You’ve used today’s AI requests. They reset at midnight in your workspace’s timezone.</Alert>}
        {error && <Alert>{error}</Alert>}

        {mode === 'summary' && busy && <p className="text-sm text-sub">Reading {contactName}’s history…</p>}
        {mode === 'summary' && !busy && summary && (
          <div>
            <p className="whitespace-pre-line rounded-xl bg-soft p-4 text-[15px] leading-relaxed text-ink">{summary}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="mr-auto text-xs text-mute">{AI_NOTE}</p>
              <CopyButton text={summary} label="Copy" />
              <Button type="button" variant="ghost" size="sm" disabled={empty} onClick={summarize}><RotateCcw size={15} aria-hidden="true" />Again</Button>
            </div>
          </div>
        )}

        {mode === 'draft' && (
          <form onSubmit={writeDraft} className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1">
                <TextField label="What should the email do? (optional)" maxLength={300} placeholder="Chase the proposal, say thanks, book a tasting…"
                  value={goal} onChange={(e) => setGoal(e.target.value)} />
              </div>
              <Button type="submit" disabled={busy || empty}>{busy ? 'Writing…' : draft ? 'Write again' : 'Write it'}</Button>
            </div>
            {draft && !busy && (
              <div className="space-y-4">
                <TextField label="Subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
                <TextArea label="Email" rows={9} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto text-xs text-mute">{AI_NOTE} Edit anything before sending.</p>
                  <CopyButton text={`${draft.subject}\n\n${draft.body}`} label="Copy email" />
                  {mailto && <a href={mailto} className="inline-flex items-center gap-2 rounded-xl bg-brand px-3.5 py-2 text-sm font-bold text-white hover:bg-brand-dark"><Mail size={15} aria-hidden="true" />Open in email</a>}
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </section>
  )
}

/** On Home: the AI looks at tasks due, open deals and quiet customers, and picks who to call today. */
export function CallToday({ workspaceId }: { workspaceId: string }) {
  const [quota, setQuota] = useQuota(workspaceId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [picks, setPicks] = useState<CallPick[] | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const empty = quota !== null && quota.left === 0

  async function ask() {
    setBusy(true); setError(null)
    try {
      const r = await aiCallList(workspaceId)
      setPicks(r.picks); setNote(r.note ?? null)
      if (r.quota) setQuota(r.quota)
    } catch (e) { setError(messageOf(e)) } finally { setBusy(false) }
  }

  return (
    <section aria-labelledby="call-h" className="card mb-10 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-ink text-amber"><PhoneCall size={22} aria-hidden="true" /></span>
          <div>
            <h2 id="call-h" className="text-lg font-bold">Who should I call today?</h2>
            <p className="text-sm text-sub">AI looks at follow-ups due, open deals and customers you haven’t spoken to in a while.</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Button type="button" onClick={ask} disabled={busy || empty}>
            <Sparkles size={16} aria-hidden="true" />{busy ? 'Thinking…' : picks ? 'Ask again' : 'Ask AI'}
          </Button>
          <QuotaNote quota={quota} />
        </div>
      </div>
      <div aria-live="polite" className="mt-5 empty:mt-0">
        {empty && !error && !picks && <Alert tone="info">You’ve used today’s AI requests. They reset at midnight in your workspace’s timezone.</Alert>}
        {error && <Alert>{error}</Alert>}
        {note && <p className="text-[15px] text-sub">{note}</p>}
        {picks && !busy && picks.length > 0 && (
          <ol className="divide-y-2 divide-line" aria-label="People to call today">
            {picks.map((p, i) => (
              <li key={p.id} className="flex items-start gap-4 py-3.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-tint font-mono text-xs font-bold text-brand">{i + 1}</span>
                <div className="min-w-0">
                  <Link to={`/app/w/${workspaceId}/contacts/${p.id}`} className="font-bold text-ink hover:text-brand">{p.name}</Link>
                  {p.company && <span className="text-sm text-mute"> · {p.company}</span>}
                  <p className="mt-0.5 text-sm leading-relaxed text-sub">{p.reason}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
        {picks && !busy && picks.length > 0 && <p className="mt-2 text-xs text-mute">Picked by AI from your tasks, deals and timeline. You know your customers best.</p>}
      </div>
    </section>
  )
}
