import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowUp, Contact, MessageCircleQuestion, RotateCcw, SquareKanban } from 'lucide-react'
import { aiAsk } from '../lib/api'
import { useQuota } from './AiAssist'
import type { AskLink, AskTurn } from '../lib/types'
import { Alert, Button, messageOf } from './ui'

const EXAMPLES = [
  'Which deals have gone quiet for 2 weeks?',
  'What closes this month, and how much is it worth?',
  'Who are my biggest open deals with?',
  'What’s overdue today?',
]

type Shown = AskTurn & { links?: AskLink[] }

/**
 * Questions about the business in your own words. The AI answers using read-only lookups that run with your own
 * rights; it can't change anything. The conversation lives only on this page: nothing is saved.
 */
export function AskRegulars({ workspaceId, standalone = false }: { workspaceId: string; standalone?: boolean }) {
  const [quota, setQuota] = useQuota(workspaceId)
  const [turns, setTurns] = useState<Shown[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const empty = quota !== null && quota.left === 0

  async function ask(question: string, e?: FormEvent) {
    e?.preventDefault()
    const q = question.trim()
    if (!q || busy) return
    const next: Shown[] = [...turns, { role: 'user', text: q }]
    setTurns(next); setText(''); setBusy(true); setError(null)
    try {
      const r = await aiAsk(workspaceId, next.map(({ role, text: t }) => ({ role, text: t })))
      setTurns([...next, { role: 'assistant', text: r.answer, links: r.links }])
      setQuota(r.quota)
    } catch (err) {
      setTurns(turns)   // put the question back so it can be sent again
      setText(q)
      setError(messageOf(err))
    } finally {
      setBusy(false)
      input.current?.focus()
    }
  }

  return (
    <section aria-labelledby="ask-h" className="card mb-6 p-6 sm:p-8">
      <div className={`flex flex-wrap items-start gap-3 ${standalone ? 'justify-end' : 'justify-between'}`}>
        {standalone ? <h2 id="ask-h" className="sr-only">Conversation</h2> : (
          <div className="flex items-center gap-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-brand text-white"><MessageCircleQuestion size={22} aria-hidden="true" /></span>
            <div>
              <h2 id="ask-h" className="text-lg font-bold">Ask Regulars</h2>
              <p className="text-sm text-sub">Ask about your customers, deals and tasks in your own words. Each question uses one AI request.</p>
            </div>
          </div>
        )}
        {turns.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => { setTurns([]); setError(null) }} disabled={busy}>
            <RotateCcw size={15} aria-hidden="true" />New question
          </Button>
        )}
      </div>

      {turns.length > 0 && (
        <ol className={`space-y-4 ${standalone && turns.length ? '' : 'mt-5'}`} aria-label="Conversation" aria-live="polite">
          {turns.map((t, i) => (
            <li key={i} className={t.role === 'user' ? 'flex justify-end' : ''}>
              {t.role === 'user' ? (
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-[15px] font-medium text-white"><span className="sr-only">You asked: </span>{t.text}</p>
              ) : (
                <div className="max-w-[92%]">
                  <p className="whitespace-pre-line rounded-2xl rounded-bl-md bg-soft px-4 py-3 text-[15px] leading-relaxed text-ink"><span className="sr-only">Regulars answered: </span>{t.text}</p>
                  {!!t.links?.length && (
                    <ul className="mt-2 flex flex-wrap gap-2" aria-label="Mentioned in this answer">
                      {t.links.map((l) => (
                        <li key={l.kind + l.id}>
                          <Link to={`/app/w/${workspaceId}/${l.kind === 'contact' ? 'contacts' : 'deals'}/${l.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-line bg-white px-2.5 py-1 text-xs font-bold text-ink hover:border-brand/40 hover:text-brand">
                            {l.kind === 'contact' ? <Contact size={13} aria-hidden="true" /> : <SquareKanban size={13} aria-hidden="true" />}{l.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          ))}
          {busy && <li className="text-sm text-sub">Looking through your CRM…</li>}
        </ol>
      )}

      <div className="mt-5 space-y-3">
        {error && <Alert>{error}</Alert>}
        {empty && !error && <Alert tone="info">You’ve used today’s AI requests. They reset at midnight in your workspace’s timezone.</Alert>}
        <form onSubmit={(e) => ask(text, e)} className="flex items-center gap-2">
          <label htmlFor="ask-input" className="sr-only">Your question</label>
          <input id="ask-input" ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} disabled={busy || empty}
            placeholder={turns.length ? 'Ask a follow-up…' : 'e.g. Which deals have gone quiet for 2 weeks?'}
            className="min-w-0 flex-1 rounded-xl border-2 border-line bg-white px-4 py-3 text-[15px] font-medium text-ink outline-none placeholder:text-mute/70 hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:bg-soft" />
          <Button type="submit" disabled={busy || empty || !text.trim()} aria-label="Ask"><ArrowUp size={18} aria-hidden="true" /></Button>
        </form>
        {turns.length === 0 && (
          <div className="flex flex-wrap gap-2" aria-label="Example questions">
            {EXAMPLES.map((q) => (
              <button key={q} type="button" disabled={busy || empty} onClick={() => ask(q)}
                className="rounded-full border-2 border-line bg-white px-3 py-1.5 text-xs font-semibold text-sub hover:border-brand/40 hover:text-brand disabled:opacity-50">
                {q}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-mute">AI can make mistakes. It can only read your data, never change it, and nothing you ask is saved.</p>
          {quota && <p className="font-mono text-[11px] font-semibold text-mute">{quota.left} OF {quota.limit} AI REQUESTS LEFT TODAY</p>}
        </div>
      </div>
    </section>
  )
}
