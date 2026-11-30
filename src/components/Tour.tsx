import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Home, Sparkles, SquareKanban, Contact, X } from 'lucide-react'
import { buttonClass } from './ui'

const SLIDES = [
  { icon: Home, title: 'Welcome to Regulars', body: 'Home shows how the business is doing: open deals, what was won, and what’s likely to close this month. New workspaces get a short setup list here.' },
  { icon: Contact, title: 'Your customers', body: 'Contacts and companies keep who they are, how to reach them, and a timeline of every call and note. Tags and saved views find anyone in a click.' },
  { icon: SquareKanban, title: 'Deals on a board', body: 'Drag a deal from Lead to Won. Your team sees moves live, quiet deals get flagged, and each deal has an owner.' },
  { icon: Sparkles, title: 'Ask Regulars', body: 'Ask about your business in plain words, or let the AI summarize a customer and draft a follow-up. It can read, never change.' },
]

const seenKey = (userId: string) => `regulars:tour-seen:${userId}`
function seen(userId: string) { try { return localStorage.getItem(seenKey(userId)) === '1' } catch { return true } }

/** A four-slide welcome, shown once per person on their first visit, and again from Help → "Take the tour again". */
export function Tour({ userId }: { userId: string }) {
  const [params, setParams] = useSearchParams()
  const asked = params.get('tour') === '1'
  const [open, setOpen] = useState(() => asked || !seen(userId))
  const [i, setI] = useState(0)
  const primary = useRef<HTMLButtonElement>(null)

  useEffect(() => { if (asked) { setOpen(true); setI(0) } }, [asked])
  useEffect(() => { if (open) primary.current?.focus() }, [open, i])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  })

  function close() {
    try { localStorage.setItem(seenKey(userId), '1') } catch { /* shows again next time: harmless */ }
    setOpen(false)
    if (asked) { params.delete('tour'); setParams(params, { replace: true }) }
  }

  if (!open) return null
  const s = SLIDES[i]
  const last = i === SLIDES.length - 1
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/60 p-4" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="tour-h" aria-describedby="tour-b" className="w-full max-w-md rounded-3xl bg-white p-7 shadow-card-hover">
        <div className="flex items-start justify-between">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-ink text-amber"><s.icon size={24} aria-hidden="true" /></span>
          <button type="button" onClick={close} aria-label="Close the tour" className="rounded-lg p-1.5 text-mute hover:bg-soft hover:text-ink"><X size={18} aria-hidden="true" /></button>
        </div>
        <h2 id="tour-h" className="mt-5 text-2xl font-extrabold tracking-tight">{s.title}</h2>
        <p id="tour-b" className="mt-2 text-[15px] leading-relaxed text-sub">{s.body}</p>
        <div className="mt-7 flex items-center justify-between gap-3">
          <span className="flex gap-1.5" aria-label={`Step ${i + 1} of ${SLIDES.length}`}>
            {SLIDES.map((_, n) => <span key={n} aria-hidden="true" className={`h-2 rounded-full transition-all ${n === i ? 'w-6 bg-brand' : 'w-2 bg-line'}`} />)}
          </span>
          <div className="flex items-center gap-2">
            {i > 0 && <button type="button" onClick={() => setI(i - 1)} className="rounded-xl px-3 py-2 text-sm font-bold text-sub hover:text-ink">Back</button>}
            <button ref={primary} type="button" className={buttonClass('primary', 'sm')}
              onClick={() => { if (last) close(); else setI(i + 1) }}>{last ? 'Start using Regulars' : 'Next'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
