import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowUp, Contact, SquareKanban } from 'lucide-react'
import { aiAsk, getChatMessages } from '../lib/api'
import type { AskTurn } from '../lib/types'
import { Alert, Button, Spinner, messageOf } from './ui'
import { useQuota } from './AiAssist'

const EXAMPLES = [
  'Who should I call today?',
  'Which deals have gone quiet for 2 weeks?',
  'What closes this month, and how much is it worth?',
  'What’s overdue today?',
]

/**
 * One "Ask Regulars" conversation. The AI answers using read-only lookups that run with your own rights; it can't
 * change anything. Each question and answer is saved to your chat (only you can see it) until you delete the chat.
 */
export function AskRegulars({ workspaceId, chatId, onSaved, onNewChat }: { workspaceId: string; chatId: string | null; onSaved: (chatId: string) => void; onNewChat?: () => void }) {
  const [quota, setQuota] = useQuota(workspaceId)
  const [turns, setTurns] = useState<AskTurn[]>([])
  const [loading, setLoading] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const justSaved = useRef<string | null>(null)
  const empty = quota !== null && quota.left === 0

  // Open a saved chat, or start empty for a new one. A chat this panel just created already has its turns.
  useEffect(() => {
    setError(null)
    if (!chatId) { setTurns([]); return }
    if (justSaved.current === chatId) { justSaved.current = null; return }
    setLoading(true)
    getChatMessages(chatId).then(setTurns).catch((e) => setError(messageOf(e))).finally(() => setLoading(false))
  }, [chatId])

  async function ask(question: string, e?: FormEvent) {
    e?.preventDefault()
    const q = question.trim()
    if (!q || busy) return
    const before = turns
    setTurns([...before, { role: 'user', text: q }]); setText(''); setBusy(true); setError(null)
    try {
      const r = await aiAsk(workspaceId, chatId, q)
      setTurns([...before, { role: 'user', text: q }, { role: 'assistant', text: r.answer, links: r.links }])
      setQuota(r.quota)
      if (r.chat_id && r.chat_id !== chatId) { justSaved.current = r.chat_id; onSaved(r.chat_id) }
    } catch (err) {
      setTurns(before)   // put the question back so it can be sent again
      setText(q)
      setError(messageOf(err))
    } finally {
      setBusy(false)
      input.current?.focus()
    }
  }

  return (
    <section aria-label="Conversation" className="card flex min-h-[28rem] flex-col p-5 sm:p-7">
      {loading ? <div className="flex flex-1 items-center justify-center"><Spinner label="Opening chat" /></div> : (
        <ol className="flex-1 space-y-4" aria-label="Messages" aria-live="polite">
          {turns.length === 0 && !busy && (
            <li className="py-6 text-center">
              <p className="text-lg font-bold text-ink">What would you like to know?</p>
              <p className="mt-1 text-sm text-sub">Ask about your customers, deals and tasks. Try one of these:</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Example questions">
                {EXAMPLES.map((q) => (
                  <button key={q} type="button" disabled={busy || empty} onClick={() => ask(q)}
                    className="rounded-full border-2 border-line bg-white px-3 py-1.5 text-xs font-semibold text-sub hover:border-brand/40 hover:text-brand disabled:opacity-50">
                    {q}
                  </button>
                ))}
              </div>
            </li>
          )}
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
        {error?.startsWith('This chat is full') && onNewChat && (
          <Button type="button" size="sm" onClick={() => { setText(''); onNewChat() }}>Start a new chat</Button>
        )}
        {empty && !error && <Alert tone="info">You’ve used today’s AI requests. They reset at midnight in your workspace’s timezone.</Alert>}
        <form onSubmit={(e) => ask(text, e)} className="flex items-center gap-2">
          <label htmlFor="ask-input" className="sr-only">Your question</label>
          <input id="ask-input" ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} disabled={busy || empty || loading}
            placeholder={turns.length ? 'Ask a follow-up…' : 'e.g. Which deals have gone quiet for 2 weeks?'}
            className="min-w-0 flex-1 rounded-xl border-2 border-line bg-white px-4 py-3 text-[15px] font-medium text-ink outline-none placeholder:text-mute/70 hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:bg-soft" />
          <Button type="submit" disabled={busy || empty || loading || !text.trim()} aria-label="Ask"><ArrowUp size={18} aria-hidden="true" /></Button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-mute">AI can make mistakes. It can only read your data, never change it. Your chats are private to you.</p>
          {quota && <p className="font-mono text-[11px] font-semibold text-mute">{quota.left} OF {quota.limit} AI REQUESTS LEFT TODAY</p>}
        </div>
      </div>
    </section>
  )
}
