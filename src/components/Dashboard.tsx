import { useState } from 'react'
import { CalendarCheck, Moon, TrendingUp, Trophy, Target, UserPlus } from 'lucide-react'
import { STALE_DAYS, lostReasonLabel, type Report } from '../lib/types'
import { money, moneyShort } from '../lib/format'

/**
 * How the business is doing, at the top of Home. One hue (brand blue) for every bar: each chart is a single series,
 * so the chart title names it and there is no legend. Exact values show on hover or keyboard focus, and each chart
 * has a table version for screen readers.
 */
const weekLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function Tile({ icon: Icon, label, value, note, tone }: { icon: typeof TrendingUp; label: string; value: string; note: string; tone: string }) {
  return (
    <div className="card flex flex-col p-6">
      <div className="flex items-center gap-3">
        <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={20} aria-hidden="true" /></span>
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[.12em] text-mute">{label}</span>
      </div>
      <p className="mt-4 text-[32px] font-extrabold leading-none tracking-tight text-ink">{value}</p>
      <p className="mt-2 text-sm text-sub">{note}</p>
    </div>
  )
}

/** The value appears on hover or keyboard focus; the bar is the target, padded so it's easy to hit. */
function Tip({ text }: { text: string }) {
  return <span role="tooltip" aria-hidden="true" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg">{text}</span>
}

function StageBars({ report, currency }: { report: Report; currency: string }) {
  const [hot, setHot] = useState<number | null>(null)
  const max = Math.max(1, ...report.by_stage.map((s) => s.value))
  return (
    <section aria-labelledby="stage-h" className="card p-6 sm:p-7">
      <h2 id="stage-h" className="text-lg font-bold">Deal value by stage</h2>
      <p className="mt-1 text-sm text-sub">Every deal on the board, added up per column.</p>
      <ul className="mt-6 space-y-4">
        {report.by_stage.map((s, i) => (
          <li key={s.name} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3">
            <span className="truncate text-sm font-semibold text-ink">{s.name}</span>
            <span className="relative block py-2" tabIndex={0} aria-label={`${s.name}: ${money(s.value, currency)}, ${s.count} ${s.count === 1 ? 'deal' : 'deals'}`} onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(i)} onBlur={() => setHot(null)}>
              <span className="block h-3 rounded-r-[4px] bg-ink/[.06]">
                <span className={`block h-3 rounded-r-[4px] ${hot === i ? 'bg-brand-dark' : 'bg-brand'}`} style={{ width: `${s.value ? Math.max(2, (s.value / max) * 100) : 0}%` }} />
              </span>
              {hot === i && <Tip text={`${s.name}: ${money(s.value, currency)} · ${s.count} ${s.count === 1 ? 'deal' : 'deals'}`} />}
            </span>
            <span className="w-20 text-right font-mono text-xs text-sub" aria-hidden="true">{moneyShort(s.value, currency)}</span>
          </li>
        ))}
      </ul>
      <table className="sr-only">
        <caption>Deal value by stage</caption>
        <thead><tr><th>Stage</th><th>Deals</th><th>Value</th></tr></thead>
        <tbody>{report.by_stage.map((s) => <tr key={s.name}><td>{s.name}</td><td>{s.count}</td><td>{money(s.value, currency)}</td></tr>)}</tbody>
      </table>
    </section>
  )
}

function WeekColumns({ report }: { report: Report }) {
  const [hot, setHot] = useState<number | null>(null)
  const weeks = report.contacts_by_week
  const max = Math.max(1, ...weeks.map((w) => w.count))
  const last = weeks[weeks.length - 1]
  return (
    <section aria-labelledby="weeks-h" className="card p-6 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="weeks-h" className="text-lg font-bold">New contacts per week</h2>
          <p className="mt-1 text-sm text-sub">The last 8 weeks. This week so far: <strong className="text-ink">{last?.count ?? 0}</strong>.</p>
        </div>
      </div>
      <div className="mt-6 flex h-40 items-end gap-2 border-b-2 border-line">
        {weeks.map((w, i) => (
          <span key={w.week} className="relative flex h-full flex-1 items-end justify-center" tabIndex={0} aria-label={`Week of ${weekLabel(w.week)}: ${w.count} new contacts`}
            onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(i)} onBlur={() => setHot(null)}>
            <span className={`block w-full max-w-10 rounded-t-[4px] ${hot === i ? 'bg-brand-dark' : i === weeks.length - 1 ? 'bg-brand' : 'bg-brand/70'}`}
              style={{ height: `${w.count ? Math.max(4, (w.count / max) * 100) : 0}%` }} />
            {hot === i && <Tip text={`Week of ${weekLabel(w.week)}: ${w.count} new`} />}
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2" aria-hidden="true">
        {weeks.map((w, i) => <span key={w.week} className="flex-1 whitespace-nowrap text-center font-mono text-[10px] text-mute">{i % 2 === 1 ? weekLabel(w.week) : ''}</span>)}
      </div>
      <table className="sr-only">
        <caption>New contacts per week</caption>
        <thead><tr><th>Week of</th><th>New contacts</th></tr></thead>
        <tbody>{weeks.map((w) => <tr key={w.week}><td>{weekLabel(w.week)}</td><td>{w.count}</td></tr>)}</tbody>
      </table>
    </section>
  )
}

/** A short ranked list with one bar per row: why deals were lost, or who won the most. */
function RankBars({ id, title, note, rows, empty }:
  { id: string; title: string; note: string; rows: { label: string; value: number; shown: string; tip: string }[]; empty: string }) {
  const [hot, setHot] = useState<number | null>(null)
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <section aria-labelledby={id} className="card p-6 sm:p-7">
      <h2 id={id} className="text-lg font-bold">{title}</h2>
      <p className="mt-1 text-sm text-sub">{note}</p>
      {rows.length === 0 ? <p className="mt-6 rounded-xl bg-soft px-4 py-5 text-center text-sm text-mute">{empty}</p> : (
        <ul className="mt-6 space-y-4">
          {rows.map((r, i) => (
            <li key={r.label} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3">
              <span className="truncate text-sm font-semibold text-ink" title={r.label}>{r.label}</span>
              <span className="relative block py-2" tabIndex={0} aria-label={r.tip} onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(i)} onBlur={() => setHot(null)}>
                <span className="block h-3 rounded-r-[4px] bg-ink/[.06]">
                  <span className={`block h-3 rounded-r-[4px] ${hot === i ? 'bg-brand-dark' : 'bg-brand'}`} style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
                </span>
                {hot === i && <Tip text={r.tip} />}
              </span>
              <span className="w-16 text-right font-mono text-xs text-sub" aria-hidden="true">{r.shown}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Open deals expected to close this month, each counted at its stage's chance of winning. */
function Forecast({ report, currency }: { report: Report; currency: string }) {
  const value = report.forecast_value ?? 0
  const count = report.forecast_count ?? 0
  const stale = report.stale_count ?? 0
  const month = new Date().toLocaleDateString(undefined, { month: 'long' })
  return (
    <section aria-labelledby="forecast-h" className="card flex flex-col p-6 sm:p-7">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-tint text-brand"><CalendarCheck size={20} aria-hidden="true" /></span>
        <h2 id="forecast-h" className="font-mono text-[11px] font-semibold uppercase tracking-[.12em] text-mute">Forecast, {month}</h2>
      </div>
      <p className="mt-4 text-[32px] font-extrabold leading-none tracking-tight text-ink" title={money(value, currency)}>{moneyShort(value, currency)}</p>
      <p className="mt-2 text-sm text-sub">
        {count ? `Likely from ${count} open ${count === 1 ? 'deal' : 'deals'} expected to close this month, weighted by each stage's chance of winning.`
          : 'No open deals are expected to close this month. Add an expected close date to a deal to see it here.'}
      </p>
      <span className="min-h-5 flex-1" aria-hidden="true" />
      <div className={`flex items-center gap-2 rounded-xl px-3.5 py-3 text-sm font-semibold ${stale ? 'bg-amber/15 text-amber-dark' : 'bg-soft text-sub'}`}>
        <Moon size={16} aria-hidden="true" />
        {stale ? `${stale} open ${stale === 1 ? 'deal has' : 'deals have'} gone quiet (no change in ${STALE_DAYS}+ days)` : `No deals have gone quiet. Nice.`}
      </div>
    </section>
  )
}

export function Dashboard({ report, currency }: { report: Report; currency: string }) {
  const closed = report.won_count + report.lost_count
  const rate = closed ? Math.round((report.won_count / closed) * 100) : null
  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={TrendingUp} label="Open pipeline" value={moneyShort(report.open_value, currency)} tone="bg-brand-tint text-brand"
          note={`${report.open_count} open ${report.open_count === 1 ? 'deal' : 'deals'}`} />
        <Tile icon={Trophy} label="Won, last 30 days" value={moneyShort(report.won_value, currency)} tone="bg-green-100 text-won"
          note={`${report.won_count} ${report.won_count === 1 ? 'deal' : 'deals'} won`} />
        <Tile icon={Target} label="Win rate, 30 days" value={rate === null ? '—' : `${rate}%`} tone="bg-amber/20 text-amber-dark"
          note={closed ? `${report.won_count} won of ${closed} closed` : 'No deals closed yet'} />
        <Tile icon={UserPlus} label="Contacts" value={report.contacts.toLocaleString()} tone="bg-ink text-amber"
          note={`${report.contacts_by_week[report.contacts_by_week.length - 1]?.count ?? 0} new this week`} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <StageBars report={report} currency={currency} />
        <WeekColumns report={report} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Forecast report={report} currency={currency} />
        <RankBars id="lost-h" title="Why deals were lost" note="Lost in the last 30 days."
          empty="No lost deals in the last 30 days."
          rows={(report.lost_reasons ?? []).map((r) => ({ label: lostReasonLabel(r.reason), value: r.count, shown: String(r.count),
            tip: `${lostReasonLabel(r.reason)}: ${r.count} ${r.count === 1 ? 'deal' : 'deals'}` }))} />
        <RankBars id="owners-h" title="Won by owner" note="Value won in the last 30 days."
          empty="No deals won in the last 30 days."
          rows={(report.won_by_owner ?? []).map((o) => {
            const name = o.owner.split('@')[0]
            return { label: name, value: o.value, shown: moneyShort(o.value, currency), tip: `${name}: ${money(o.value, currency)} from ${o.count} ${o.count === 1 ? 'deal' : 'deals'}` }
          })} />
      </div>
    </div>
  )
}
