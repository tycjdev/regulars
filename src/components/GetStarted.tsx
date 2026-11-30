import { useState } from 'react'
import { Link } from 'react-router'
import { Check, X } from 'lucide-react'

export type Step = { id: string; title: string; why: string; to: string; action: string; done: boolean }

const hiddenKey = (ws: string) => `regulars:get-started-hidden:${ws}`
function isHidden(ws: string) { try { return localStorage.getItem(hiddenKey(ws)) === '1' } catch { return false } }

/**
 * A new workspace's first page: a short list of the steps that make Regulars useful, each ticked off by itself as
 * the real thing happens (not by clicking a box). Disappears when everything's done, or when someone hides it.
 */
export function GetStarted({ workspaceId, steps }: { workspaceId: string; steps: Step[] }) {
  const [hidden, setHidden] = useState(() => isHidden(workspaceId))
  const done = steps.filter((s) => s.done).length
  if (hidden || steps.length === 0 || done === steps.length) return null
  const next = steps.find((s) => !s.done)

  function hide() {
    try { localStorage.setItem(hiddenKey(workspaceId), '1') } catch { /* it just comes back next visit */ }
    setHidden(true)
  }

  return (
    <section aria-labelledby="start-h" className="card mb-10 p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">// Get started</p>
          <h2 id="start-h" className="mt-2 text-2xl font-extrabold tracking-tight">Set up {done === 0 ? 'your' : 'the rest of your'} workspace</h2>
          <p className="mt-1 text-sm text-sub">{done} of {steps.length} done. Each step ticks itself off when you do it.</p>
        </div>
        <button type="button" onClick={hide} aria-label="Hide the getting started list" className="rounded-lg p-1.5 text-mute hover:bg-soft hover:text-ink"><X size={18} aria-hidden="true" /></button>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-soft" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
        <span className="block h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol className="mt-6 divide-y-2 divide-line">
        {steps.map((s) => (
          <li key={s.id} className="flex items-center gap-4 py-3.5">
            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${s.done ? 'bg-won text-white' : 'border-2 border-line'}`}>
              {s.done && <Check size={16} strokeWidth={3} aria-hidden="true" />}
              <span className="sr-only">{s.done ? 'Done:' : 'To do:'}</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className={`font-semibold ${s.done ? 'text-mute line-through decoration-2' : 'text-ink'}`}>{s.title}</p>
              {!s.done && <p className="text-sm text-sub">{s.why}</p>}
            </div>
            {!s.done && (
              <Link to={s.to} className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-bold ${s === next ? 'bg-brand text-white hover:bg-brand-dark' : 'text-brand ring-2 ring-line hover:ring-brand/40'}`}>{s.action}</Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
