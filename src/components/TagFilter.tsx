import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'

/** How many tags show as buttons before the rest go into "More tags". */
export const TOP_TAGS = 8

const PILL = 'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-xs font-semibold transition-colors'
const OFF = 'bg-white text-sub ring-2 ring-line hover:text-ink'

/**
 * Filter by tag: the most-used tags as one-click buttons, every other tag in a searchable "More tags" list.
 * A tag picked from the list shows first in the row, so the active filter is always visible and easy to clear.
 */
export function TagFilter({ counts, value, onChange }: { counts: Map<string, number>; value: string | null; onChange: (tag: string | null) => void }) {
  const [open, setOpen] = useState(false)
  const [find, setFind] = useState('')
  const box = useRef<HTMLDivElement>(null)

  const ranked = useMemo(() => [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), [counts])
  const top = ranked.slice(0, TOP_TAGS)
  const rest = useMemo(() => ranked.slice(TOP_TAGS).sort((a, b) => a[0].localeCompare(b[0])), [ranked])
  const pickedHidden = value !== null && !top.some(([t]) => t === value)
  const matches = rest.filter(([t]) => t.includes(find.trim().toLowerCase()))

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  if (counts.size === 0) return null
  const pick = (t: string) => { onChange(value === t ? null : t); setOpen(false); setFind('') }

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
      {pickedHidden && (
        <button type="button" aria-pressed="true" onClick={() => onChange(null)} className={`${PILL} bg-brand text-white`}>
          {value}<X size={12} strokeWidth={3} aria-hidden="true" />
        </button>
      )}
      {top.map(([t, n]) => (
        <button key={t} type="button" aria-pressed={value === t} onClick={() => pick(t)} className={`${PILL} ${value === t ? 'bg-brand text-white' : OFF}`}>
          {t}<span className={value === t ? 'text-white/70' : 'text-mute'} aria-hidden="true">{n}</span><span className="sr-only">, {n} {n === 1 ? 'contact' : 'contacts'}</span>
          {value === t && <X size={12} strokeWidth={3} aria-hidden="true" />}
        </button>
      ))}
      {rest.length > 0 && (
        <div ref={box} className="relative">
          <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)} className={`${PILL} ${OFF}`}>
            +{rest.length} more<ChevronDown size={12} strokeWidth={3} aria-hidden="true" />
          </button>
          {open && (
            <div className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border-2 border-line bg-white p-2 shadow-card-hover sm:left-0 sm:right-auto">
              <label className="relative block">
                <span className="sr-only">Find a tag</span>
                <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
                <input autoFocus type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a tag…"
                  className="w-full rounded-lg border-2 border-line py-1.5 pl-8 pr-2 text-sm outline-none focus:border-brand" />
              </label>
              <ul className="mt-2 max-h-64 overflow-y-auto" aria-label="More tags">
                {matches.map(([t, n]) => (
                  <li key={t}>
                    <button type="button" aria-pressed={value === t} onClick={() => pick(t)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-mono text-xs font-semibold ${value === t ? 'bg-brand text-white' : 'text-sub hover:bg-soft hover:text-ink'}`}>
                      <span className="truncate">{t}</span><span className={value === t ? 'text-white/70' : 'text-mute'} aria-hidden="true">{n}</span><span className="sr-only">, {n} {n === 1 ? 'contact' : 'contacts'}</span>
                    </button>
                  </li>
                ))}
                {matches.length === 0 && <li className="px-2.5 py-2 text-xs text-mute">No tag matches “{find.trim()}”.</li>}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
