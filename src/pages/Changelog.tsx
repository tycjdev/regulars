import { Link } from 'react-router'
import { Logo } from '../components/Logo'
import { CHANGELOG } from '../data/changelog'
import { VERSION } from '../lib/version'

const when = (d: string | null) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : 'Launching soon'

/** The public changelog: what's new in each version of Regulars, newest first. */
export default function Changelog() {
  return (
    <div className="min-h-screen bg-soft px-4 py-10 sm:py-16">
      <main className="mx-auto w-full max-w-2xl">
        <Link to="/" className="inline-flex items-center gap-2 font-bold text-ink hover:text-brand"><Logo size={28} />Regulars</Link>
        <p className="mt-10 font-mono text-xs font-semibold uppercase tracking-wider text-brand">// Changelog</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">What&rsquo;s <span className="text-brand">new</span></h1>
        <p className="mt-2 text-sub">Every version of Regulars, newest first. You&rsquo;re on <b className="font-mono text-ink">{VERSION}</b>.</p>

        <ol className="mt-10 space-y-6">
          {CHANGELOG.map((r) => (
            <li key={r.version} id={`v${r.version}`} className="card scroll-mt-6 p-6 sm:p-8">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="rounded-lg bg-brand px-2.5 py-1 font-mono text-sm font-bold text-white">{r.version}</span>
                <h2 className="text-xl font-extrabold tracking-tight">{r.title}</h2>
                <span className="ml-auto font-mono text-xs font-semibold text-mute">{when(r.date)}</span>
              </div>
              <ul className="mt-5 space-y-2.5 text-[15px] leading-relaxed text-sub">
                {r.notes.map((n) => <li key={n} className="flex gap-3"><span aria-hidden="true" className="mt-2.5 size-1.5 shrink-0 rounded-full bg-amber" />{n}</li>)}
              </ul>
            </li>
          ))}
        </ol>
      </main>
    </div>
  )
}
