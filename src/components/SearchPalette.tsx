import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Building2, Contact, ListChecks, Search, SquareKanban, type LucideIcon } from 'lucide-react'
import { searchWorkspace, type SearchHit } from '../lib/api'

const KIND: Record<SearchHit['kind'], { label: string; icon: LucideIcon; path: (id: string) => string }> = {
  contact: { label: 'Contacts', icon: Contact, path: (id) => `/contacts/${id}` },
  company: { label: 'Companies', icon: Building2, path: (id) => `/companies/${id}` },
  deal: { label: 'Deals', icon: SquareKanban, path: (id) => `/deals/${id}` },
  task: { label: 'Tasks', icon: ListChecks, path: (id) => `/tasks#task-${id}` },
}

/** Search everything in the workspace. Opens with Ctrl+K (⌘K on a Mac); arrows to move, Enter to open. */
export function SearchPalette({ base, workspaceId, open, onClose }: { base: string; workspaceId: string; open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!open) return
    setQ(''); setHits([]); setActive(0)
    setTimeout(() => input.current?.focus(), 0)
  }, [open])

  useEffect(() => {
    if (!open) return
    const term = q.trim()
    if (!term) { setHits([]); setFailed(false); return }
    setLoading(true)
    let stale = false
    const t = setTimeout(() => {
      searchWorkspace(workspaceId, term)
        .then((h) => { if (!stale) { setHits(h); setActive(0); setFailed(false) } })
        .catch(() => { if (!stale) { setHits([]); setFailed(true) } })
        .finally(() => { if (!stale) setLoading(false) })
    }, 180)
    return () => { stale = true; clearTimeout(t) }
  }, [q, open, workspaceId])

  if (!open) return null

  const go = (h: SearchHit) => { onClose(); navigate(base + KIND[h.kind].path(h.id)) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose() }
    // The box is the only thing to type in; Tab would otherwise wander to the page behind the dialog.
    else if (e.key === 'Tab') { e.preventDefault() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && hits[active]) { e.preventDefault(); go(hits[active]) }
  }

  let index = -1
  const groups = (Object.keys(KIND) as SearchHit['kind'][]).map((k) => ({ k, items: hits.filter((h) => h.kind === k) })).filter((g) => g.items.length)

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/50 px-4 pt-[12vh]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Search" className="w-full max-w-xl overflow-hidden rounded-[20px] bg-white shadow-float" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b-2 border-line px-5">
          <Search size={20} className="shrink-0 text-mute" aria-hidden="true" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} maxLength={100}
            aria-label="Search contacts, companies, deals and tasks" role="combobox" aria-expanded={hits.length > 0} aria-controls="search-results"
            aria-activedescendant={hits[active] ? `hit-${hits[active].id}` : undefined}
            placeholder="Search contacts, companies, deals, tasks…" className="w-full bg-transparent py-4 text-[17px] outline-none placeholder:text-mute/70" />
          <kbd className="hidden rounded-md bg-soft px-2 py-1 font-mono text-[11px] font-semibold text-mute sm:block">ESC</kbd>
        </div>
        <div id="search-results" role="listbox" aria-label="Results" className="max-h-[55vh] overflow-y-auto p-2">
          {!q.trim() && <p className="px-3 py-6 text-center text-sm text-mute">Type a name, email, company, deal or task.</p>}
          {q.trim() && !loading && failed && <p role="alert" className="px-3 py-6 text-center text-sm font-semibold text-red-700">Search isn’t working right now. Please try again in a moment.</p>}
          {q.trim() && !loading && !failed && hits.length === 0 && <p className="px-3 py-6 text-center text-sm text-mute">Nothing matches “{q.trim()}”.</p>}
          {groups.map(({ k, items }) => (
            <div key={k} className="mb-1">
              <p className="px-3 pb-1 pt-2 font-mono text-[10px] font-semibold uppercase tracking-[.14em] text-mute">{KIND[k].label}</p>
              {items.map((h) => {
                index += 1
                const i = index
                const Icon = KIND[h.kind].icon
                return (
                  <div key={h.id} id={`hit-${h.id}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => go(h)}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ${i === active ? 'bg-brand-tint' : ''}`}>
                    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${i === active ? 'bg-brand text-white' : 'bg-soft text-sub'}`}><Icon size={16} aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{h.title}</span>
                      {h.subtitle && <span className="block truncate text-xs text-mute">{h.subtitle}</span>}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
